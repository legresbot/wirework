/**
 * @wirework/engine-css-grid — the css-grid layout engine plugin: a page as
 * a CSS grid of slots, `areas` CSS's own template areas whose tokens are
 * the cells' ids, drawn on the page itself (doc/ADR/0013-css-grid.md). Register it with the host's layout-engine
 * registry; page templates use `engine: "css-grid"`. Import "./styles.css"
 * once in the host.
 */
export { cssGridEngine } from "./engine";
export {
  appendCssGridCell,
  applyCssGridChange,
  cssGridProblems,
  emptyCssGrid,
  placeCssGridCell,
  removeCssGridCell,
} from "./operations";
export {
  areasOf,
  claimed,
  cleared,
  columnCount,
  grownTo,
  isDrawable,
  isRectangle,
  isTrackSize,
  pictureProblems,
  placed,
  spanOf,
  spanText,
  swapped,
  tokensOf,
  unplaced,
} from "./areas";
export {
  RESIZE_EDGES,
  dropped,
  resizedSpan,
  withSlot,
  withoutColumn,
  withoutRow,
  type ResizeEdge,
} from "./edit/redraw";
export { trackParts } from "./edit/tracks";
export * from "./schema";
