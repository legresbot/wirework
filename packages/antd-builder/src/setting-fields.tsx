/**
 * The SETTINGS of a widget as fields — ONLY presentation (logic in use-widget-form): one field per primitive setting,
 * and rows for a named list. Each is called by its name in words, with what the contract says of it under it.
 */
import { Button, Checkbox, Flex, Form, Input, Select } from "antd";
import type { SettingDraft, WidgetFormState } from "@wirework/builder";
import { fieldTitle, plainDescription } from "./field-words";
import { useElementId } from "./form-ids";
import { itemFieldId, settingFieldId } from "./ids";
import { Named } from "./named";

/** What a field shows while nothing is typed: the value it then has — nothing for one that is empty. */
const defaultHint = (value: unknown): string | undefined =>
  value === undefined || value === "" ? undefined : `default: ${String(value)}`;

interface SettingControlProps {
  id: string;
  setting: SettingDraft;
  onChange: (value: string | boolean) => void;
  /** What a select answered (the form maps "use the default" back to nothing chosen). */
  onChoose: (choice: string) => void;
}

/** The control of one primitive setting: a checkbox, a select, or a text / number input — a widget's own or an entry's. */
function SettingControl({ id, setting, onChange, onChoose }: SettingControlProps) {
  const elementId = useElementId();
  if (setting.kind === "boolean") {
    return (
      <Checkbox
        id={elementId(id)}
        data-testid={id}
        checked={setting.value === true}
        onChange={(event) => onChange(event.target.checked)}
      >
        {fieldTitle(setting.name)}
      </Checkbox>
    );
  }
  if (setting.kind === "select") {
    return (
      <Select
        id={elementId(id)}
        data-testid={id}
        className="ww-builder-field"
        placeholder="choose…"
        {...(setting.choice === undefined ? {} : { value: setting.choice })}
        onChange={onChoose}
        options={setting.choices ?? []}
      />
    );
  }
  return (
    <Input
      id={elementId(id)}
      data-testid={id}
      type={setting.kind === "number" ? "number" : "text"}
      className="ww-builder-field"
      placeholder={defaultHint(setting.defaultValue)}
      value={typeof setting.value === "string" ? setting.value : ""}
      onChange={(event) => onChange(event.target.value)}
    />
  );
}

interface SettingFieldProps {
  form: WidgetFormState;
  setting: SettingDraft;
  /** Asked among the first things: only what is needed. */
  first?: boolean;
}

/**
 * The entries of a NAMED LIST (a tabs widget's tabs, a collapse's panels — doc/ADR/0009-containers.md): one box per
 * entry with the label the user gives it, Remove, and its other fields under them, and "+ one more" at the end. Among
 * the first things an entry is asked for its label and what it cannot do without. The layout an entry holds stays
 * behind its box; a new entry gets an empty one when the widget is added or saved.
 */
function ItemsEditor({ form, setting, first }: SettingFieldProps) {
  const elementId = useElementId();
  const { addItem, removeItem, setItemLabel, setItemValue, chooseItemValue } = form;
  const { name } = setting;
  return (
    <Flex vertical gap="small" data-testid={settingFieldId(name)} data-count={setting.items?.length ?? 0}>
      {(setting.items ?? []).map((item) => {
        const fields = item.fields.filter((field) => first !== true || field.required);
        return (
          <div
            key={item.index}
            className="ww-setting-item"
            data-testid="setting-item"
            data-setting={name}
            data-index={item.index}
            data-more={fields.length > 0}
          >
            <div className="ww-setting-item-name">
              <Input
                id={elementId(itemFieldId(name, "label", item.index))}
                data-testid={itemFieldId(name, "label", item.index)}
                aria-label={`Name of entry ${item.index + 1} of ${fieldTitle(name)}`}
                placeholder="its name *"
                value={item.label}
                onChange={(event) => setItemLabel(name, item.index, event.target.value)}
              />
              <Button
                size="small"
                type="text"
                data-testid={itemFieldId(name, "remove", item.index)}
                aria-label={`Remove entry ${item.index + 1} of ${fieldTitle(name)}`}
                onClick={() => removeItem(name, item.index)}
              >
                ×
              </Button>
            </div>
            {fields.length === 0 ? null : (
              <div className="ww-setting-item-fields">
                {fields.map((field) => (
                  <div key={field.name}>
                    {field.kind === "boolean" ? null : (
                      <label htmlFor={elementId(itemFieldId(name, field.name, item.index))}>
                        {fieldTitle(field.name)}
                      </label>
                    )}
                    <SettingControl
                      id={itemFieldId(name, field.name, item.index)}
                      setting={field}
                      onChange={(value) => setItemValue(name, item.index, field.name, value)}
                      onChoose={(choice) => chooseItemValue(name, item.index, field.name, choice)}
                    />
                  </div>
                ))}
              </div>
            )}
          </div>
        );
      })}
      <div>
        <Button size="small" data-testid={itemFieldId(name, "add")} onClick={() => addItem(name)}>
          + one more
        </Button>
      </div>
    </Flex>
  );
}

/** One setting: its name, its control, and under it what it is for. A yes/no has its name beside its box. */
export function SettingField({ form, setting, first = false }: SettingFieldProps) {
  const elementId = useElementId();
  const { name } = setting;
  return (
    <Form.Item
      htmlFor={elementId(settingFieldId(name))}
      extra={plainDescription(setting.description)}
      {...(setting.kind === "boolean" ? {} : { label: <Named title={fieldTitle(name)} needed={setting.required} /> })}
    >
      {setting.kind === "items" ? (
        <ItemsEditor form={form} setting={setting} first={first} />
      ) : (
        <SettingControl
          id={settingFieldId(name)}
          setting={setting}
          onChange={(value) => form.setSetting(name, value)}
          onChoose={(choice) => form.chooseSetting(name, choice)}
        />
      )}
    </Form.Item>
  );
}

/** All of them. */
export function SettingFields({ form }: { form: WidgetFormState }) {
  return (
    <Flex vertical gap="small" data-testid="widget-settings" className="ww-form-section">
      {form.settings.map((setting) => (
        <SettingField key={setting.name} form={form} setting={setting} />
      ))}
    </Flex>
  );
}
