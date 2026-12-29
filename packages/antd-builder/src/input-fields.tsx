/**
 * The DATA a widget reads as fields — ONLY presentation (logic in use-widget-form): per input the place in the page's
 * data its value comes from, with what the contract says of it, what it shows without any, and — while the builder's
 * own proposal stands there — that it is one.
 */
import { Flex, Form } from "antd";
import type { PortField, WidgetFormState } from "@wirework/builder";
import { fieldTitle, plainDescription } from "./field-words";
import { useElementId } from "./form-ids";
import { portFieldId } from "./ids";
import { Named } from "./named";
import { PathCombobox } from "./path-combobox";

/** What is shown while there is no data, where that says anything: an empty text, list or box does not. */
function withoutData(value: unknown): string | undefined {
  const isEmpty =
    // The cast is for the list's type alone: what is looked for in it may be anything.
    [undefined, null, "", false].includes(value as undefined) || /^(\[\]|\{\})$/.test(JSON.stringify(value));
  return isEmpty
    ? undefined
    : `Shows ${typeof value === "object" ? JSON.stringify(value) : String(value)} while there is none.`;
}

export interface InputFieldProps {
  form: WidgetFormState;
  field: PortField;
  bindingsLocked: boolean;
  /** Asked among other things, where nothing around it says that data is meant. */
  first?: boolean;
}

export function InputField({ form, field, bindingsLocked, first = false }: InputFieldProps) {
  const elementId = useElementId();
  const id = portFieldId(field.name);
  const title = first ? `${fieldTitle(field.name)} from the page's data` : fieldTitle(field.name);
  const said = first ? undefined : [plainDescription(field.description), withoutData(field.defaultValue)];
  return (
    <Form.Item
      htmlFor={elementId(id)}
      // What stands there already is no gap: among the first things only an empty one is marked.
      label={<Named title={title} needed={field.required && !(first && field.untouched)} />}
      extra={
        <span className="ww-form-extra">
          {said?.map((line) => (line === undefined ? null : <span key={line}>{line}</span>))}
          {/* A builder starts every input from a generated place; say so while it is untouched. */}
          {field.untouched ? (
            <span data-testid={`${id}-suggested`}>
              Nothing is there yet. Pick data the page has, or leave it for later.
            </span>
          ) : null}
        </span>
      }
    >
      {/* Inputs read EXISTING data: what is offered are the places whose data fits the input's declared type. */}
      <PathCombobox
        id={elementId(id)}
        testId={id}
        disabled={bindingsLocked}
        value={field.value}
        suggested={field.suggested}
        suggestions={() => form.suggestionsFor(field)}
        onSelect={(path) => form.setPortPath(field.name, path)}
      />
    </Form.Item>
  );
}

/** All of them. */
export function InputFields({ form, bindingsLocked }: { form: WidgetFormState; bindingsLocked: boolean }) {
  const isProposed = form.fields.some((field) => field.untouched);
  return (
    <Flex vertical gap="small" className="ww-form-section" data-testid="widget-inputs">
      <span className="ww-add-quiet">
        Where in the page&apos;s data each value comes from.
        {isProposed ? " A place is filled in — keep it, or pick data that is already there." : ""}
      </span>
      {form.fields.map((field) => (
        <InputField key={field.name} form={form} field={field} bindingsLocked={bindingsLocked} />
      ))}
    </Flex>
  );
}
