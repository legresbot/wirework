/**
 * WHEN a widget shows, as fields — ONLY presentation (logic in use-widget-form; doc/ADR/0008-conditions.md): rows of
 * path, check and value that must all hold, a constructor for what rows cannot say, and with a condition how the widget
 * comes and goes.
 */
import { Fragment } from "react";
import { Button, Flex, Form, Input, Select, Typography } from "antd";
import type {
  Choice,
  ConditionField,
  GroupField,
  TestDraft,
  TestFacts,
  TreeEdit,
  WidgetFormState,
} from "@wirework/builder";
import { useElementId } from "./form-ids";
import { conditionFieldId } from "./ids";
import { PathCombobox } from "./path-combobox";

/** A negated condition reads "unless"; the dropdown says so. */
const NOT_CHOICES = [
  { value: "when", label: "when" },
  { value: "unless", label: "unless" },
];
const YES_NO = [
  { value: "true", label: "yes" },
  { value: "false", label: "no" },
];

/** The value field's placeholder, by the kind of value the check takes. */
const VALUE_HINT: Record<string, string> = { list: "a, b, c", json: "JSON", number: "a number" };

interface TestFieldsProps {
  /** The field ids of this test: the row's, or the constructor part's. */
  id: (part: string) => string;
  test: TestDraft & TestFacts;
  /** The checks on offer: with the constructor for a row, without it inside one. */
  checks: Choice[];
  paths: () => string[];
  locked: boolean;
  onChange: <K extends keyof TestDraft>(field: K, value: TestDraft[K]) => void;
}

/**
 * The fields of ONE test: when/unless, the path read, the check by its
 * phrase, the value it takes (a field of the kind the check declares).
 * Shared by a condition row and by every test inside a constructor.
 */
function TestFields({ id, test, checks, paths, locked, onChange }: TestFieldsProps) {
  const elementId = useElementId();
  return (
    <>
      <Select
        id={elementId(id("not"))}
        data-testid={id("not")}
        aria-label="When or unless"
        className="ww-builder-field-narrow"
        disabled={locked}
        value={test.not ? "unless" : "when"}
        onChange={(choice: string) => onChange("not", choice === "unless")}
        options={NOT_CHOICES}
      />
      <PathCombobox
        id={elementId(id("path"))}
        testId={id("path")}
        label="Which data is looked at"
        disabled={locked}
        value={test.path}
        suggestions={paths}
        onSelect={(path) => onChange("path", path)}
      />
      <Select
        id={elementId(id("is"))}
        data-testid={id("is")}
        className="ww-builder-field"
        aria-label="What it is checked for"
        placeholder="choose a check…"
        disabled={locked}
        {...(test.is === "" ? {} : { value: test.is })}
        onChange={(choice: string) => onChange("is", choice)}
        options={checks}
      />
      {test.toKind === "none" ? null : test.toKind === "select" || test.toKind === "boolean" ? (
        <Select
          id={elementId(id("to"))}
          data-testid={id("to")}
          className="ww-builder-field-narrow"
          aria-label="The value it is compared with"
          placeholder="choose…"
          disabled={locked}
          {...(test.to === "" ? {} : { value: test.to })}
          onChange={(choice: string) => onChange("to", choice)}
          options={test.toKind === "boolean" ? YES_NO : (test.toChoices ?? [])}
        />
      ) : (
        /* Text even for a number: the form reads it and says "not a number" —
           a number input would swallow the letters and say nothing. */
        <Input
          id={elementId(id("to"))}
          data-testid={id("to")}
          className="ww-builder-field-narrow"
          aria-label="The value it is compared with"
          placeholder={VALUE_HINT[test.toKind] ?? "value"}
          disabled={locked}
          value={test.to}
          onChange={(change) => onChange("to", change.target.value)}
        />
      )}
    </>
  );
}

interface ConstructorGroupProps {
  form: WidgetFormState;
  index: number;
  group: GroupField;
  locked: boolean;
}

/**
 * One group of the constructor, read left to right as the condition it
 * builds — `not ( a and b ) or ( c and d )`: a "not" button before it,
 * its parts in a row with the joiner between them (a button: press it and
 * the group's "and" becomes "or"), a nested group between "(" and ")", and
 * after the last part the joiner once more, which adds one more test, and
 * "( )", which adds a group inside. Every kind of element has its own
 * colour (styles.css): parentheses purple, joiners teal, "not" volcano,
 * a test on a white card. The root group has no parentheses and no Remove:
 * the row's × removes the whole constructor.
 */
function ConstructorGroup({ form, index, group, locked }: ConstructorGroupProps) {
  const { editConstructor, testChoices, conditionPaths } = form;
  const { at } = group;
  const nested = at !== "";
  const groupId = (part: string) => conditionFieldId(`group-${nested ? at : "root"}-${part}`, index);
  const edit = (step: TreeEdit) => editConstructor(index, at, step);
  return (
    <span
      className={nested ? "ww-builder-group ww-builder-group-nested" : "ww-builder-group"}
      data-testid="constructor-group"
      data-at={at}
    >
      <Button
        className="ww-builder-not"
        data-testid={groupId("not")}
        aria-pressed={group.not}
        title="the opposite of what follows"
        disabled={locked}
        onClick={() => edit({ group: { not: !group.not } })}
      >
        not
      </Button>
      {nested ? <span className="ww-builder-paren">(</span> : null}
      {group.parts.map((part, position) => (
        <Fragment key={part.at}>
          {position === 0 ? null : (
            <Button
              className="ww-builder-op"
              data-testid={groupId(position === 1 ? "join" : `join-${position}`)}
              title="press to switch between and / or"
              disabled={locked}
              onClick={() => edit({ group: { join: group.join === "and" ? "or" : "and" } })}
            >
              {group.join}
            </Button>
          )}
          {"parts" in part ? (
            <ConstructorGroup form={form} index={index} group={part} locked={locked} />
          ) : (
            <span className="ww-builder-reaction ww-builder-test" data-testid="constructor-test" data-at={part.at}>
              <TestFields
                id={(field) => conditionFieldId(`part-${part.at}-${field}`, index)}
                test={part}
                checks={testChoices}
                paths={conditionPaths}
                locked={locked}
                onChange={(field, value) => editConstructor(index, part.at, { set: { [field]: value } })}
              />
              <Button
                size="small"
                type="text"
                data-testid={conditionFieldId(`part-${part.at}-remove`, index)}
                aria-label={`Remove condition ${part.at}`}
                disabled={locked}
                onClick={() => editConstructor(index, part.at, "remove")}
              >
                ×
              </Button>
            </span>
          )}
        </Fragment>
      ))}
      <Button
        className="ww-builder-op ww-builder-op-add"
        data-testid={groupId("add-test")}
        aria-label={`Add a condition to group ${at || "root"}, joined by ${group.join}`}
        title={`one more condition, joined by ${group.join}`}
        disabled={locked}
        onClick={() => edit({ add: "test" })}
      >
        {group.join} …
      </Button>
      <Button
        className="ww-builder-paren-add"
        data-testid={groupId("add-group")}
        aria-label={`Add a group to group ${at || "root"}`}
        title="a group in parentheses"
        disabled={locked}
        onClick={() => edit({ add: "group" })}
      >
        ( … )
      </Button>
      {nested ? (
        <>
          <span className="ww-builder-paren">)</span>
          <Button
            size="small"
            type="text"
            data-testid={groupId("remove")}
            aria-label={`Remove group ${at}`}
            disabled={locked}
            onClick={() => edit("remove")}
          >
            ×
          </Button>
        </>
      ) : null}
    </span>
  );
}

interface ConditionRowProps {
  form: WidgetFormState;
  condition: ConditionField;
  bindingsLocked: boolean;
}

/**
 * One condition: a test's fields, or the constructor's tree, and Remove —
 * under it the row as a sentence, or why it does not hold together yet. A
 * member the form does not edit (an `any` written in the inspector, words
 * it cannot read) shows as it is.
 */
function ConditionRow({ form, condition, bindingsLocked }: ConditionRowProps) {
  const elementId = useElementId();
  const { setCondition, removeCondition, predicateChoices, conditionPaths } = form;
  const { index } = condition;
  const id = (part: string) => conditionFieldId(part, index);
  const remove = (
    <Button
      size="small"
      type="text"
      data-testid={id("remove")}
      aria-label={`Remove condition ${index + 1}`}
      disabled={bindingsLocked}
      onClick={() => removeCondition(index)}
    >
      ×
    </Button>
  );
  const feedback = condition.toError ? (
    <Typography.Text type="danger" data-testid={id("problem")}>
      {condition.toError}
    </Typography.Text>
  ) : condition.sentence ? (
    <Typography.Text type="secondary" data-testid={id("sentence")}>
      {condition.sentence}
    </Typography.Text>
  ) : null;
  if (condition.fixed || condition.expression !== undefined) {
    return (
      <Flex vertical gap="small" component="li" data-testid="widget-condition" data-index={index}>
        <div className="ww-builder-reaction">
          <Typography.Text data-testid={id("expression")} className="ww-builder-mono">
            {condition.fixed ? condition.sentence : condition.expression}
          </Typography.Text>
          <Typography.Text type="secondary">
            {condition.fixed ? "(one of — written in the inspector)" : "(words the form cannot edit)"}
          </Typography.Text>
          {remove}
        </div>
        {condition.fixed ? null : feedback}
      </Flex>
    );
  }
  if (condition.tree) {
    return (
      <Flex vertical gap="small" component="li" data-testid="widget-condition" data-index={index}>
        <div className="ww-builder-reaction">
          <Select
            id={elementId(id("is"))}
            data-testid={id("is")}
            className="ww-builder-field"
            aria-label="What it is checked for"
            disabled={bindingsLocked}
            value={condition.is}
            onChange={(choice: string) => setCondition(index, "is", choice)}
            options={predicateChoices}
          />
          {remove}
        </div>
        <ConstructorGroup form={form} index={index} group={condition.tree} locked={bindingsLocked} />
        {feedback}
      </Flex>
    );
  }
  return (
    <Flex vertical gap="small" component="li" data-testid="widget-condition" data-index={index}>
      <div className="ww-builder-reaction">
        <TestFields
          id={id}
          test={condition}
          checks={predicateChoices}
          paths={conditionPaths}
          locked={bindingsLocked}
          onChange={(field, value) => setCondition(index, field, value)}
        />
        {remove}
      </div>
      {feedback}
    </Flex>
  );
}

/** All of them: a placed widget's wiring, like what it reads and does — read-only where that is. */
export function ConditionFields({ form, bindingsLocked }: { form: WidgetFormState; bindingsLocked: boolean }) {
  const elementId = useElementId();
  const { conditions, addCondition, appear, disappear, appearChoices, setAppear, setDisappear } = form;
  return (
    <Flex vertical gap="small" data-testid="widget-conditions" className="ww-form-section">
      {conditions.length === 0 ? (
        <span className="ww-add-quiet" data-testid="widget-conditions-always">
          Always. Add a condition to show this widget only while the page&apos;s data says so — or only to a role (the
          user&apos;s roles has the role …). For a page that differs by role, edit for the role instead.
        </span>
      ) : (
        <Flex vertical gap="small" component="ul" className="ww-builder-reactions">
          {conditions.map((condition) => (
            <ConditionRow key={condition.index} form={form} condition={condition} bindingsLocked={bindingsLocked} />
          ))}
        </Flex>
      )}
      <div>
        <Button size="small" data-testid={conditionFieldId("add")} disabled={bindingsLocked} onClick={addCondition}>
          + condition
        </Button>
      </div>
      {/* How the widget appears when its condition turns true and disappears when it turns false: an animation the registry knows, or none. */}
      {conditions.length === 0
        ? null
        : (
            [
              ["appear", "appears with", appear, setAppear],
              ["disappear", "disappears with", disappear, setDisappear],
            ] as const
          ).map(([part, label, value, set]) => (
            <Form.Item key={part} htmlFor={elementId(conditionFieldId(part))} label={label}>
              <Select
                id={elementId(conditionFieldId(part))}
                data-testid={conditionFieldId(part)}
                className="ww-builder-field-narrow"
                placeholder="no animation"
                allowClear
                disabled={bindingsLocked}
                {...(value === "" ? {} : { value })}
                onChange={(choice: string | undefined) => set(choice ?? "")}
                options={appearChoices}
              />
            </Form.Item>
          ))}
    </Flex>
  );
}
