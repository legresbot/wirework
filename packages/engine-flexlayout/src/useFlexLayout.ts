/**
 * ALL FlexLayoutView logic lives here (guidelines: render-only components).
 * Builds the library Model from the template's JSON, renders cells through
 * `factory`, places the edit-mode chrome in each tab's header through
 * `onRenderTab`, and reports the WHOLE model document as the change payload
 * after every change made while editing: the document as it was written, with
 * what the user changed in it (tree.ts, `asWritten`).
 *
 * The Model instance is rebuilt only for a document it does not show yet:
 * the library's own change (a tab selection on mousedown) comes back as the
 * document it was reported as, and rebuilding would replace the tab strip's
 * DOM before mouseup — the browser would then drop the click on a chrome
 * button, the more so as a new model makes up new ids for its tabsets. Edit
 * mode (drag on or off) is an attribute update on the SAME model, so
 * toggling it keeps the tabs' DOM — and is never reported as a change.
 */
import { createElement, useCallback, useEffect, useState, type ReactNode } from "react";
import { Actions, Model, type Action, type IJsonModel, type ITabRenderValues, type TabNode } from "flexlayout-react";
import type { LayoutRendererProps } from "@wirework/react";
import type { FlexLayoutModelJson, FlexLayoutPage } from "./schema";
import { asWritten } from "./tree";

type Props = LayoutRendererProps<FlexLayoutPage, FlexLayoutModelJson>;

/** What the layout's global attributes say about editing. */
const editing = (editable: boolean) => ({ tabEnableDrag: editable, tabSetEnableDrag: editable });

/** The library's own writing of the model. Boundary cast: the schema leaves the library's document to the library. */
const writtenBy = (model: Model) => model.toJson() as unknown as FlexLayoutModelJson;

/** The model that shows a document, and what the library made of it before anything was changed. */
function shown(document: string, editable: boolean) {
  const json = JSON.parse(document) as IJsonModel;
  const model = Model.fromJson({
    ...json,
    global: {
      ...(json.global ?? {}),
      tabEnableClose: false,
      tabEnableRename: false,
      tabSetEnableMaximize: false,
      ...editing(editable),
    },
  });
  return { document, model, drawn: writtenBy(model) };
}

export function useFlexLayout({ template, cellById, editable, onChange, renderCell, renderChrome, titleOf }: Props) {
  const document = JSON.stringify(template.model);
  // `editable` is read once, when the model is made; the effect below keeps it current on the same model.
  const [current, setCurrent] = useState(() => shown(document, editable));
  if (current.document !== document) setCurrent(shown(document, editable));
  const { model, drawn } = current;

  useEffect(() => {
    model.doAction(Actions.updateModelAttributes(editing(editable)));
  }, [model, editable]);

  const factory = useCallback(
    (node: TabNode): ReactNode => {
      const cell = cellById(node.getId());
      return cell ? renderCell(cell) : null;
    },
    [cellById, renderCell],
  );

  const onRenderTab = useCallback(
    (node: TabNode, values: ITabRenderValues): void => {
      const cell = cellById(node.getId());
      // A tab is named by its cell's id when it is made; a name the page's author gave it stays.
      if (node.getName() === node.getId()) values.content = titleOf?.(node.getId()) ?? node.getName();
      if (cell && renderChrome) {
        values.buttons.push(
          createElement("span", { key: "ww-chrome", className: "ww-flexlayout-chrome" }, renderChrome(cell)),
        );
      }
    },
    [cellById, renderChrome, titleOf],
  );

  const onModelChange = useCallback(
    (changed: Model, action: Action): void => {
      if (!editable || onChange === undefined) return;
      // A splitter still being pulled: it is one change, reported when it is let go.
      if (action.isAdjusting()) return;
      const now = writtenBy(changed);
      const after = (library: FlexLayoutModelJson) =>
        asWritten(JSON.parse(document) as FlexLayoutModelJson, drawn, library);
      const next = after(now);
      const nextDocument = JSON.stringify(next);
      // … nor is it one when all that differs is what the library made of the document before anybody did a thing.
      if (nextDocument === document || nextDocument === JSON.stringify(after(drawn))) return;
      setCurrent({ document: nextDocument, model: changed, drawn: now });
      onChange(next);
    },
    [editable, onChange, document, drawn],
  );

  return { model, factory, onRenderTab, onModelChange };
}
