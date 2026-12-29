/**
 * The css-grid layout engine plugin (doc/ADR/0013-css-grid.md): template
 * shape + every layout operation the core delegates. A cell appended goes where
 * it was asked for, fills the empty area drawn last, or gets a row of its own; removing one empties
 * its slots, and one that comes back takes them again; edit mode reports the
 * whole picture after a gesture, or a size (operations.ts).
 */
import { defineLayoutEngine } from "@wirework/react";
import { CssGridView } from "./CssGridView";
import {
  appendCssGridCell,
  applyCssGridChange,
  cssGridProblems,
  emptyCssGrid,
  placeCssGridCell,
  removeCssGridCell,
} from "./operations";
import { spotWords } from "./spots";
import { cssGridChangeSchema, cssGridPageSchema, type CssGridChange, type CssGridPage } from "./schema";

export const cssGridEngine = defineLayoutEngine<CssGridPage, CssGridChange>({
  name: "css-grid",
  template: cssGridPageSchema,
  change: cssGridChangeSchema,
  empty: emptyCssGrid,
  cells: (template) => template.cells,
  appendCell: appendCssGridCell,
  spotFor: spotWords,
  removeCell: removeCssGridCell,
  placeCell: placeCssGridCell,
  applyChange: applyCssGridChange,
  validate: cssGridProblems,
  renderer: CssGridView,
});
