/**
 * ADD A WIDGET, in the dialog beside its place (doc/ADR/0026-customization-ux.md "Adding a widget") — ONLY presentation
 * (logic in use-add-dialog). Two sides: which widget, then its one or two fields. The foot says where it goes — or what
 * it still needs —, and Add is there from the moment a widget is chosen.
 */
import { useId } from "react";
import { Alert, Button } from "antd";
import { MoreButton, WidgetDialog } from "./widget-dialog";
import { useAddDialog, type AddDialogInput } from "./use-add-dialog";
import { WidgetChooser } from "./widget-chooser";
import { WidgetSetUp } from "./widget-set-up";
import { placeText, stillNeeded, widgetTitle } from "./widget-words";

export interface AddWidgetDialogProps extends AddDialogInput {
  /** Where the widget goes, as the layout engine names it. */
  spot?: string | undefined;
  /** Why no widget can be added now. */
  lockText?: string | undefined;
}

export function AddWidgetDialog({ spot, lockText, ...input }: AddWidgetDialogProps) {
  const { dialog, isChoosing, chooser, back, steps, preview, add } = useAddDialog(input);
  const { widgetType, form, addDisabled } = input.builder;
  const saidId = useId();
  const lockId = useId();
  const place = placeText(spot, input.asked.place !== undefined);
  return (
    <WidgetDialog
      dialog={dialog}
      testId="widget-builder"
      title={isChoosing ? "Add a widget" : widgetTitle(widgetType)}
      {...(isChoosing ? {} : { onBack: back })}
      foot={
        <>
          {isChoosing ? null : <MoreButton more={steps.more} onPress={steps.toggleMore} />}
          <span id={saidId} className="ww-widget-dialog-said" data-testid="add-widget-missing" aria-live="polite">
            {isChoosing || lockText !== undefined ? place : (stillNeeded(form.missing) ?? place)}
          </span>
          {isChoosing ? null : (
            <Button
              type="primary"
              data-testid="add-widget"
              disabled={addDisabled}
              aria-describedby={lockText === undefined ? saidId : lockId}
              onClick={add}
            >
              Add
            </Button>
          )}
        </>
      }
    >
      {lockText === undefined ? null : (
        <Alert id={lockId} type="info" showIcon data-testid="add-widget-locked" title={lockText} />
      )}
      {isChoosing ? <WidgetChooser {...chooser} /> : <WidgetSetUp form={form} steps={steps} preview={preview} />}
    </WidgetDialog>
  );
}
