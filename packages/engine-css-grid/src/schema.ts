/**
 * css-grid page template (doc/ADR/0013-css-grid.md): the page is a CSS grid
 * of SLOTS. `areas` is CSS's own `grid-template-areas`, one string per row,
 * its tokens the ids of the page's cells and "." for an empty slot — the
 * cell's id IS its area, there is no mapping. `columns` and `rows` size the
 * tracks (one size each: "1fr", "12rem", "auto", "minmax(8rem, 1fr)"),
 * `gap` the room between slots. A cell carries only `CellBase`: where it
 * sits is where its id appears in the picture; a cell named nowhere is
 * auto-placed after the grid, and `validate` says so.
 *
 * `emptyAreas` are areas somebody drew before there was a widget for them:
 * tokens of `areas` that are no cell on purpose, in the order they were
 * drawn. A reader sees an empty space there; a widget dropped into one, or
 * appended, takes the area's slots, and the area is gone.
 *
 * The CHANGE payload is what edit mode reports: the whole picture after a
 * gesture (with the sizes and the empty areas where they changed with it),
 * or a size alone.
 */
import { z } from "zod";
import { cellBaseSchema } from "@wirework/schema";

/** What an empty area is called in `areas`: "empty-1", "empty-2". */
export const EMPTY_AREA = /^empty-[1-9]\d{0,3}$/;

/** The names of the empty areas, and nothing else: whatever a page says there, no text of it ever reaches the page. */
const emptyAreasSchema = z.array(z.string().regex(EMPTY_AREA, 'an empty area is called "empty-" and a number'));

export const cssGridPageSchema = z.object({
  engine: z.literal("css-grid"),
  /** grid-template-areas, one string per row; tokens are cell ids, "." for an empty slot, or one of `emptyAreas`. */
  areas: z.array(z.string()),
  /** The areas drawn and not filled yet, the last one drawn last; absent when there is none. */
  emptyAreas: emptyAreasSchema.optional(),
  /** grid-template-columns as one track size per column; "1fr" each when absent. */
  columns: z.array(z.string()).optional(),
  /** grid-template-rows as one track size per row; "auto" each when absent. */
  rows: z.array(z.string()).optional(),
  /** The gap between slots, a CSS length; the stylesheet's when absent. */
  gap: z.string().optional(),
  cells: z.array(cellBaseSchema),
});
export type CssGridPage = z.infer<typeof cssGridPageSchema>;

export const cssGridChangeSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("areas"),
    areas: z.array(z.string()),
    /** The tracks when the picture's size changed with it (a column added takes "1fr"). */
    columns: z.array(z.string()).optional(),
    rows: z.array(z.string()).optional(),
    /** The empty areas when they changed with it; an empty list takes the key away. */
    emptyAreas: emptyAreasSchema.optional(),
  }),
  z.object({
    kind: z.literal("tracks"),
    columns: z.array(z.string()).optional(),
    rows: z.array(z.string()).optional(),
    gap: z.string().optional(),
  }),
]);
export type CssGridChange = z.infer<typeof cssGridChangeSchema>;

/** A rectangle of slots, rows and columns counted from 0, both ends inclusive. */
export interface Span {
  r1: number;
  c1: number;
  r2: number;
  c2: number;
}

/** The token of an empty slot, as CSS writes it. */
export const EMPTY = ".";

/** The track sizes a menu offers: a number with one of the units, or a keyword. */
export const TRACK_UNITS = ["fr", "px", "rem", "%"] as const;
export const TRACK_KEYWORDS = ["auto", "min-content", "max-content"] as const;
