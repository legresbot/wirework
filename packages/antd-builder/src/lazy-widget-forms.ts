/**
 * The forms a widget is set up in, as a host renders them: their code is a chunk of its own
 * (doc/ADR/0018-lazy-widgets.md), for most people who see a page never change it. It is asked for when an edit BEGINS
 * (`useFormsAhead`, the customize bar's), not when a form opens: by the time a widget's Edit is found it is there. A
 * host without the bar gets it with the first form it renders; until then, and when it does not arrive, the place of
 * the form says so.
 */
import { useEffect } from "react";
import { lazyComponent, loadingOf } from "@wirework/react";
import type { WidgetBuilderProps } from "./widget-builder";
import type { WidgetEditorProps } from "./widget-editor";

const forms = () => import("./widget-forms");
const options = { name: "widget form" };

/** Add a widget: widget-builder.tsx. */
export const WidgetBuilder = lazyComponent<WidgetBuilderProps>(
  async () => ({ default: (await forms()).WidgetBuilder }),
  options,
);

/** Set up a widget of the page: widget-editor.tsx. */
export const WidgetEditor = lazyComponent<WidgetEditorProps>(
  async () => ({ default: (await forms()).WidgetEditor }),
  options,
);

/** The page is being changed: the forms will be wanted. */
export function useFormsAhead(editing: boolean): void {
  useEffect(() => {
    if (editing) [WidgetBuilder, WidgetEditor].forEach((form) => loadingOf(form)?.preload());
  }, [editing]);
}
