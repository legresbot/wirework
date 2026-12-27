/**
 * How the structure's text is compared with the saved one (doc/ADR/0033-page-structure-as-text.md, "What changed"),
 * as pure functions: by LINES first, and by characters only inside the lines that differ — what `@codemirror/merge`
 * is given in place of its own comparison. That one goes by characters alone: where every one of 500 cells changed it
 * either gives up, and marks the whole text, or takes up to seconds, and the text is compared at every key.
 *
 * A layout's lines repeat (`{`, `"h": 2`), yet every cell has one that does not, its id. Those lines, found once on
 * both sides, are the anchors; what is between two of them is short, and compared line by line.
 */
import { Change, diff } from "@codemirror/merge";

/** Lines that differ, from the first to one past the last on each side; one side may have none. */
interface Hunk {
  fromA: number;
  toA: number;
  fromB: number;
  toB: number;
}

/** Up to this many pairs of lines are compared each with each; a longer stretch without an anchor is one change. */
const MOST_PAIRS = 250_000;
/** How far the comparison by characters looks before it marks the lines as a whole. */
const CHARACTERS = { scanLimit: 500 };

/** A text's lines, each with its line break: put together they are the text. */
const linesOf = (text: string): string[] => text.match(/[^\n]*\n|[^\n]+$/g) ?? [];

/** Where every line starts, and at the end where the text ends. */
function startsOf(lines: readonly string[]): number[] {
  const starts = [0];
  for (const line of lines) starts.push((starts.at(-1) ?? 0) + line.length);
  return starts;
}

/** The places of the lines that stand exactly once between `from` and `to`. */
function onceIn(lines: readonly string[], from: number, to: number): Map<string, number> {
  const places = new Map<string, number>();
  for (let at = from; at < to; at++) {
    const line = lines[at] ?? "";
    places.set(line, places.has(line) ? -1 : at);
  }
  return places;
}

/** Of pairs in the order of the one side, the most that are in order on the other side too. */
function inOrder(pairs: readonly (readonly [number, number])[]): (readonly [number, number])[] {
  /** The pair that ends the best row of each length, and for every pair the one before it in its row. */
  const ends: number[] = [];
  const before: (number | undefined)[] = [];
  const placeB = (index: number | undefined) => (index === undefined ? -1 : (pairs[index]?.[1] ?? -1));
  pairs.forEach(([, b], index) => {
    let low = 0;
    let high = ends.length;
    while (low < high) {
      const middle = (low + high) >> 1;
      if (placeB(ends[middle]) < b) low = middle + 1;
      else high = middle;
    }
    before[index] = low === 0 ? undefined : ends[low - 1];
    ends[low] = index;
  });
  const row: (readonly [number, number])[] = [];
  for (let at = ends.at(-1); at !== undefined; at = before[at]) {
    const pair = pairs[at];
    if (pair !== undefined) row.unshift(pair);
  }
  return row;
}

/** The same lines of two short stretches, in order: the longest common subsequence. */
function matched(a: readonly string[], b: readonly string[], { fromA, toA, fromB, toB }: Hunk): [number, number][] {
  const width = toB - fromB + 1;
  // How many lines are the same from here to the end, for every pair of places.
  const same = new Uint32Array((toA - fromA + 1) * width);
  const at = (x: number, y: number) => same[(x - fromA) * width + (y - fromB)] ?? 0;
  for (let x = toA - 1; x >= fromA; x--) {
    for (let y = toB - 1; y >= fromB; y--) {
      same[(x - fromA) * width + (y - fromB)] =
        a[x] === b[y] ? at(x + 1, y + 1) + 1 : Math.max(at(x + 1, y), at(x, y + 1));
    }
  }
  const pairs: [number, number][] = [];
  for (let x = fromA, y = fromB; x < toA && y < toB;) {
    if (a[x] === b[y]) pairs.push([x++, y++]);
    else if (at(x + 1, y) >= at(x, y + 1)) x++;
    else y++;
  }
  return pairs;
}

/** The lines that differ between two texts. */
function changedLines(a: readonly string[], b: readonly string[]): Hunk[] {
  const hunks: Hunk[] = [];
  /** What is left to compare, the next one last. */
  const left: Hunk[] = [{ fromA: 0, toA: a.length, fromB: 0, toB: b.length }];
  for (let range = left.pop(); range !== undefined; range = left.pop()) {
    let { fromA, toA, fromB, toB } = range;
    while (fromA < toA && fromB < toB && a[fromA] === b[fromB]) {
      fromA++;
      fromB++;
    }
    while (fromA < toA && fromB < toB && a[toA - 1] === b[toB - 1]) {
      toA--;
      toB--;
    }
    if (fromA === toA && fromB === toB) continue;
    const rest: Hunk = { fromA, toA, fromB, toB };
    if (fromA === toA || fromB === toB) {
      hunks.push(rest);
      continue;
    }
    const onceB = onceIn(b, fromB, toB);
    const anchors = inOrder(
      [...onceIn(a, fromA, toA)].flatMap(([line, place]) => {
        const other = onceB.get(line) ?? -1;
        return place < 0 || other < 0 ? [] : [[place, other] as const];
      }),
    );
    const pairs = anchors.length > 0 ? anchors : (toA - fromA) * (toB - fromB) <= MOST_PAIRS ? matched(a, b, rest) : [];
    if (pairs.length === 0) {
      hunks.push(rest);
      continue;
    }
    // Between the pairs, and after the last one: put down from the end, so that they are taken from the start.
    const stretches = [...pairs, [toA, toB] as const].map(([x, y], index): Hunk => {
      const [previousA, previousB] = pairs[index - 1] ?? [fromA - 1, fromB - 1];
      return { fromA: previousA + 1, toA: x, fromB: previousB + 1, toB: y };
    });
    left.push(...stretches.reverse());
  }
  return hunks;
}

/** How far a line is indented; an empty one is where nothing begins. */
const indentOf = (line = ""): number => (line.trim() === "" ? Infinity : line.search(/\S/));

const moved = ({ fromA, toA, fromB, toB }: Hunk, by: number): Hunk => ({
  fromA: fromA + by,
  toA: toA + by,
  fromB: fromB + by,
  toB: toB + by,
});

/**
 * Lines put in or taken out can often be told several ways: of two cells that both end with `},` the new one begins
 * with its `{`, or one line later. They begin where the text is indented the least — found by moving them from as
 * much as `down` lines further on, line by line, to `up` lines before where they were found.
 */
function begun(hunk: Hunk, up: number, down: number, a: readonly string[], b: readonly string[]): number {
  const [lines, from, to] = hunk.fromA < hunk.toA ? [a, hunk.fromA, hunk.toA] : [b, hunk.fromB, hunk.toB];
  let best = 0;
  while (best < down && lines[from + best] === lines[to + best]) best++;
  for (let by = best - 1; by >= -up && lines[from + by] === lines[to + by]; by--) {
    if (indentOf(lines[from + by]) < indentOf(lines[from + best])) best = by;
  }
  return best;
}

/** The lines that differ, as a person would tell it. */
function told(hunks: readonly Hunk[], a: readonly string[], b: readonly string[]): Hunk[] {
  return hunks.flatMap((hunk, index) => {
    const { fromA, toA, fromB, toB } = hunk;
    const room = (hunks[index + 1]?.fromA ?? a.length) - toA;
    if (fromA === toA || fromB === toB) {
      return [moved(hunk, begun(hunk, fromA - (hunks[index - 1]?.toA ?? 0), room, a, b))];
    }
    // A line changed, and after it a cell that came or went, are two things — when lines that stayed are between them.
    const both = Math.min(toA - fromA, toB - fromB);
    const rest: Hunk = { fromA: fromA + both, toA, fromB: fromB + both, toB };
    if (rest.fromA === toA && rest.fromB === toB) return [hunk];
    const by = begun(rest, -1, room, a, b);
    return by > 0 ? [{ fromA, toA: rest.fromA, fromB, toB: rest.fromB }, moved(rest, by)] : [hunk];
  });
}

/** What changed from `a` to `b`: characters inside changed lines, whole lines where there is nothing to hold them against. */
export function compareTexts(a: string, b: string): readonly Change[] {
  const linesA = linesOf(a);
  const linesB = linesOf(b);
  const startA = startsOf(linesA);
  const startB = startsOf(linesB);
  return told(changedLines(linesA, linesB), linesA, linesB).flatMap(({ fromA, toA, fromB, toB }) => {
    const [a0 = 0, a1 = 0, b0 = 0, b1 = 0] = [startA[fromA], startA[toA], startB[fromB], startB[toB]];
    if (fromA === toA || fromB === toB) {
      // In two parts, the first line and the others, which are shown as one: a block in one part would be moved to
      // begin a line later when its first line is the same as the one after it — two cells' `{`.
      const firstA = fromA === toA ? a0 : (startA[fromA + 1] ?? a1);
      const firstB = fromB === toB ? b0 : (startB[fromB + 1] ?? b1);
      return firstA === a1 && firstB === b1
        ? [new Change(a0, a1, b0, b1)]
        : [new Change(a0, firstA, b0, firstB), new Change(firstA, a1, firstB, b1)];
    }
    return diff(a.slice(a0, a1), b.slice(b0, b1), CHARACTERS).map(
      (change) => new Change(a0 + change.fromA, a0 + change.toA, b0 + change.fromB, b0 + change.toB),
    );
  });
}
