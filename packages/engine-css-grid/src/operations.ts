/**
 * The css-grid operations, PURE (hosts replay them): a cell appended — where
 * it was asked for (spots.ts), into the empty area drawn last, or as a row of
 * its own —, a cell removed with
 * its slots emptied, one put back where another layout has it, a change
 * applied, and what `validate` says about the picture and the tracks
 * (areas.ts).
 */
import type { CellBase, CellSize, NewCellPlace } from "@wirework/schema";
import {
  areasOf,
  claimed,
  cleared,
  columnCount,
  emptyAreasOf,
  grownTo,
  openedAt,
  pictureProblems,
  rowsOnlyOf,
  spanOf,
  spelledOut,
  swapped,
  tokensOf,
  unplaced,
} from "./areas";
import type { CssGridChange, CssGridPage } from "./schema";
import { drawnIn, spotOf } from "./spots";

const DEFAULT_ROW = "auto";

const idsOf = (cells: readonly CellBase[]): string[] => cells.map((cell) => cell.id);

export const emptyCssGrid = (): CssGridPage => ({ engine: "css-grid", areas: [], cells: [] });

/** The template with these empty areas — without the key where there is none. */
function withEmptyAreas(template: CssGridPage, emptyAreas: readonly string[]): CssGridPage {
  const { emptyAreas: _before, ...rest } = template;
  return emptyAreas.length === 0 ? rest : { ...template, emptyAreas: [...emptyAreas] };
}

/**
 * The cell where it was asked for: in an empty area, or in slots, where whoever they were asked over makes room as for a
 * resize. Asked for nowhere, it goes into the empty area drawn last, where there is one: that was drawn for something to
 * come. Otherwise into a row of its own across every column — two rows for a cell that holds a layout (a card).
 */
export function appendCssGridCell(
  template: CssGridPage,
  cell: CellBase,
  size: CellSize = "default",
  place?: NewCellPlace,
): CssGridPage {
  const tokens = tokensOf(template.areas);
  const cells = [...template.cells, cell];
  const drawn = drawnIn(template);
  const spot = spotOf(template, place);
  // An area that has the cell's own name is the cell's: there cannot be two of one name.
  const into = drawn.includes(cell.id) ? cell.id : spot?.area;
  if (into !== undefined) {
    const areas = areasOf(swapped(tokens, cell.id, into));
    const left = drawn.filter((id) => id !== into);
    return withEmptyAreas({ ...template, areas, cells }, left);
  }
  if (spot?.slots !== undefined) {
    const next = claimed(tokens, cell.id, spot.slots);
    return withEmptyAreas({ ...template, areas: areasOf(next), cells }, emptyAreasOf(next, idsOf(cells), drawn));
  }
  // A page without a picture may have the columns' sizes left of the one it had: as many columns it gets.
  const width = Math.max(1, tokens.length === 0 ? spelledOut(template.columns ?? []).length : columnCount(tokens));
  const row = Array<string>(width).fill(cell.id).join(" ");
  const rows = size === "tall" ? [row, row] : [row];
  return {
    ...template,
    areas: [...template.areas, ...rows],
    ...(template.rows === undefined ? {} : { rows: [...template.rows, ...rows.map(() => DEFAULT_ROW)] }),
    cells,
  };
}

/**
 * The cell gone, its slots emptied, and the rows it had to itself gone with it (their sizes too). A row that was empty
 * before stays: somebody put it there.
 */
export function removeCssGridCell(template: CssGridPage, id: string): CssGridPage {
  if (!template.cells.some((cell) => cell.id === id)) return template;
  const tokens = tokensOf(template.areas);
  const gone = rowsOnlyOf(tokens, id);
  const stays = (_: unknown, r: number) => !gone.includes(r);
  return {
    ...template,
    areas: areasOf(cleared(tokens, id).filter(stays)),
    ...(template.rows === undefined || gone.length === 0 ? {} : { rows: spelledOut(template.rows).filter(stays) }),
    cells: template.cells.filter((cell) => cell.id !== id),
  };
}

/**
 * A cell taken out before, back where `like` has it. The rows that went with it come again with their sizes, and whoever
 * stands in its slots now makes room as for a resize. Where that would leave another cell with no slot, or the picture has
 * another number of columns by now, it is appended like a new one.
 */
export function placeCssGridCell(template: CssGridPage, id: string, like: CssGridPage): CssGridPage {
  const cell = like.cells.find((one) => one.id === id);
  if (cell === undefined || template.cells.some((one) => one.id === id)) return template;
  const before = tokensOf(like.areas);
  const now = tokensOf(template.areas);
  const width = columnCount(before);
  const span = spanOf(before, id);
  const own = rowsOnlyOf(before, id);
  const opened = own.reduce((tokens, r) => openedAt(tokens, Math.min(r, tokens.length)), now);
  const fits = span !== undefined && span.r2 < opened.length && (now.length === 0 || columnCount(now) === width);
  const next = fits ? claimed(grownTo(opened, 0, width), id, span) : undefined;
  const others = idsOf(template.cells);
  if (next === undefined || unplaced(next, others).length > unplaced(now, others).length) {
    return appendCssGridCell(template, cell);
  }
  const sizes = spelledOut(like.rows ?? []);
  const rows =
    template.rows === undefined || own.length === 0
      ? undefined
      : own.reduce(
          (left, r) => [...left.slice(0, r), sizes[r] ?? DEFAULT_ROW, ...left.slice(r)],
          spelledOut(template.rows),
        );
  // Among the others where it stood: a cell with no slot is shown in this order.
  const at = like.cells.slice(0, like.cells.indexOf(cell)).filter((one) => others.includes(one.id)).length;
  const cells = [...template.cells.slice(0, at), cell, ...template.cells.slice(at)];
  return withEmptyAreas(
    {
      ...template,
      areas: areasOf(next),
      ...(rows === undefined ? {} : { rows }),
      cells,
    },
    emptyAreasOf(next, idsOf(cells), template.emptyAreas),
  );
}

/** A key set only when the change carries it: the change says what moves, the template keeps the rest. */
const given = <K extends string, V>(key: K, value: V | undefined): Partial<Record<K, V>> =>
  value === undefined ? {} : ({ [key]: value } as Record<K, V>);

export function applyCssGridChange(template: CssGridPage, change: CssGridChange): CssGridPage {
  switch (change.kind) {
    case "areas": {
      const next = {
        ...template,
        areas: change.areas,
        ...given("columns", change.columns),
        ...given("rows", change.rows),
      };
      return withEmptyAreas(next, change.emptyAreas ?? template.emptyAreas ?? []);
    }
    case "tracks": {
      const next = {
        ...template,
        ...given("columns", change.columns),
        ...given("rows", change.rows),
        ...given("gap", change.gap),
      };
      return withEmptyAreas(next, template.emptyAreas ?? []);
    }
  }
}

/** What `validate` reports: every rule of the picture and the tracks, as a warning above the page and an error at boot. */
export const cssGridProblems = (template: CssGridPage): string[] =>
  pictureProblems(template.areas, idsOf(template.cells), template);
