/**
 * What a GESTURE makes of the picture, pure (doc/ADR/0013-css-grid.md): a widget dropped on a slot or on the line between
 * two rows, an edge pulled, an area drawn and filled, a row or a column that comes or goes — and which of its size every
 * row and column keeps. Rows and columns, and the LINES between them, count from 0.
 */
import {
  cleared,
  columnCount,
  grownTo,
  holderIn,
  namedIds,
  openedAt,
  placed,
  rowsOnlyOf,
  slotsOf,
  spanOf,
  swapped,
  type Tokens,
} from "../areas";
import { EMPTY, type Span } from "../schema";

export type Axis = "row" | "column";
export interface Slot {
  row: number;
  column: number;
}

/* ---- a drop on a slot ---- */

/** Where a rectangle of `size` starting at `start` may begin: inside the grid — or past its edge by the one track the pointer asks for. */
const fitted = (start: number, size: number, limit: number, pointer: number): number =>
  Math.max(0, Math.min(start, Math.max(limit, pointer + 1) - size));

/** Which slot of a widget it was taken hold of by, counted from its first one. */
export interface Grab {
  dr: number;
  dc: number;
}
export const NO_GRAB: Grab = { dr: 0, dc: 0 };

/** How many slots a widget covers. */
export interface Size {
  rows: number;
  columns: number;
}
export const sizeOf = ({ r1, c1, r2, c2 }: Span): Size => ({ rows: r2 - r1 + 1, columns: c2 - c1 + 1 });
export const isSameSize = (a: Size, b: Size): boolean => a.rows === b.rows && a.columns === b.columns;

/**
 * The picture after `id` is DROPPED with the pointer over a slot — a move.
 * Onto a slot another cell holds, the two swap places. Onto an empty slot
 * (or its own) the cell keeps its size where it was grabbed (`grab` is the
 * grabbed slot's offset inside it) when those slots are free, else with its
 * corner at the slot, else it takes the one slot: a drop is never refused.
 * A cell with no slot has `sizeOff`, the size it had before it lost it.
 */
export function dropped(
  tokens: Tokens,
  id: string,
  slot: Slot,
  grab: Grab = NO_GRAB,
  sizeOff: Size = { rows: 1, columns: 1 },
): string[][] {
  const held = tokens[slot.row]?.[slot.column] ?? EMPTY;
  if (held !== EMPTY && held !== id) return swapped(tokens, id, held);
  const span = spanOf(tokens, id);
  const height = tokens.length;
  const width = columnCount(tokens);
  const size = span === undefined ? sizeOff : sizeOf(span);
  const rows = Math.min(size.rows, Math.max(1, height));
  const columns = Math.min(size.columns, Math.max(1, width));
  const sized = (r: number, c: number): Span => {
    const r1 = fitted(r, rows, height, slot.row);
    const c1 = fitted(c, columns, width, slot.column);
    return { r1, c1, r2: r1 + rows - 1, c2: c1 + columns - 1 };
  };
  const target = [sized(slot.row - grab.dr, slot.column - grab.dc), sized(slot.row, slot.column)].find(
    (candidate) => holderIn(tokens, id, candidate) === undefined,
  );
  return placed(tokens, id, target ?? { r1: slot.row, c1: slot.column, r2: slot.row, c2: slot.column });
}

/** An empty area with a cell in it: its slots are the cell's, the cell's old ones are empty. */
export const filled = (tokens: Tokens, id: string, area: string): string[][] => swapped(cleared(tokens, id), id, area);

/** What the next area drawn is called: the lowest number that is free, and no cell's id. */
export function nextEmptyArea(tokens: Tokens, cellIds: readonly string[]): string {
  const taken = new Set([...namedIds(tokens), ...cellIds]);
  for (let number = 1; ; number += 1) if (!taken.has(`empty-${number}`)) return `empty-${number}`;
}

/** The rectangle between two slots, whichever way it was drawn. */
export const spanBetween = (a: Slot, b: Slot): Span => ({
  r1: Math.min(a.row, b.row),
  c1: Math.min(a.column, b.column),
  r2: Math.max(a.row, b.row),
  c2: Math.max(a.column, b.column),
});

/** One slot filled with `id`, or emptied with undefined. */
export const withSlot = (tokens: Tokens, row: number, column: number, id: string | undefined): string[][] =>
  grownTo(tokens, row + 1, column + 1).map((tokensOfRow, r) =>
    tokensOfRow.map((token, c) => (r === row && c === column ? (id ?? EMPTY) : token)),
  );

/**
 * An area that is no rectangle made one, so that nobody else gives anything for it: around all its slots where nothing is
 * between them, else as far as it reaches from its first slot as one.
 */
export function squared(tokens: Tokens, id: string): string[][] {
  const around = spanOf(tokens, id);
  if (around === undefined) return tokens.map((row) => [...row]);
  if (holderIn(tokens, id, around) === undefined) return placed(tokens, id, around);
  const { r1 } = around;
  const c1 = tokens[r1]?.indexOf(id) ?? 0;
  let c2 = c1;
  while (tokens[r1]?.[c2 + 1] === id) c2 += 1;
  let r2 = r1;
  while (tokens[r2 + 1]?.slice(c1, c2 + 1).every((token) => token === id) === true) r2 += 1;
  return placed(tokens, id, { r1, c1, r2, c2 });
}

/* ---- rows and columns that come, go and move, and the size each of them keeps ---- */

/** Which track of the picture before each track is — its size goes with it —, undefined for a new one. */
export type Origins = readonly (number | undefined)[];

/** A picture after a change, and where its rows and columns come from. */
export interface Redrawn {
  tokens: string[][];
  rows: Origins;
  columns: Origins;
}

const upTo = (count: number): number[] => Array.from({ length: count }, (_, index) => index);

/** A picture whose rows and columns are those it had, any past the end new. */
export const redrawn = (tokens: string[][], before: Tokens): Redrawn => ({
  tokens,
  rows: upTo(tokens.length).map((r) => (r < before.length ? r : undefined)),
  columns: upTo(columnCount(tokens)).map((c) => (c < columnCount(before) ? c : undefined)),
});

/** The sizes the tracks have after it: each its own, a new one `fresh`. */
export const sizesAfter = (sizes: readonly string[], origins: Origins, fresh: string): string[] =>
  origins.map((origin) => (origin === undefined ? fresh : (sizes[origin] ?? fresh)));

/** Rows for columns: what is said once for rows holds for columns too. */
const turned = (tokens: Tokens): string[][] =>
  upTo(columnCount(tokens)).map((c) => tokens.map((row) => row[c] ?? EMPTY));

/** An empty row at a line; a cell that reaches over it grows with it. */
export function withRowAt(tokens: Tokens, line: number): Redrawn {
  const opened = openedAt(tokens, line);
  const rows = upTo(tokens.length);
  return { ...redrawn(opened, tokens), rows: [...rows.slice(0, line), undefined, ...rows.slice(line)] };
}

/** The same for a column. */
export function withColumnAt(tokens: Tokens, line: number): Redrawn {
  const { tokens: opened, rows, columns } = withRowAt(turned(tokens), line);
  return { tokens: turned(opened), rows: columns, columns: rows };
}

const countOf = (slots: readonly string[], id: string): number => slots.filter((token) => token === id).length;

const slotsAlong = (tokens: Tokens, axis: Axis, index: number): readonly string[] =>
  axis === "row" ? (tokens[index] ?? []) : tokens.map((row) => row[index] ?? EMPTY);

/** The cells of a row or a column that have no slot anywhere else: why it cannot go. */
export function onlyIn(tokens: Tokens, axis: Axis, index: number): string[] {
  const slots = slotsAlong(tokens, axis, index);
  return namedIds([slots]).filter((id) => slotsOf(tokens, id).length === countOf(slots, id));
}

/** The picture without one row — or undefined when a cell would lose its only slots. */
export const withoutRow = (tokens: Tokens, row: number): string[][] | undefined =>
  onlyIn(tokens, "row", row).length === 0 ? tokens.filter((_, r) => r !== row).map((r) => [...r]) : undefined;

/** The picture without one column — or undefined when a cell would lose its only slots. */
export const withoutColumn = (tokens: Tokens, column: number): string[][] | undefined =>
  onlyIn(tokens, "column", column).length === 0 ? tokens.map((row) => row.filter((_, c) => c !== column)) : undefined;

/**
 * The picture without a row or a column, every other one with its own size; undefined where a cell has no other slot, or
 * where it is the only one. The empty areas that lie in it alone go with it: nobody misses anything in them.
 */
export function withoutTrack(
  tokens: Tokens,
  axis: Axis,
  index: number,
  emptyAreas: readonly string[] = [],
): Redrawn | undefined {
  if ((axis === "row" ? tokens.length : columnCount(tokens)) < 2) return undefined;
  const kept = onlyIn(tokens, axis, index)
    .filter((id) => emptyAreas.includes(id))
    .reduce<Tokens>((left, id) => cleared(left, id), tokens);
  const next = axis === "row" ? withoutRow(kept, index) : withoutColumn(kept, index);
  if (next === undefined) return undefined;
  const tracks = (count: number, along: boolean) => upTo(count).filter((track) => !along || track !== index);
  return {
    tokens: next,
    rows: tracks(tokens.length, axis === "row"),
    columns: tracks(columnCount(tokens), axis === "column"),
  };
}

/**
 * Whether the line between two rows can be aimed at in a column: only where two DIFFERENT areas meet, never inside a tall
 * cell. An empty slot is an area of its own.
 */
export function isRowLine(tokens: Tokens, line: number, column: number): boolean {
  const above = tokens[line - 1]?.[column];
  return above === undefined || above === EMPTY || above !== tokens[line]?.[column];
}

/**
 * `id` in a NEW row at a line, one row high: as many columns as it had — all of them for a cell with no slot —, under the
 * pointer's column (`grab` columns into it), moved sideways or narrowed as far as the row is free. The rows it leaves
 * empty go, and the first one's size with it to the new row: a cell with a row of its own takes the row along. Inside a
 * tall cell there is no line (`isRowLine`): nothing changes there.
 */
export function ontoRowLine(tokens: Tokens, id: string, line: number, column: number, grab = 0): Redrawn {
  const span = spanOf(tokens, id);
  const { tokens: opened, columns } = withRowAt(cleared(tokens, id), line);
  const free = opened[line] ?? [];
  if (free[column] !== EMPTY) return redrawn(grownTo(tokens, 0, free.length), tokens);
  let first = column;
  let last = column;
  while (first > 0 && free[first - 1] === EMPTY) first -= 1;
  while (last < free.length - 1 && free[last + 1] === EMPTY) last += 1;
  const width = Math.min(span === undefined ? free.length : sizeOf(span).columns, last - first + 1);
  const c1 = Math.max(first, Math.min(column - grab, last - width + 1));
  const next = placed(opened, id, { r1: line, c1, r2: line, c2: c1 + width - 1 });
  const gone = rowsOnlyOf(tokens, id);
  // The new row stands at `line` and has taken over the first gone one's size, so it is told by its place, not by its origin.
  const rows: Origins = [...upTo(line), gone[0], ...upTo(tokens.length - line).map((r) => r + line)];
  const stays = (index: number) => index === line || !gone.includes(rows[index] ?? -1);
  return { tokens: next.filter((_, r) => stays(r)), rows: rows.filter((_, r) => stays(r)), columns };
}

/** A cell whose size a change alters, or that it leaves with no slot. */
export interface Resized {
  id: string;
  was: Span;
  now: Span | undefined;
}

/** Every cell but `mover` that is bigger or smaller afterwards, or has no slot any more: all of them are named before the drop. */
export const resizedBy = (before: Tokens, after: Tokens, mover: string | undefined): Resized[] =>
  namedIds(before).flatMap((id): Resized[] => {
    const was = spanOf(before, id);
    const now = spanOf(after, id);
    if (id === mover || was === undefined) return [];
    return now !== undefined && isSameSize(sizeOf(now), sizeOf(was)) ? [] : [{ id, was, now }];
  });

/* ---- an edge pulled ---- */

/** The edges and the corner a cell is resized by. */
export const RESIZE_EDGES = ["n", "e", "s", "w", "se"] as const;
export type ResizeEdge = (typeof RESIZE_EDGES)[number];

/** The cell's rectangle with one edge (or its bottom-right corner) pulled to a slot; never less than one slot. */
export function resizedSpan(span: Span, edge: ResizeEdge, slot: Slot): Span {
  switch (edge) {
    case "n":
      return { ...span, r1: Math.min(span.r2, slot.row) };
    case "s":
      return { ...span, r2: Math.max(span.r1, slot.row) };
    case "w":
      return { ...span, c1: Math.min(span.c2, slot.column) };
    case "e":
      return { ...span, c2: Math.max(span.c1, slot.column) };
    case "se":
      return { ...span, r2: Math.max(span.r1, slot.row), c2: Math.max(span.c1, slot.column) };
  }
}

/** Where a track begins and ends on the screen, along its axis. */
export interface Extent {
  start: number;
  end: number;
}

/** How far into a track a pulled edge must be to take it, at most: half of one is much where the track is as high as the window. */
const TAKES_AT = 64;

/**
 * The track an EDGE pulled to `at` ends in. One is taken once the edge is half way into it, and let go by the same measure
 * on the way back; never past the picture's end, never past `anchor`, the track of the cell's other edge. `from` is the
 * track the edge was in when the pull began.
 */
export function pulledTo(
  tracks: readonly Extent[],
  side: "start" | "end",
  { from, anchor }: { from: number; anchor: number },
  at: number,
): number {
  const step = side === "end" ? 1 : -1;
  // Mirrored for the other side, so that the edge always moves outwards along growing numbers.
  const outwards = (track: Extent) =>
    side === "end" ? { near: track.start, far: track.end } : { near: -track.end, far: -track.start };
  let reached = anchor;
  for (let index = anchor + step; index >= 0 && index < tracks.length; index += step) {
    const track = tracks[index];
    if (track === undefined) break;
    const { near, far } = outwards(track);
    const into = Math.min((far - near) / 2, TAKES_AT);
    const held = (index - from) * step <= 0;
    if (at * step < (held ? far - into : near + into)) break;
    reached = index;
  }
  return reached;
}

/** The slot an edge at `point` has been pulled to, on the axes the edge moves. */
export function pulledSlot(
  { rows, columns }: { rows: readonly Extent[]; columns: readonly Extent[] },
  span: Span,
  edge: ResizeEdge,
  { x, y }: { x: number; y: number },
): Slot {
  const row =
    edge === "n"
      ? pulledTo(rows, "start", { from: span.r1, anchor: span.r2 }, y)
      : pulledTo(rows, "end", { from: span.r2, anchor: span.r1 }, y);
  const column =
    edge === "w"
      ? pulledTo(columns, "start", { from: span.c1, anchor: span.c2 }, x)
      : pulledTo(columns, "end", { from: span.c2, anchor: span.c1 }, x);
  return { row, column };
}
