/**
 * css-grid renderer (doc/ADR/0013-css-grid.md) — one CSS grid whose template
 * areas are the page's cell ids; every cell an item placed by `gridArea`.
 * That is all a reader has, and all their browser downloads: the tools of
 * edit mode are a chunk of their own (edit/GridEditor.tsx). They are laid
 * OVER this grid — into a place before the items and one below the grid —
 * and never around it: the widgets stay the elements they are, with their
 * content and how far they are scrolled, when an edit begins, when the tools
 * arrive late or not at all, and when it ends. Render-only: logic in
 * useCssGridView.
 */
import { lazyComponent, type ComponentLoader, type LayoutRendererProps } from "@wirework/react";
import { columnCount, spanOf, spanText } from "./areas";
import type { GridEditorProps } from "./edit/GridEditor";
import type { CssGridChange, CssGridPage } from "./schema";
import { useCssGridView } from "./useCssGridView";

/** The renderer, whose tools come from `load`; the stories have one whose tools do not come. */
export function gridViewWith(load: ComponentLoader<GridEditorProps>) {
  const GridEditor = lazyComponent<GridEditorProps>(load, {
    name: "layout tools",
    waiting: "The tools for the layout are on their way…",
    failed: "The tools for the layout could not be loaded. The page is unchanged.",
    // As high as the bar that comes in its place: the page moves by the heads alone.
    minHeight: "2rem",
  });
  return function CssGridView(props: LayoutRendererProps<CssGridPage, CssGridChange>) {
    const { template, cellById, editable, renderCell } = props;
    const view = useCssGridView(template, editable, GridEditor);
    const { tokens, sizes, bench, over, setOver, below, setBelow, edited } = view;
    return (
      <div className="ww-css-grid-root" data-look={edited?.look} data-narrow={edited?.narrow ? "true" : undefined}>
        {editable ? (
          <div ref={bench} className="ww-css-grid-bench" tabIndex={-1} onClickCapture={view.keepFocus}>
            {over === null || below === null ? null : (
              <GridEditor
                {...props}
                over={over}
                below={below}
                itemStyle={view.itemStyle}
                isShaped={edited !== undefined}
                onShape={view.setShape}
              />
            )}
          </div>
        ) : null}
        <div
          className="ww-css-grid"
          data-testid="css-grid"
          data-rows={tokens.length}
          data-columns={columnCount(tokens)}
          data-column-sizes={sizes.columns}
          data-row-sizes={sizes.rows}
          style={view.style}
        >
          {editable ? <div ref={setOver} className="ww-css-grid-over" /> : null}
          {template.cells.map(({ id }) => {
            const cell = cellById(id);
            const span = spanOf(tokens, id);
            return (
              <div
                key={id}
                className="ww-css-grid-item"
                data-testid="css-grid-item"
                data-cell={id}
                data-area={span === undefined ? undefined : spanText(span)}
                // While the page is edited a widget with no slot is a name in the tray; it is still there when it comes back.
                hidden={edited !== undefined && span === undefined}
                style={view.itemStyle(id)}
              >
                {cell ? renderCell(cell) : null}
              </div>
            );
          })}
        </div>
        {editable ? <div ref={setBelow} className="ww-css-grid-below" /> : null}
      </div>
    );
  };
}

export const CssGridView = gridViewWith(() => import("./edit/GridEditor"));
