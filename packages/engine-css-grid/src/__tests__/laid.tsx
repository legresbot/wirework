/**
 * A css-grid page with nothing around it, for the component tests and the stories: a change is applied to it as the
 * builder does, and each widget is a field, so that one sees whether it is still the same one.
 */
import { useState } from "react";
import type { ResolvedCell } from "@wirework/engine";
import type { LayoutRendererProps, NewWidgetAsked } from "@wirework/react";
import { CssGridView } from "../CssGridView";
import { applyCssGridChange } from "../operations";
import type { CssGridChange, CssGridPage } from "../schema";

export interface LaidProps extends Partial<Omit<CssGridPage, "engine" | "cells">> {
  /** The widgets: those of `areas` where none are said. */
  cells?: readonly string[] | undefined;
  editable?: boolean | undefined;
  /** What the widgets are called; by their id where it says nothing. */
  names?: Readonly<Record<string, string>> | undefined;
  /** The widgets whose condition does not hold now. */
  notShown?: readonly string[] | undefined;
  /** How high a widget's content is, in pixels. */
  heights?: Readonly<Record<string, number>> | undefined;
  view?: ((props: LayoutRendererProps<CssGridPage, CssGridChange>) => React.ReactNode) | undefined;
  onChange?: ((change: CssGridChange) => void) | undefined;
  /** A new widget is asked for: offered only where this is said. */
  onNewWidget?: ((asked: NewWidgetAsked) => void) | undefined;
  /** Somebody else has saved the page: another one in its place. */
  saved?: CssGridPage | undefined;
}

export const pageOf = ({ areas = [], cells, columns, rows, gap, emptyAreas }: LaidProps): CssGridPage => ({
  engine: "css-grid",
  areas,
  ...(columns === undefined ? {} : { columns }),
  ...(rows === undefined ? {} : { rows }),
  ...(gap === undefined ? {} : { gap }),
  ...(emptyAreas === undefined ? {} : { emptyAreas }),
  cells: (cells ?? [...new Set(areas.join(" ").split(/\s+/))].filter((id) => /^[a-z]+$/.test(id))).map((id) => ({
    id,
    widget: "field",
    model: `widgets.${id}`,
    template: "default",
  })),
});

const resolved = (id: string): ResolvedCell => ({
  key: id,
  widget: "field",
  model: `widgets.${id}`,
  problem: { kind: "unknown-widget", widget: "field" },
});

const nothing = () => undefined;

export function Laid(props: LaidProps) {
  const { editable = true, names = {}, notShown = [], heights = {}, view: View = CssGridView, onChange, saved } = props;
  const { onNewWidget } = props;
  const [template, setTemplate] = useState(() => pageOf(props));
  const [seen, setSeen] = useState(saved);
  if (saved !== seen) {
    setSeen(saved);
    if (saved !== undefined) setTemplate(saved);
  }
  const titleOf = (id: string) => names[id];
  return (
    <div className="ww-page" data-layout-mode={editable ? "edit" : "view"}>
      <View
        template={template}
        cells={template.cells.map(({ id }) => resolved(id))}
        cellById={resolved}
        editable={editable}
        titleOf={titleOf}
        onNewWidget={onNewWidget}
        onChange={(change) => {
          onChange?.(change);
          setTemplate((now) => applyCssGridChange(now, change));
        }}
        renderCell={({ key }) => (
          <div
            className="ww-cell"
            data-testid="cell"
            data-cell={key}
            data-when={notShown.includes(key) ? "false" : undefined}
          >
            <textarea
              aria-label={`Content of ${key}`}
              placeholder={`${titleOf(key) ?? key}…`}
              style={{
                display: "block",
                boxSizing: "border-box",
                width: "100%",
                height: heights[key] ?? 24,
                minHeight: 0,
                padding: 0,
                border: 0,
              }}
            />
          </div>
        )}
        renderChrome={
          editable
            ? ({ key }) => (
                <span className="ww-cell-actions">
                  <button type="button" className="ww-cell-action" onClick={nothing}>{`Edit: ${key}`}</button>
                  <button type="button" className="ww-cell-action" onClick={nothing}>{`Hide: ${key}`}</button>
                </span>
              )
            : undefined
        }
      />
    </div>
  );
}
