/**
 * THE WHOLE FORM of a widget, one part under another — ONLY presentation (logic in use-widget-form): its settings, the
 * data it reads, what happens on its events, and when it shows. The card that adds a widget has it whole; the dialog
 * shows its parts one at a time (widget-set-up.tsx).
 */
import type { ReactNode } from "react";
import { Alert, ConfigProvider, Typography } from "antd";
import type { WidgetFormState } from "@wirework/builder";
import { ConditionFields } from "./condition-fields";
import { EventFields } from "./event-fields";
import { STEP_TITLES } from "./field-words";
import { conditionFieldId, itemFieldId, paramFieldId, portFieldId, reactionFieldId, settingFieldId } from "./ids";
import { InputFields } from "./input-fields";
import { SettingFields } from "./setting-fields";

// The field ids are the form's promise to whoever automates it (ids.ts).
export { conditionFieldId, itemFieldId, paramFieldId, portFieldId, reactionFieldId, settingFieldId };

/**
 * The form's dropdowns open BESIDE their field, not on the document body:
 * a long form (a constructor with groups) scrolls, and a popup aligned
 * against the viewport flips and re-aligns under a scroll — a field near
 * the end of the page could not be picked from. Beside its field, a popup
 * scrolls with the form and extends it when there is no room below.
 */
const popupBeside = (trigger?: HTMLElement): HTMLElement => trigger?.parentElement ?? document.body;

export interface WiringProps {
  /** What it reads, does and shows under is read-only (the user overlay changes settings only). */
  bindingsLocked?: boolean;
  /** Changed here, it changes for EVERYONE, while the settings are the role's that is edited for: said at the top. */
  wiringIsEveryones?: boolean;
}

export interface WidgetFormProps extends WiringProps {
  form: WidgetFormState;
}

/** What the edit does with what a widget reads and does, where that is not what it does with its settings. */
export function WiringNote({ bindingsLocked = false, wiringIsEveryones = false }: WiringProps) {
  if (bindingsLocked) {
    return (
      <Alert
        type="info"
        showIcon
        data-testid="bindings-locked"
        title="Here you change this widget's settings. What it reads, what happens and when it shows belong to the page everyone has — customize it for everyone to change them."
      />
    );
  }
  return wiringIsEveryones ? (
    <Alert
      type="warning"
      showIcon
      data-testid="wiring-for-everyone"
      title="The settings are for this role only. What the widget reads, what happens and when it shows change for everyone."
    />
  ) : null;
}

function Part({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="ww-form-part">
      <Typography.Text strong>{title}</Typography.Text>
      {children}
    </div>
  );
}

export function WidgetForm({ form, bindingsLocked = false, wiringIsEveryones = false }: WidgetFormProps) {
  if (!form.definition) return null;
  return (
    <ConfigProvider getPopupContainer={popupBeside}>
      <WiringNote bindingsLocked={bindingsLocked} wiringIsEveryones={wiringIsEveryones} />
      {form.settings.length === 0 ? null : (
        <Part title={STEP_TITLES.settings}>
          <SettingFields form={form} />
        </Part>
      )}
      {form.fields.length === 0 ? null : (
        <Part title={STEP_TITLES.inputs}>
          <InputFields form={form} bindingsLocked={bindingsLocked} />
        </Part>
      )}
      <Part title={STEP_TITLES.events}>
        <EventFields form={form} bindingsLocked={bindingsLocked} />
      </Part>
      <Part title={STEP_TITLES.conditions}>
        <ConditionFields form={form} bindingsLocked={bindingsLocked} />
      </Part>
    </ConfigProvider>
  );
}
