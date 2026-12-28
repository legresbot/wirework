/**
 * What WOULD happen, pure: a widget moved to a target, an edge pulled to a track — the picture afterwards, the sentence
 * that says it, and a mark on everybody it touches. The pointer, the keyboard and the panel ask the same questions here,
 * so the preview is always the change itself and all of them say it in the same words.
 */
import { claimed, cleared, columnCount, rowsOnlyOf, spanOf, swapped, type Tokens } from "../areas";
import { EMPTY, type Span } from "../schema";
import type { Target } from "./aim";
import {
  NO_GRAB,
  dropped,
  filled,
  ontoRowLine,
  redrawn,
  resizedBy,
  sizeOf,
  type Axis,
  type Grab,
  type Redrawn,
  type Size,
  type Slot,
} from "./redraw";
import { kindOf, pulledColumns, pulledRow, pulledSide, type PulledRow, type Units } from "./tracks";
import * as words from "./words";

/** The grid a gesture works on: its picture and what its cells are called. */
export interface Grid {
  tokens: Tokens;
  nameOf: (id: string) => string;
  /** Drawn and not filled yet: a widget goes INTO it, and without a slot it is gone, not in the tray. */
  isEmptyArea: (id: string) => boolean;
  /** The size a widget in the tray had before it lost its place in this edit. */
  sizeOff: (id: string) => Size | undefined;
}

/** An outline over the grid: where something goes (`here`, `there`), who gives way (`less`, `more`, `out`), what disappears (`gone`). */
export interface SpanMark {
  kind: "here" | "there" | "less" | "more" | "out" | "gone";
  span: Span;
  /** Whom the words on it are about. */
  who?: string | undefined;
  text?: string | undefined;
  cell?: string | undefined;
}

/** A line across the grid where a row or a column comes; `from`–`to` are the tracks the widget will have on it. */
export interface LineMark {
  kind: "line";
  axis: Axis;
  line: number;
  from: number;
  to: number;
  text: string;
}
/** A line that is being pulled, so many pixels from the grid's own edge. */
export interface PullMark {
  kind: "pull";
  axis: Axis;
  at: number;
}
/** The outline of a widget whose corner is pulled, in pixels from the grid's own edge: no slots have that size yet. */
export interface BoxMark {
  kind: "box";
  cell: string;
  left: number;
  top: number;
  width: number;
  height: number;
}
export type Mark = SpanMark | LineMark | PullMark | BoxMark;

/** The sizes a pulled line or corner leaves behind, all of an axis' where one changes, and how large each is in pixels. */
export type Sized = Partial<Record<Axis, { sizes: string[]; pixels: readonly number[] }>>;

export interface Outcome {
  /** The one word for all of it: as long as it is the same, the same thing is shown. */
  key: string;
  title: string;
  sentence: string;
  marks: readonly Mark[];
  tray: boolean;
  /** The picture after letting go; undefined where nothing would change. */
  next: Redrawn | undefined;
  /** The sizes after letting go, where a line or a corner is pulled. */
  sized: Sized | undefined;
  /** What the marks say about everybody else, for whoever sees none: "Run gets narrower." */
  others: string;
  /** What is read out once it has happened, about everybody else, too. */
  done: string;
}

/** One after the other, as far as there is anything to say. */
export const inSentences = (...sentences: readonly string[]): string =>
  sentences.filter((said) => said !== "").join(" ");

/** What is read out before it happens. */
export const heardOf = ({ title, sentence, others }: Outcome): string =>
  others === "" ? `${title} ${sentence}` : `${title} ${sentence}. ${others}`;

/** Somebody who neither moves nor is named by the sentence, for whoever hears the page: before it happens, and after. */
interface Aside {
  before: string;
  after: string;
}

/** An outcome from what matters of it. */
export function outcome(
  title: string,
  sentence: string,
  rest: Partial<Pick<Outcome, "marks" | "tray" | "next" | "sized" | "done">> & { others?: readonly Aside[] } = {},
): Outcome {
  const { marks = [], tray = false, next, sized, done = "", others = [] } = rest;
  return {
    key: JSON.stringify([title, sentence, marks, tray]),
    title,
    sentence,
    marks,
    tray,
    next,
    sized,
    others: inSentences(...others.map(({ before }) => before)),
    done: inSentences(done, ...others.map(({ after }) => after)),
  };
}

const isSame = (next: Redrawn, tokens: Grid["tokens"]): boolean =>
  JSON.stringify(next.tokens) === JSON.stringify(tokens);

/** A mark on everybody but the mover who is bigger, smaller or gone afterwards. */
const touched = ({ tokens, nameOf, isEmptyArea }: Grid, next: Redrawn, mover: string | undefined) =>
  resizedBy(tokens, next.tokens, mover).map(({ id, was, now }): SpanMark => {
    const smaller = now !== undefined && (now.r2 - now.r1 < was.r2 - was.r1 || now.c2 - now.c1 < was.c2 - was.c1);
    // What is LEFT of a neighbour is outlined, not what it loses: that the mover's own outline covers.
    return {
      kind: now === undefined ? "out" : smaller ? "less" : "more",
      span: smaller ? now : was,
      who: nameOf(id),
      text: now === undefined && isEmptyArea(id) ? words.GOES_AWAY : words.changes(was, now),
      cell: id,
    };
  });

/** The same in words, for whoever sees no mark. */
const asides = ({ tokens, nameOf, isEmptyArea }: Grid, next: Redrawn, mover: string): Aside[] =>
  resizedBy(tokens, next.tokens, mover).map(({ id, was, now }) => {
    const name = nameOf(id);
    if (now === undefined && isEmptyArea(id)) return { before: words.areaGoes(name), after: words.isGone(name) };
    return { before: words.othersChange(name, was, now), after: words.othersChanged(name, was, now) };
  });

/** The widget in a new row at a line. */
function ontoLine(
  grid: Grid,
  id: string,
  { line, column }: Extract<Target, { kind: "row-line" }>,
  grab: Grab,
): Outcome {
  const { tokens, nameOf } = grid;
  const name = nameOf(id);
  const next = ontoRowLine(tokens, id, line, column, grab.dc);
  const span = spanOf(next.tokens, id);
  if (isSame(next, tokens) || span === undefined) return outcome(name, words.STAYS);
  const last = columnCount(tokens) - 1;
  const left = rowsOnlyOf(tokens, id);
  return outcome(name, words.getsRow(line, tokens.length), {
    marks: [
      { kind: "line", axis: "row", line, from: span.c1, to: span.c2, text: words.NEW_ROW },
      ...left.map((row): Mark => ({
        kind: "gone",
        span: { r1: row, r2: row, c1: 0, c2: last },
        text: words.GONE_ROW,
      })),
      ...touched(grid, next, id),
    ],
    next,
    done: words.nowAt(name, span),
    others: [
      ...(left.length === 0 ? [] : [{ before: words.rowsGo(left), after: words.rowsGone(left) }]),
      ...asides(grid, next, id),
    ],
  });
}

/** The widget onto a slot: with whoever is there it changes places, an empty one it takes, with its size where there is room. */
function ontoSlot(grid: Grid, id: string, slot: Slot, grab: Grab): Outcome {
  const { tokens, nameOf } = grid;
  const name = nameOf(id);
  const was = spanOf(tokens, id);
  const held = tokens[slot.row]?.[slot.column] ?? EMPTY;
  const into = grid.isEmptyArea(held) && !grid.isEmptyArea(id) ? spanOf(tokens, held) : undefined;
  if (into !== undefined) {
    return outcome(name, words.goesInto(nameOf(held)), {
      marks: [{ kind: "here", span: into, who: name, text: words.COMES_HERE, cell: id }],
      next: redrawn(filled(tokens, id, held), tokens),
      done: words.nowAt(name, into),
    });
  }
  if (held !== EMPTY && held !== id) {
    const next = redrawn(swapped(tokens, id, held), tokens);
    const there = spanOf(tokens, held);
    const other = nameOf(held);
    if (there === undefined) return outcome(name, words.STAYS);
    return outcome(name, was === undefined ? words.takesPlaceOf(other) : words.swapsWith(other, was, there), {
      marks:
        was === undefined
          ? [
              { kind: "here", span: there, cell: id },
              { kind: "out", span: there, who: other, text: words.changes(there, undefined), cell: held },
            ]
          : [
              { kind: "here", span: there, who: name, text: words.COMES_HERE, cell: id },
              { kind: "there", span: was, who: other, text: words.GOES_HERE, cell: held },
            ],
      next,
      done: was === undefined ? words.nowAt(name, there) : words.changedPlaces(name, other),
      others: was === undefined ? asides(grid, next, id) : [],
    });
  }
  const had = was === undefined ? grid.sizeOff(id) : sizeOf(was);
  const next = redrawn(dropped(tokens, id, slot, grab, had), tokens);
  const span = spanOf(next.tokens, id);
  if (isSame(next, tokens) || span === undefined) return outcome(name, words.STAYS);
  return outcome(name, words.goesTo(span, had), {
    marks: [{ kind: "here", span, who: name, text: words.COMES_HERE, cell: id }],
    next,
    done: words.nowAt(name, span),
  });
}

/** A widget moved to a target. */
export function moveOutcome(grid: Grid, id: string, target: Target, grab: Grab = NO_GRAB): Outcome {
  const name = grid.nameOf(id);
  switch (target.kind) {
    case "nowhere":
      return outcome(name, words.NOTHING);
    case "tray":
      return spanOf(grid.tokens, id) === undefined
        ? outcome(name, words.STAYS_OFF)
        : outcome(name, grid.isEmptyArea(id) ? words.GOES_AWAY : words.GOES_OFF, {
            tray: true,
            next: redrawn(cleared(grid.tokens, id), grid.tokens),
            done: grid.isEmptyArea(id) ? words.isGone(name) : words.nowAt(name, undefined),
          });
    case "row-line":
      return ontoLine(grid, id, target, grab);
    case "slot":
      return ontoSlot(grid, id, target, grab);
  }
}

/** A widget over exactly these slots, whoever held them: an edge pulled, or the same with the keyboard. */
export function resizeOutcome(grid: Grid, id: string, span: Span): Outcome {
  const { tokens, nameOf } = grid;
  const name = nameOf(id);
  const next = redrawn(claimed(tokens, id, span), tokens);
  if (isSame(next, tokens)) return outcome(name, words.sizeWords(span));
  return outcome(name, words.sizeWords(span), {
    // Its own outline needs no label: the sentence at the pointer says the size, the labels are for everybody else.
    marks: [{ kind: "here", span, cell: id }, ...touched(grid, next, id)],
    next,
    done: words.nowAt(name, span),
    others: asides(grid, next, id),
  });
}

/** A new, empty area drawn over these slots: over a widget it takes them as a pulled edge does. */
export function drawOutcome(grid: Grid, id: string, span: Span): Outcome {
  const next = redrawn(claimed(grid.tokens, id, span), grid.tokens);
  return outcome(words.NEW_AREA, words.sizeWords(span), {
    marks: [{ kind: "here", span, text: words.NEW_AREA, cell: id }, ...touched(grid, next, id)],
    next,
    // The page does not have it yet, so it cannot be asked for its name.
    done: words.nowAt(words.emptyArea(id), span),
    others: asides(grid, next, id),
  });
}

/* ---- sizes: a line between two columns or below a row pulled, or a widget's corner ---- */

/** A size for every column and every row. */
export interface Sizes {
  columns: readonly string[];
  rows: readonly string[];
}
/** The same in pixels, as the page is laid out with them. */
export interface Laid {
  columns: readonly number[];
  rows: readonly number[];
}

/** The page's sizes as they are when a line or a corner is taken hold of, and what others would make of the page. */
export interface HeldSizes extends Sizes {
  pixels: Laid;
  /** The page with other sizes: in edit mode, or as whoever reads it has it, without the widgets' bars. */
  lay: (sizes: Sizes, as?: "page" | "read") => Laid;
  units: Units;
  gap: number;
}

const isAsSaved = (sizes: readonly string[], saved: readonly string[]): boolean => sizes.join(" ") === saved.join(" ");
const sum = (lengths: readonly number[]): number => lengths.reduce((all, length) => all + length, 0);

/** The line before column `line`, pulled so many pixels; `start` is where the column left of it begins, seen from the grid's edge. */
export function columnLineOutcome(held: HeldSizes, line: number, by: number, start: number): Outcome {
  const pulled = pulledColumns(held.columns, held.pixels.columns, line, by, held.units);
  if (pulled === undefined) return outcome(words.trackName("column", line - 1), words.STAYS);
  const { sizes } = pulled;
  // The page says how wide they get: with a flexible one further left, the column begins elsewhere, too.
  const { columns: pixels } = held.lay({ columns: sizes, rows: held.rows });
  const [title, sentence] = words.pulledColumnWords(line, pulled, pixels);
  const moved = sum(pixels.slice(0, line)) - sum(held.pixels.columns.slice(0, line - 1));
  return outcome(title, sentence, {
    marks: [{ kind: "pull", axis: "column", at: Math.round(start + moved + held.gap / 2) }],
    sized: isAsSaved(sizes, held.columns) ? undefined : { column: { sizes, pixels } },
    done: `${title}. ${sentence}.`,
  });
}

export interface RowPulled extends PulledRow {
  /** How tall it is to whoever reads the page, and whether the bars make it higher here. */
  pixels: number;
  hasBars: boolean;
  /** The rows that are lower and taller for it. */
  shorter: readonly number[];
  taller: readonly number[];
}

/** Row `index` pulled to a height, with these columns. */
function rowPulled(held: HeldSizes, columns: readonly string[], index: number, height: number): RowPulled | undefined {
  const laid = (rows: readonly string[]) => held.lay({ columns, rows }).rows;
  const read = (rows: readonly string[]) => held.lay({ columns, rows }, "read").rows;
  const pulled = pulledRow(held.rows, index, height, { laid, read, units: held.units });
  if (pulled === undefined) return undefined;
  const [was, now] = [laid(held.rows), laid(pulled.sizes)];
  const others = (sign: 1 | -1) =>
    was.flatMap((tall, at) => (at !== index && ((now[at] ?? 0) - tall) * sign >= 1 ? [at] : []));
  const pixels = read(pulled.sizes)[index] ?? 0;
  return {
    ...pulled,
    pixels: Math.round(pixels),
    hasBars: kindOf(pulled.sizes[index] ?? "") === "flexible" && (now[index] ?? 0) - pixels >= 1,
    shorter: others(-1),
    taller: others(1),
  };
}

/** The line below a row, pulled to a height; `start` is where the row begins, seen from the grid's edge. */
export function rowLineOutcome(held: HeldSizes, index: number, height: number, start: number): Outcome {
  const { columns } = held;
  const pulled = rowPulled(held, columns, index, height);
  if (pulled === undefined) return outcome(words.trackName("row", index), words.STAYS);
  const { sizes } = pulled;
  const { rows: pixels } = held.lay({ columns, rows: sizes });
  const [title, sentence] = words.pulledRowWords(index, pulled);
  return outcome(title, sentence, {
    marks: [{ kind: "pull", axis: "row", at: Math.round(start + (pixels[index] ?? 0) + held.gap / 2) }],
    sized: isAsSaved(sizes, held.rows) ? undefined : { row: { sizes, pixels } },
    done: `${title}: ${sentence}.`,
  });
}

/** A corner pulled less than this along an axis leaves that size alone: a hand that goes down strays sideways. */
const STRAYS = 8;

/**
 * A widget's corner, pulled so many pixels: its right side is the line at the right of its last column, its lower side the
 * line below its last row, and each of them is pulled as that line is. `origin` is where the first column and the first row
 * begin, seen from the grid's edge.
 */
export function cornerOutcome(
  { tokens, nameOf }: Grid,
  id: string,
  held: HeldSizes,
  by: { x: number; y: number },
  origin: { x: number; y: number },
): Outcome {
  const name = nameOf(id);
  const span = spanOf(tokens, id);
  if (span === undefined) return outcome(name, words.STAYS);
  const isWider = Math.abs(by.x) >= STRAYS;
  const isTaller = Math.abs(by.y) >= STRAYS;
  const side = isWider
    ? pulledSide(held.columns, held.pixels.columns, { first: span.c1, last: span.c2 }, by.x, held.units)
    : undefined;
  const columns = typeof side === "object" ? side.sizes : held.columns;
  const row = isTaller
    ? (rowPulled(held, columns, span.r2, (held.pixels.rows[span.r2] ?? 0) + by.y) ?? "written")
    : undefined;
  const rows = typeof row === "object" ? row.sizes : held.rows;

  const laid = held.lay({ columns, rows });
  const across = (lengths: readonly number[], first: number, last: number) =>
    Math.round(sum(lengths.slice(first, last + 1)) + (last - first) * held.gap);
  const upTo = (lengths: readonly number[], first: number) =>
    Math.round(sum(lengths.slice(0, first)) + first * held.gap);
  const left = Math.round(origin.x) + upTo(laid.columns, span.c1);
  const top = Math.round(origin.y) + upTo(laid.rows, span.r1);
  const width = across(laid.columns, span.c1, span.c2);
  const height = across(laid.rows, span.r1, span.r2);
  const sized: Sized = {
    ...(isAsSaved(columns, held.columns) ? {} : { column: { sizes: [...columns], pixels: laid.columns } }),
    ...(isAsSaved(rows, held.rows) ? {} : { row: { sizes: [...rows], pixels: laid.rows } }),
  };
  const line = (axis: Axis, at: number): PullMark[] => (sized[axis] === undefined ? [] : [{ kind: "pull", axis, at }]);

  const said = [
    ...(side === undefined ? [] : [words.widthWords(span.c2, side, laid.columns)]),
    ...(row === undefined ? [] : [words.heightWords(span.r2, row)]),
  ];
  return outcome(name, said.length === 0 ? words.BOTH_WAYS : said.join("\n"), {
    marks: [
      { kind: "box", cell: id, left, top, width, height },
      ...line("column", left + width + held.gap / 2),
      ...line("row", top + height + held.gap / 2),
    ],
    sized: sized.column === undefined && sized.row === undefined ? undefined : sized,
    done: `${name}. ${said.join(". ")}.`,
  });
}
