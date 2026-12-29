/**
 * The PICTURE, pure (doc/ADR/0013-css-grid.md): `areas` read as a grid of
 * tokens, a cell's span, the rectangle rule CSS insists on, what the
 * engine's operations do to it, and what is wrong with a picture or its
 * sizes. What only edit mode makes of a picture is in edit/redraw.ts: this
 * module is part of every reader's download.
 */
import { EMPTY, EMPTY_AREA, TRACK_KEYWORDS, TRACK_UNITS, type Span } from "./schema";

/** A picture as rows of tokens. */
export type Tokens = readonly (readonly string[])[];

/** The rows of tokens: one string per row split on whitespace. */
export const tokensOf = (areas: readonly string[]): string[][] =>
  areas.map((row) =>
    row
      .trim()
      .split(/\s+/)
      .filter((token) => token !== ""),
  );

/** The rows back as CSS writes them. */
export const areasOf = (tokens: Tokens): string[] => tokens.map((row) => row.join(" "));

/** How many columns the picture has: the longest row's. */
export const columnCount = (tokens: Tokens): number => tokens.reduce((most, row) => Math.max(most, row.length), 0);

/** Every slot naming `id`, as `[row, column]` pairs. */
export const slotsOf = (tokens: Tokens, id: string): [number, number][] =>
  tokens.flatMap((row, r) => row.flatMap((token, c): [number, number][] => (token === id ? [[r, c]] : [])));

/** The bounding rectangle of the slots naming `id`, or undefined when it is named nowhere. */
export function spanOf(tokens: Tokens, id: string): Span | undefined {
  const slots = slotsOf(tokens, id);
  if (slots.length === 0) return undefined;
  const rs = slots.map(([r]) => r);
  const cs = slots.map(([, c]) => c);
  return { r1: Math.min(...rs), c1: Math.min(...cs), r2: Math.max(...rs), c2: Math.max(...cs) };
}

/** The span as a scenario reads it: "1-1/1-2" — rowStart-columnStart/rowEnd-columnEnd, counted from 1. */
export const spanText = ({ r1, c1, r2, c2 }: Span): string => `${r1 + 1}-${c1 + 1}/${r2 + 1}-${c2 + 1}`;

/** Whether the slots naming `id` fill their bounding rectangle exactly — CSS drops the whole picture otherwise. */
export const isRectangle = (tokens: Tokens, id: string): boolean => {
  const span = spanOf(tokens, id);
  if (span === undefined) return true;
  const area = (span.r2 - span.r1 + 1) * (span.c2 - span.c1 + 1);
  return slotsOf(tokens, id).length === area;
};

/** Whether CSS would accept the picture: equal rows and every area a rectangle. */
export const isDrawable = (tokens: Tokens): boolean =>
  tokens.length > 0 &&
  tokens.every((row) => row.length === columnCount(tokens)) &&
  namedIds(tokens).every((id) => isRectangle(tokens, id));

/** The ids the picture names, each once, in reading order. */
export const namedIds = (tokens: Tokens): string[] => [...new Set(tokens.flat().filter((token) => token !== EMPTY))];

/** The cells with no slot in the picture — edit mode's tray, and what the page warns about. */
export const unplaced = (tokens: Tokens, cellIds: readonly string[]): string[] =>
  cellIds.filter((id) => spanOf(tokens, id) === undefined);

/** The rows holding nothing but `id`: they go with it when it leaves the page, or gets a row somewhere else. */
export const rowsOnlyOf = (tokens: Tokens, id: string): number[] =>
  tokens.flatMap((row, r) => (row.includes(id) && row.every((token) => token === EMPTY || token === id) ? [r] : []));

const slotsIn = ({ r1, c1, r2, c2 }: Span): [number, number][] =>
  Array.from({ length: r2 - r1 + 1 }, (_, dr) =>
    Array.from({ length: c2 - c1 + 1 }, (_, dc): [number, number] => [r1 + dr, c1 + dc]),
  ).flat();

/** The slot another cell holds inside the rectangle, if any — why a dropped cell cannot keep its size there. */
export const holderIn = (
  tokens: Tokens,
  id: string,
  span: Span,
): { row: number; column: number; id: string } | undefined => {
  for (const [r, c] of slotsIn(span)) {
    const token = tokens[r]?.[c] ?? EMPTY;
    if (token !== EMPTY && token !== id) return { row: r, column: c, id: token };
  }
  return undefined;
};

/* ---- the picture changed ---- */

/** The picture at least `rows` × `columns`, every row the same length, new slots empty. */
export function grownTo(tokens: Tokens, rows: number, columns: number): string[][] {
  const width = Math.max(columns, columnCount(tokens));
  const padded = tokens.map((row) => [...row, ...Array<string>(Math.max(0, width - row.length)).fill(EMPTY)]);
  while (padded.length < rows) padded.push(Array<string>(width).fill(EMPTY));
  return padded;
}

/**
 * An empty row at a LINE — 0 above the first row, the picture's height below the last. A cell that reaches over the
 * line grows with it, so it stays one rectangle.
 */
export function openedAt(tokens: Tokens, line: number): string[][] {
  const width = Math.max(1, columnCount(tokens));
  const full = grownTo(tokens, 0, width);
  const fresh = Array.from({ length: width }, (_, c) => {
    const above = full[line - 1]?.[c];
    return above !== undefined && above === full[line]?.[c] ? above : EMPTY;
  });
  return [...full.slice(0, line), fresh, ...full.slice(line)];
}

/** The picture with `id` named in exactly the rectangle — its old slots emptied — grown to hold it. */
export function placed(tokens: Tokens, id: string, span: Span): string[][] {
  const grown = grownTo(tokens, span.r2 + 1, span.c2 + 1);
  return grown.map((row, r) =>
    row.map((token, c) => {
      if (r >= span.r1 && r <= span.r2 && c >= span.c1 && c <= span.c2) return id;
      return token === id ? EMPTY : token;
    }),
  );
}

/** The picture with `id` named nowhere: a widget taken off the grid. */
export const cleared = (tokens: Tokens, id: string): string[][] =>
  tokens.map((row) => row.map((token) => (token === id ? EMPTY : token)));

/**
 * Two cells' rectangles exchanged — a drop onto another widget. A cell
 * named nowhere takes the other's rectangle and leaves it with none.
 */
export const swapped = (tokens: Tokens, a: string, b: string): string[][] =>
  tokens.map((row) => row.map((token) => (token === a ? b : token === b ? a : token)));

/**
 * `id` in exactly the rectangle, whoever held it — a resize. Every other
 * cell it covers keeps the slots it has left while they still make a
 * rectangle (a neighbour shrinks), and has none otherwise: it is off the
 * grid, for the tray to hold until it is dropped somewhere.
 */
export function claimed(tokens: Tokens, id: string, span: Span): string[][] {
  const covered = new Set(
    slotsIn(span)
      .map(([r, c]) => tokens[r]?.[c] ?? EMPTY)
      .filter((token) => token !== EMPTY && token !== id),
  );
  const taken = placed(tokens, id, span);
  const broken = [...covered].filter((other) => !isRectangle(taken, other));
  return taken.map((row) => row.map((token) => (broken.includes(token) ? EMPTY : token)));
}

/**
 * The areas somebody drew and nobody filled, the last one drawn last: what the page lists, as far as the picture has it.
 * A version of this package from before the list drops it when it saves and leaves the names in the picture: those are
 * empty areas still, the higher number the later one.
 */
export function emptyAreasOf(tokens: Tokens, cellIds: readonly string[], listed: readonly string[] = []): string[] {
  const inPicture = namedIds(tokens).filter((id) => EMPTY_AREA.test(id) && !cellIds.includes(id));
  const unlisted = inPicture.filter((id) => !listed.includes(id)).sort((a, b) => numberIn(a) - numberIn(b));
  return [...unlisted, ...new Set(listed.filter((id) => inPicture.includes(id)))];
}
const numberIn = (name: string): number => Number(/\d+$/.exec(name)?.[0] ?? 0);

/* ---- what is wrong with it ---- */

/** A CSS custom identifier — what a cell id must be to name an area. */
const IDENT = /^-?[A-Za-z_][\w-]*$/;

/** A track size the browser reads: a number with a unit, a keyword, or one of CSS's sizing functions. */
const TRACK_SIZE = new RegExp(
  `^(?:\\d+(?:\\.\\d+)?(?:${TRACK_UNITS.join("|")}|em|vw|vh)|${TRACK_KEYWORDS.join("|")}|(?:minmax|repeat|fit-content)\\([^()]*\\))$`,
);
export const isTrackSize = (size: string): boolean => TRACK_SIZE.test(size.trim());

/** What stands side by side in a list: a space within brackets parts nothing. Nothing where the brackets do not match. */
function sideBySide(list: string): string[] {
  const found: string[] = [];
  let open = 0;
  let part = "";
  for (const sign of list) {
    if (sign === "(") open += 1;
    if (sign === ")") open -= 1;
    if (open < 0) return [];
    if (open > 0 || sign.trim() !== "") part += sign;
    else {
      found.push(part);
      part = "";
    }
  }
  return open === 0 ? [...found, part].filter((one) => one !== "") : [];
}

const REPEATED = /^repeat\(\s*(\d{1,3})\s*,(.*)\)$/s;
/** One size for each track, also where a page says several with CSS's `repeat(2, 1fr)`. */
export const spelledOut = (sizes: readonly string[]): string[] =>
  sizes.flatMap((size) => {
    const [, times, list = ""] = REPEATED.exec(size.trim()) ?? [];
    const each = sideBySide(list);
    return each.length === 0 ? [size] : Array.from({ length: Number(times) }, () => each).flat();
  });

/** What a page says beside its picture: the sizes, and the areas that are empty on purpose. */
interface Beside {
  columns?: readonly string[] | undefined;
  rows?: readonly string[] | undefined;
  gap?: string | undefined;
  emptyAreas?: readonly string[] | undefined;
}

/**
 * Everything wrong with a picture and its tracks, as sentences: rows of
 * unequal length, a token that is neither a cell nor an empty area, an area
 * that is no rectangle (CSS drops the whole picture then), a cell or an
 * empty area with no slot, tracks that do not match the grid, a size the
 * browser cannot read.
 */
export function pictureProblems(
  areas: readonly string[],
  cellIds: readonly string[],
  { columns, rows, gap, emptyAreas = [] }: Beside,
): string[] {
  const tokens = tokensOf(areas);
  const width = columnCount(tokens);
  const problems: string[] = [];
  tokens.forEach((row, r) => {
    if (row.length !== width) problems.push(`row ${r + 1} has ${row.length} slots, the widest row ${width}`);
    row.forEach((token, c) => {
      if (token === EMPTY) return;
      if (!IDENT.test(token)) problems.push(`slot row ${r + 1} column ${c + 1} names "${token}", not an identifier`);
      else if (!cellIds.includes(token) && !emptyAreas.includes(token)) {
        const why = EMPTY_AREA.test(token) ? "an empty area that emptyAreas does not list" : "which is not a cell";
        problems.push(`slot row ${r + 1} column ${c + 1} names "${token}", ${why}`);
      }
    });
  });
  for (const id of namedIds(tokens)) {
    if (!isRectangle(tokens, id)) problems.push(`area "${id}" is not a rectangle — the browser drops the picture`);
  }
  for (const id of unplaced(tokens, cellIds)) {
    problems.push(`cell "${id}" has no slot and is placed after the grid`);
  }
  for (const name of new Set(emptyAreas)) {
    if (cellIds.includes(name)) problems.push(`emptyAreas names "${name}", which is a cell`);
    else if (spanOf(tokens, name) === undefined) problems.push(`emptyAreas names "${name}", which has no slot`);
  }
  // A page whose last widget was taken out keeps its columns' sizes for the next one: they belong to no picture yet.
  if (columns !== undefined && tokens.length > 0 && columns.length !== width) {
    problems.push(`columns has ${columns.length} sizes for ${width} columns`);
  }
  if (rows !== undefined && rows.length !== tokens.length) {
    problems.push(`rows has ${rows.length} sizes for ${tokens.length} rows`);
  }
  columns?.forEach((size, c) => {
    if (!isTrackSize(size)) problems.push(`columns[${c}] "${size}" is not a track size`);
  });
  rows?.forEach((size, r) => {
    if (!isTrackSize(size)) problems.push(`rows[${r}] "${size}" is not a track size`);
  });
  if (gap !== undefined && !/^\d+(\.\d+)?(px|rem|em|%)$/.test(gap.trim())) {
    problems.push(`gap "${gap}" is not a length`);
  }
  return problems;
}
