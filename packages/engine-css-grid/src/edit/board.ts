/**
 * The page as edit mode works on it, pure: a picture with rows of one length, a size for every row and column, who is off
 * the grid and which areas are empty — and the CHANGE a new picture or a new size is reported as (schema.ts). What a page
 * has no word for stays unsaid: one without sizes or empty areas gets no such key.
 */
import {
  areasOf,
  columnCount,
  emptyAreasOf,
  grownTo,
  isRectangle,
  namedIds,
  spelledOut,
  tokensOf,
  unplaced,
} from "../areas";
import { EMPTY, type CssGridChange, type CssGridPage } from "../schema";
import type { Sized } from "./outcomes";
import { sizesAfter, type Axis, type Origins, type Redrawn } from "./redraw";

const FRESH: Readonly<Record<Axis, string>> = { column: "1fr", row: "auto" };

/** An empty page is edited as this many empty slots. */
const BLANK = 3;

export interface Board {
  tokens: string[][];
  width: number;
  height: number;
  /** A size for each column and each row, whether the page says them or not. */
  columns: string[];
  rows: string[];
  cellIds: string[];
  /** The cells with no slot. */
  offGrid: string[];
  /** The areas drawn and not filled yet, the last one drawn last. */
  emptyAreas: string[];
  isBlank: boolean;
}

/** As many sizes as there are tracks: a page can say too few or too many of them (`validate` tells). */
function sizesFor(sizes: readonly string[] | undefined, tracks: number, fresh: string): string[] {
  const each = spelledOut(sizes ?? []);
  return Array.from({ length: tracks }, (_, index) => each[index] ?? fresh);
}

export function boardOf({ areas, cells, columns, rows, emptyAreas }: CssGridPage): Board {
  const saved = tokensOf(areas);
  const isBlank = columnCount(saved) === 0;
  const tokens = isBlank ? grownTo([], BLANK, spelledOut(columns ?? []).length || BLANK) : grownTo(saved, 0, 0);
  const cellIds = cells.map((cell) => cell.id);
  const [width, height] = [columnCount(tokens), tokens.length];
  return {
    tokens,
    width,
    height,
    columns: sizesFor(columns, width, FRESH.column),
    rows: sizesFor(rows, height, FRESH.row),
    cellIds,
    offGrid: unplaced(tokens, cellIds),
    emptyAreas: emptyAreasOf(tokens, cellIds, emptyAreas),
    isBlank,
  };
}

export const isEmptyArea = ({ emptyAreas }: Board, id: string): boolean => emptyAreas.includes(id);

/** The cells on the grid, in the order one reads them. */
export const placedIn = ({ tokens, cellIds }: Board): string[] => namedIds(tokens).filter((id) => cellIds.includes(id));

/** The empty areas that are left, and at the end the one this gesture drew: the page has not listed it yet. */
function emptyAreasAfter({ cellIds, emptyAreas }: Board, { tokens }: Redrawn): string[] {
  const all = emptyAreasOf(tokens, cellIds);
  return [...emptyAreas.filter((id) => all.includes(id)), ...all.filter((id) => !emptyAreas.includes(id))];
}

/** Whether rows or columns came, went or moved. */
const isMoved = (origins: Origins, tracks: number): boolean =>
  origins.length !== tracks || origins.some((origin, index) => origin !== index);

/**
 * A new picture as a change, with every row's and column's own size where one came or went, and the empty areas that are
 * left. A size nobody touched is not said anew, however the page writes it: whoever reads the page would get another one.
 */
export function pictureChange(template: CssGridPage, board: Board, next: Redrawn): CssGridChange {
  const columns = sizesAfter(board.columns, next.columns, FRESH.column);
  const rows = sizesAfter(board.rows, next.rows, FRESH.row);
  const emptyAreas = emptyAreasAfter(board, next);
  const isTold = (saved: readonly string[] | undefined, origins: Origins, tracks: number) =>
    saved !== undefined && (board.isBlank || isMoved(origins, tracks));
  return {
    kind: "areas",
    areas: areasOf(next.tokens),
    ...(isTold(template.columns, next.columns, board.width) ? { columns } : {}),
    ...(isTold(template.rows, next.rows, board.height) ? { rows } : {}),
    ...(emptyAreas.join(" ") !== (template.emptyAreas ?? []).join(" ") ? { emptyAreas } : {}),
  };
}

/** New sizes as one change: of the columns, of the rows, or of both. */
export const sizesChange = ({ column, row }: Partial<Record<keyof Sized, { sizes: string[] }>>): CssGridChange => ({
  kind: "tracks",
  ...(column === undefined ? {} : { columns: column.sizes }),
  ...(row === undefined ? {} : { rows: row.sizes }),
});

/* ---- a picture the browser would not take, written in the text editor ---- */

/** What is wrong with a picture so that one can put it right with a press: the slots of nobody, and an area that is none. */
export type Fault = { kind: "stranger"; row: number; column: number; name: string } | { kind: "shape"; id: string };

export const faultsOf = ({ tokens, cellIds, emptyAreas }: Board): Fault[] => [
  ...tokens.flatMap((row, r) =>
    row.flatMap((name, c): Fault[] =>
      name === EMPTY || cellIds.includes(name) || emptyAreas.includes(name)
        ? []
        : [{ kind: "stranger", row: r, column: c, name }],
    ),
  ),
  ...[...cellIds, ...emptyAreas].filter((id) => !isRectangle(tokens, id)).map((id): Fault => ({ kind: "shape", id })),
];
