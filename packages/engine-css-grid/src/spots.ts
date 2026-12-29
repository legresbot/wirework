/**
 * WHERE A NEW CELL GOES: the area or the slots somebody pointed at, as edit mode reports them and `appendCell` takes them
 * back — read like anything that comes from outside —, and what a person calls the spot. In between the page may have
 * changed: slots are followed when rows or columns come or go before them; an area that is gone or filled by now, slots
 * that somebody else stands in, are no place any more.
 */
import { z } from "zod";
import type { NewCellPlace } from "@wirework/schema";
import { columnCount, emptyAreasOf, namedIds, tokensOf, type Tokens } from "./areas";
import { EMPTY_AREA, type CssGridPage, type Span } from "./schema";

const slotNumber = z.number().int().min(0);
const placeSchema = z.union([
  z.object({ area: z.string().regex(EMPTY_AREA) }).strict(),
  z
    .object({
      slots: z.object({ r1: slotNumber, c1: slotNumber, r2: slotNumber, c2: slotNumber }).strict(),
      /** The picture they were asked for in: who stood in them then makes room, and nobody else does. */
      areas: z.array(z.string()),
    })
    .strict(),
]);

export const areaPlace = (area: string): NewCellPlace => ({ area });
export const slotsPlace = (tokens: Tokens, slots: Span): NewCellPlace => ({
  slots,
  areas: tokens.map((row) => row.join(" ")),
});

/** Everybody who has a slot in the rectangle. */
const heldIn = (tokens: Tokens, { r1, c1, r2, c2 }: Span): string[] =>
  namedIds(tokens.slice(r1, r2 + 1).map((row) => row.slice(c1, c2 + 1)));

/**
 * How far the lines `first` to `last` have moved since, when rows or columns were put in or taken out: not at all where
 * everything up to them is as it was, as many as came or went where everything from them on is. Neither: nobody can say
 * which lines they are now. With as many as before they are the same ones, whoever stands in them: a widget that was
 * moved to another row takes no row along. A line is told by who stands in it, so one more column changes no row.
 */
function movedBy(before: readonly string[], now: readonly string[], first: number, last: number): number | undefined {
  const by = now.length - before.length;
  const isSame = (from: number, to: number, shift: number) =>
    before.slice(from, to).every((line, index) => line === now[from + index + shift]);
  if (by === 0 || isSame(0, last + 1, 0)) return 0;
  return isSame(first, before.length, by) ? by : undefined;
}
const rowLines = (tokens: Tokens): string[] => tokens.map((row) => namedIds([row]).join(" "));
const columnLines = (tokens: Tokens): string[] =>
  Array.from({ length: columnCount(tokens) }, (_, c) => namedIds(tokens.map((row) => row.slice(c, c + 1))).join(" "));

/** Slots asked for in one picture, in the picture of now; undefined: they are no place any more. */
function slotsNow(before: Tokens, { r1, c1, r2, c2 }: Span, now: Tokens): Span | undefined {
  const down = movedBy(rowLines(before), rowLines(now), r1, r2);
  const along = movedBy(columnLines(before), columnLines(now), c1, c2);
  if (r1 > r2 || c1 > c2 || down === undefined || along === undefined) return undefined;
  const slots = { r1: r1 + down, c1: c1 + along, r2: r2 + down, c2: c2 + along };
  const isThere = slots.r1 >= 0 && slots.c1 >= 0 && slots.r2 < now.length && slots.c2 < columnCount(now);
  const over = heldIn(before, { r1, c1, r2, c2 });
  return isThere && heldIn(now, slots).every((id) => over.includes(id)) ? slots : undefined;
}

/** The empty areas of a page, the last one drawn last. */
export const drawnIn = (template: CssGridPage): string[] =>
  emptyAreasOf(
    tokensOf(template.areas),
    template.cells.map((cell) => cell.id),
    template.emptyAreas,
  );

export type Spot = { area: string; slots?: undefined } | { slots: Span; area?: undefined };

/** Where a new cell goes: where it was asked for, else into the area drawn last; undefined: into a row of its own. */
export function spotOf(template: CssGridPage, place: NewCellPlace | undefined): Spot | undefined {
  const drawn = drawnIn(template);
  const asked = placeSchema.safeParse(place).data;
  if (asked !== undefined && "area" in asked && drawn.includes(asked.area)) return { area: asked.area };
  if (asked !== undefined && "slots" in asked) {
    const slots = slotsNow(tokensOf(asked.areas), asked.slots, tokensOf(template.areas));
    if (slots !== undefined) return { slots };
  }
  const last = drawn.at(-1);
  return last === undefined ? undefined : { area: last };
}

/* ---- what a person calls them ---- */

const numberOf = (id: string): string => id.slice(id.indexOf("-") + 1);
/** "empty-2" is "Empty area 2" */
export const emptyArea = (id: string): string => `Empty area ${numberOf(id)}`;
/** The same where there is no room for it: "Empty 2" */
export const emptyBrief = (id: string): string => `Empty ${numberOf(id)}`;

const range = (one: string, first: number, last: number): string =>
  first === last ? `${one} ${first + 1}` : `${one}s ${first + 1} to ${last + 1}`;
/** "row 3, columns 1 to 2" */
export const placeWords = ({ r1, c1, r2, c2 }: Span): string => `${range("row", r1, r2)}, ${range("column", c1, c2)}`;

/** The engine's `spotFor`. */
export function spotWords(template: CssGridPage, place?: NewCellPlace): string {
  const spot = spotOf(template, place);
  if (spot === undefined) return "a new row at the end";
  return spot.area === undefined ? placeWords(spot.slots) : emptyArea(spot.area);
}
