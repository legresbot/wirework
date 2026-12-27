/**
 * ALL widget-editor logic lives here (guidelines: render-only components):
 * the shared widget form, prefilled from the cell's RESOLVED view model.
 * Mount it with `key={cell.key}` so a different cell starts a fresh form.
 */
import { useCallback, useEffect, useMemo, useState } from "react";
import type { Store, WidgetBindings } from "@wirework/schema";
import type { ActionRegistry, AppearanceRegistry, PredicateRegistry, ResolvedCell } from "@wirework/engine";
import { valuesFromViewModel, type WidgetSettings } from "./form-drafts";
import { sameContent } from "./same-content";
import { useWidgetForm } from "./use-widget-form";

export type EditableCell = ResolvedCell & {
  definition: NonNullable<ResolvedCell["definition"]>;
  /**
   * What the edit it is opened in does with what the widget READS and DOES (`usePageEditing().editingCell`): it is
   * shown only (`"locked"`: the edit writes none), or changed for everyone though the edit is a role's
   * (`"everyones"`). Absent: it is changed with the rest.
   */
  wiring?: "locked" | "everyones";
  /** Told what is typed in the editor and not saved in it: the session takes it along, whatever closes the editor. */
  typed?: (typed: TypedWidget | undefined) => void;
  /** A new object each time something waits for the form to be finished: the editor shows itself. */
  asked?: object;
};

/** What an open form holds: as it would be saved — or that it is not finished, and cannot be. */
export type TypedWidget = { bindings: WidgetBindings; settings: WidgetSettings; rewired: boolean } | "unfinished";

export interface WidgetEditorInput {
  cell: EditableCell;
  store: Store;
  actions: ActionRegistry;
  /** The checks a condition may pick; the standard ones alone when absent. */
  predicates?: PredicateRegistry | undefined;
  /** The animations a conditional widget may pick; the standard ones alone when absent. */
  appearances?: AppearanceRegistry | undefined;
  /**
   * The widget saved: its wiring, its settings — and whether the WIRING was changed in the form at all, which is
   * everyone's also where the settings are one role's (`usePageEditing().saveWidget`).
   */
  onSave: (cell: EditableCell, bindings: WidgetBindings, settings: WidgetSettings, rewired: boolean) => void;
}

export function useWidgetEditor({ cell, store, actions, predicates, appearances, onSave }: WidgetEditorInput) {
  const initial = useMemo(() => valuesFromViewModel(cell.definition, cell.viewModel, predicates), [cell, predicates]);
  const form = useWidgetForm({ definition: cell.definition, store, actions, predicates, appearances, initial });
  const { collect, valid } = form;
  // The form before anybody touched it: a template may say the same in other words.
  const [opened] = useState(() => ({ ...collect(), valid }));
  const content = useMemo(() => {
    const now = collect();
    return { ...now, rewired: !sameContent(now.bindings, opened.bindings) };
  }, [collect, opened]);

  const save = useCallback(() => {
    if (valid) onSave(cell, content.bindings, content.settings, content.rewired);
  }, [cell, valid, content, onSave]);

  const { typed } = cell;
  const touched = content.rewired || !sameContent(content.settings, opened.settings) || valid !== opened.valid;
  useEffect(() => typed?.(!touched ? undefined : valid ? content : "unfinished"), [typed, touched, valid, content]);

  return { form, canSave: valid, save };
}
