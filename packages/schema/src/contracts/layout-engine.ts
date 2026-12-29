/**
 * Layout engine contract — framework-agnostic (doc/ADR/0003-layout-engines.md).
 *
 * A page template declares `engine: "<name>"`; the registered plugin of
 * that name owns the template's SHAPE and every layout operation on it.
 * The core never looks inside a template: it asks the engine for the cells
 * (identity + widget binding) and hands the validated template to the
 * engine's renderer. Adding gridstack, FlexLayout or anything else is a
 * new package that registers a plugin — no core change.
 *
 * `C` is the engine's own CHANGE payload (what its renderer reports after a
 * drag/resize/drop): placements by id for a grid, a whole model document
 * for a docking layout. `applyChange` must be pure — hosts replay changes.
 */
import type { CellBase, PageViewModel } from "../models/page-template";
import type { Validator } from "./widget";

/**
 * How much room an appended cell gets: the engine's usual, or "tall" —
 * twice that — for a cell that holds a layout of its own (a card), or whose
 * widget asks for it (`WidgetDefinition.cellSize`). A hint: an engine whose
 * cells size to their content may ignore it.
 */
export type CellSize = "default" | "tall";

/**
 * A place of a page where a new cell can go, in the engine's own words: its renderer reports it, a builder keeps it and
 * hands it back to `appendCell`. Whoever carries it never looks inside, and the engine reads it like anything that comes
 * from outside: one it does not know, or that is taken by now, is no place.
 */
export type NewCellPlace = Readonly<Record<string, unknown>>;

export interface LayoutEngine<T extends PageViewModel = PageViewModel, C = unknown, TRenderer = unknown> {
  /** Kebab-case name referenced by page templates as `engine`. */
  name: string;
  /** Validator for the whole page template (engine-owned shape). */
  template: Validator<T>;
  /** A template with no cells — what a builder starts from after picking this engine. */
  empty(): T;
  /** Every cell of the template, in a stable order. */
  cells(template: T): CellBase[];
  /**
   * A new cell with the room `size` asks for: at the `place` a person pointed at, else somewhere sensible (builders
   * append).
   */
  appendCell(template: T, cell: CellBase, size?: CellSize, place?: NewCellPlace): T;
  /**
   * What a person calls the spot `appendCell` would put a new cell at — "Empty area 2" —, for a builder to say before it
   * is there. Absent, or undefined: after everything else.
   */
  spotFor?(template: T, place?: NewCellPlace): string | undefined;
  removeCell(template: T, cellId: string): T;
  /**
   * The cell that `like` — another layout of this engine — has, put into
   * the template as `like` has it: its place, its size, what it says of
   * itself; what stands there now makes room. For a cell a person took out
   * and wants back where it was. Pure. Absent: it is appended.
   */
  placeCell?(template: T, cellId: string, like: T): T;
  /**
   * Validator for the CHANGE payload. The core parses every reported change
   * with it before `applyChange` sees it, so a payload nobody checked can
   * never be spread into a template — a renderer's bug, or a host's, stops
   * here and is reported, never written.
   */
  change: Validator<C>;
  /** Apply a renderer-reported change, already validated by `change`. Pure. */
  applyChange(template: T, change: C): T;
  /** Engine-specific validation problems (e.g. a cell outside the grid). */
  validate?(template: T): string[];
  /**
   * Framework-specific renderer, opaque to the core. Typed by the
   * framework adapter (ReactLayoutEngine in @wirework/react).
   */
  renderer: TRenderer;
}

/** Erasure point for the registry. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type AnyLayoutEngine = LayoutEngine<any, any, any>;
