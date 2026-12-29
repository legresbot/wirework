/**
 * SET UP A WIDGET of the page — ONLY presentation (logic in use-widget-editor and use-edit-dialog): the same dialog as
 * for a new one (doc/ADR/0026-customization-ux.md "Adding a widget"), beside the widget it is about and prefilled from
 * it. "Apply" reports the collected bindings + settings and the host records them in the page session. Editing for a
 * ROLE (doc/ADR/0012-roles.md) the hook offers the widget's TEMPLATES to pick from: how a role's table gets its own
 * wiring without touching wiring.
 */
import { useId } from "react";
import { Button, Form, Select } from "antd";
import type { Store, WidgetBindings } from "@wirework/schema";
import type { ActionRegistry, AppearanceRegistry, PredicateRegistry } from "@wirework/engine";
import { useWidgetEditor, type EditableCell, type TemplateChoice, type WidgetSettings } from "@wirework/builder";
import { useEditDialog } from "./use-edit-dialog";
import { useAskedFocus } from "./use-pick-focus";
import { MoreButton, WidgetDialog } from "./widget-dialog";
import { WidgetSetUp } from "./widget-set-up";
import { stillNeeded, widgetTitle } from "./widget-words";

export interface WidgetEditorProps {
  /**
   * The cell `usePageEditing` opened (`editingCell`). It says itself what the edit does with inputs, reactions and
   * conditions (`wiring`): the form shows them locked, or says that they change for everyone.
   */
  cell: EditableCell;
  store: Store;
  actions: ActionRegistry;
  /** The checks a condition may pick; the standard ones alone when absent. */
  predicates?: PredicateRegistry | undefined;
  /** The animations a conditional widget may pick; the standard ones alone when absent. */
  appearances?: AppearanceRegistry | undefined;
  /** Settings only, inputs, reactions and conditions read-only — also where the cell does not say so. */
  bindingsLocked?: boolean | undefined;
  /** The cell's templates to pick from, when the editing hook offers them (a role's `view` for the cell). */
  templates?: TemplateChoice | undefined;
  /** `rewired`: whether inputs, reactions or conditions were changed at all. */
  onSave: (cell: EditableCell, bindings: WidgetBindings, settings: WidgetSettings, rewired: boolean) => void;
  onCancel: () => void;
}

export function WidgetEditor({
  cell,
  store,
  actions,
  predicates,
  appearances,
  bindingsLocked = false,
  templates,
  onSave,
  onCancel,
}: WidgetEditorProps) {
  const editor = useWidgetEditor({ cell, store, actions, predicates, appearances, onSave });
  const { form, canSave, save } = editor;
  const { dialog, steps, preview } = useEditDialog({ cell, store, editor, onClose: onCancel });
  const saidId = useId();
  // Something was pressed that takes along what is typed here, and it is not finished: the line that says why comes into sight.
  const saidRef = useAskedFocus<HTMLSpanElement>(cell.asked);

  return (
    <WidgetDialog
      dialog={dialog}
      testId="widget-editor"
      cell={cell.key}
      title={`Set up ${widgetTitle(cell.widget)}`}
      closeTestId="widget-cancel"
      foot={
        <>
          <MoreButton more={steps.more} onPress={steps.toggleMore} />
          {/* What is still needed — always there, so a change of it is announced, and Apply's description. */}
          <span
            ref={saidRef}
            tabIndex={-1}
            id={saidId}
            className={`ww-widget-dialog-said${cell.asked === undefined ? "" : " ww-add-needed"}`}
            data-testid="widget-save-missing"
            aria-live="polite"
          >
            {stillNeeded(form.missing) ?? "Kept when you save the page."}
          </span>
          <Button type="primary" data-testid="widget-save" disabled={!canSave} aria-describedby={saidId} onClick={save}>
            Apply
          </Button>
        </>
      }
    >
      <WidgetSetUp
        form={form}
        steps={steps}
        preview={preview}
        bindingsLocked={bindingsLocked || cell.wiring === "locked"}
        wiringIsEveryones={cell.wiring === "everyones"}
        before={
          templates ? (
            <Form.Item label="Template">
              <Select
                data-testid="cell-template"
                className="ww-builder-field"
                value={templates.chosen}
                onChange={templates.choose}
                options={templates.names.map((name) => ({ value: name, label: name }))}
              />
            </Form.Item>
          ) : undefined
        }
      />
    </WidgetDialog>
  );
}
