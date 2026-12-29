/**
 * A WIDGET SET UP IN THE DIALOG (doc/ADR/0026-customization-ux.md "Adding a widget") — ONLY presentation (what is asked
 * first, the steps and the picture are @wirework/builder's): the widget as it would be, under it the one or two fields
 * that make it useful — and, for who wants more, the parts of the form as steps at the side, in any order.
 */
import { useId, type ReactNode } from "react";
import { Form } from "antd";
import type { LivePreview, WidgetFormState, WidgetStepName, WidgetStepsState } from "@wirework/builder";
import { WidgetPreview } from "@wirework/react";
import { ConditionFields } from "./condition-fields";
import { EventFields, FirstEventField } from "./event-fields";
import { stepState, STEP_TITLES } from "./field-words";
import { FormIds } from "./form-ids";
import { InputField, InputFields } from "./input-fields";
import { SettingField, SettingFields } from "./setting-fields";
import { WiringNote, type WiringProps } from "./widget-form";

export interface WidgetSetUpProps extends WiringProps {
  form: WidgetFormState;
  steps: WidgetStepsState;
  preview: LivePreview;
  /** Asked before everything else: the template of a role's widget. */
  before?: ReactNode;
}

interface StepProps extends WiringProps {
  form: WidgetFormState;
  steps: WidgetStepsState;
}

/** The one or two things that make the widget useful, and what it cannot do without. */
function FirstFields({ form, steps: { first }, bindingsLocked = false, ...wiring }: StepProps) {
  const { settings, inputs, events, choices } = first;
  const count = settings.length + inputs.length + events.length;
  return (
    <div data-testid="widget-basics" className="ww-form-section">
      {inputs.length + events.length === 0 ? null : <WiringNote bindingsLocked={bindingsLocked} {...wiring} />}
      {count > 0 ? null : (
        <p className="ww-add-quiet">Nothing has to be filled in. What can be changed is under More options.</p>
      )}
      {settings.map((name) => {
        const setting = form.settings.find((one) => one.name === name);
        return setting === undefined ? null : <SettingField key={name} form={form} setting={setting} first />;
      })}
      {inputs.map((name) => {
        const field = form.fields.find((one) => one.name === name);
        return field === undefined ? null : (
          <InputField key={name} form={form} field={field} bindingsLocked={bindingsLocked} first />
        );
      })}
      {events.map((name) => {
        const event = form.events.find((one) => one.name === name);
        return event === undefined ? null : (
          <FirstEventField
            key={name}
            form={form}
            event={event}
            bindingsLocked={bindingsLocked}
            choice={choices.includes(name)}
          />
        );
      })}
    </div>
  );
}

const PARTS: Record<Exclude<WidgetStepName, "first" | "settings">, typeof EventFields> = {
  inputs: InputFields,
  events: EventFields,
  conditions: ConditionFields,
};

function Step(props: StepProps) {
  const { form, steps, bindingsLocked = false, wiringIsEveryones = false } = props;
  if (steps.step === "first") return <FirstFields {...props} />;
  if (steps.step === "settings") return <SettingFields form={form} />;
  const Part = PARTS[steps.step];
  return (
    <>
      <WiringNote bindingsLocked={bindingsLocked} wiringIsEveryones={wiringIsEveryones} />
      <Part form={form} bindingsLocked={bindingsLocked} />
    </>
  );
}

export function WidgetSetUp({ form, steps, preview, before, ...wiring }: WidgetSetUpProps) {
  const { definition } = form;
  const formId = useId();
  if (definition === undefined) return null;
  const { key, ...spec } = preview;
  return (
    <div className="ww-set-up" data-more={steps.more} data-step={steps.step}>
      {steps.more ? (
        <nav className="ww-set-up-steps" aria-label="Options">
          {steps.steps.map((step) => (
            <button
              key={step.name}
              type="button"
              data-testid={`widget-step-${step.name}`}
              aria-current={steps.step === step.name ? "step" : undefined}
              onClick={() => steps.goTo(step.name)}
            >
              <strong>{STEP_TITLES[step.name]}</strong>
              <span className={step.unfinished ? "ww-add-needed" : "ww-add-quiet"}>{stepState(step)}</span>
            </button>
          ))}
        </nav>
      ) : null}
      <FormIds value={`${formId}-`}>
        <Form layout="vertical" component="div" className="ww-set-up-form">
          <div className="ww-set-up-look" data-testid="widget-look">
            <WidgetPreview key={key} definition={definition} {...spec} width="fill" height={150} scale={0.85} grows />
          </div>
          {steps.step === "first" ? before : null}
          <Step form={form} steps={steps} {...wiring} />
        </Form>
      </FormIds>
    </div>
  );
}
