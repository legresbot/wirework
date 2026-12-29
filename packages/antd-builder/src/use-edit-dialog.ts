/**
 * ALL the logic of SETTING UP a placed widget in the dialog, on top of the editor's (`useWidgetEditor`): beside the
 * widget it is about, what is asked first, the steps, the picture, and the question before what was typed is lost.
 */
import { useCallback } from "react";
import type { Store } from "@wirework/schema";
import { livePreview, useWidgetSteps, type EditableCell, type useWidgetEditor } from "@wirework/builder";
import type { Beside } from "@wirework/react";
import { useWidgetDialog } from "./use-widget-dialog";

const LOST = {
  title: "Close without applying the changes?",
  content: "What you changed in this widget is lost.",
  close: "Close",
  stay: "Go on",
};

/** Where the widget stands on the page — its frame, where the page draws one around it; nowhere while it is hidden. */
function widgetOnPage(cellId: string): Beside | undefined {
  const name = CSS.escape(cellId);
  const cell = document.querySelector(`.ww-cell[data-cell="${name}"]`);
  const place = cell?.parentElement?.closest(`[data-cell="${name}"]`) ?? cell;
  return place == null || place.getClientRects().length === 0 ? undefined : place.getBoundingClientRect();
}

export interface EditDialogInput {
  cell: EditableCell;
  store: Store;
  editor: ReturnType<typeof useWidgetEditor>;
  onClose: () => void;
}

export function useEditDialog({ cell, store, editor, onClose }: EditDialogInput) {
  const { form, touched, canSave, save } = editor;
  const steps = useWidgetSteps(form);
  const about = useCallback(() => widgetOnPage(cell.key), [cell.key]);
  const dialog = useWidgetDialog({
    about,
    asked: cell.key,
    view: steps.more ? "more" : "first",
    content: cell.key,
    touched,
    question: LOST,
    onClose,
    onEnter: canSave && steps.step === "first" ? save : undefined,
  });
  return { dialog, steps, preview: livePreview(form, (path) => store.get(path), cell.viewModel) };
}
