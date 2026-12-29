/**
 * ALL the logic of ADDING a widget in the dialog (doc/ADR/0026-customization-ux.md "Adding a widget"), on top of the
 * builder's (`useWidgetBuilder`): which of its two sides is shown — the choice, or the chosen widget's form —, the
 * way back that keeps what was typed until another widget is taken, and the dialog going with an add.
 */
import { useCallback, useMemo, useState } from "react";
import type { NewCellPlace, Store } from "@wirework/schema";
import { bestFirst, catalogOf, livePreview, useWidgetSteps, type useWidgetBuilder } from "@wirework/builder";
import type { Beside } from "@wirework/react";
import { useWidgetDialog } from "./use-widget-dialog";

/** What a new widget was asked for with: a new object each time. */
export interface WidgetAsked {
  /** What the dialog stands beside, in the window. */
  beside?: Beside | undefined;
  /** What was pressed: it gets the keyboard back when no widget is added. */
  opener?: HTMLElement | undefined;
  /** The place asked for, as the layout engine takes it; none: the page puts the widget where there is room. */
  place?: NewCellPlace | undefined;
}

const LOST = {
  title: "Close without adding the widget?",
  content: "What you filled in is lost.",
  close: "Close",
  stay: "Go on",
};

export interface AddDialogInput {
  builder: ReturnType<typeof useWidgetBuilder>;
  store: Store;
  asked: WidgetAsked;
  /** Adds the widget and says so; false: it did not go in. */
  onAdd: () => boolean;
  onClose: () => void;
}

export function useAddDialog({ builder, store, asked, onAdd, onClose }: AddDialogInput) {
  const { widgetType, selectWidget, form, search, touched, startOver } = builder;
  const [isChoosing, setChoosing] = useState(widgetType === "");
  const steps = useWidgetSteps(form);
  const { query, setQuery, items } = search;
  const isSearched = query.trim() !== "";
  const catalog = useMemo(() => catalogOf(items), [items]);
  const found = useMemo(() => (isSearched ? bestFirst(items, query) : undefined), [isSearched, items, query]);

  const pick = useCallback(
    (type: string) => {
      // The widget one came back from: its form is as it was left.
      if (type !== widgetType) selectWidget(type);
      setQuery("");
      setChoosing(false);
    },
    [widgetType, selectWidget, setQuery],
  );
  const close = useCallback(() => {
    startOver();
    onClose();
  }, [startOver, onClose]);
  const add = useCallback(() => {
    if (onAdd()) onClose();
  }, [onAdd, onClose]);

  const about = useCallback(() => asked.beside, [asked]);
  const dialog = useWidgetDialog({
    about,
    asked,
    opener: asked.opener,
    under: asked.place === undefined,
    view: isChoosing ? "choose" : steps.more ? "more" : "first",
    content: isChoosing ? "" : widgetType,
    touched,
    question: LOST,
    onClose: close,
    // Only where the first things are asked: among all the options Enter is no answer to "is it done?".
    onEnter: isChoosing || steps.step !== "first" || builder.addDisabled ? undefined : add,
  });

  return {
    dialog,
    isChoosing,
    chooser: { query, onQuery: setQuery, found, ...catalog, onPick: pick },
    back: useCallback(() => setChoosing(true), []),
    steps,
    preview: livePreview(form, (path) => store.get(path)),
    add,
  };
}
