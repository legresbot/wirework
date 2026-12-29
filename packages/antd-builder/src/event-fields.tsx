/**
 * WHAT HAPPENS on a widget's events, as fields — ONLY presentation (logic in use-widget-form): per event the write-back
 * it does by itself, then its reactions in the order they run — each a value set or an action run, with what the
 * action asks for.
 */
import { Button, Checkbox, Flex, Form, Input, Select, Typography } from "antd";
import type { EventField, ParamDraft, ReactionField, ReactionKind, WidgetFormState } from "@wirework/builder";
import {
  actionChoices,
  eventTitle,
  fieldTitle,
  partChoices,
  plainDescription,
  saidPart,
  verbChoices,
} from "./field-words";
import { useElementId } from "./form-ids";
import { paramFieldId, reactionFieldId } from "./ids";
import { Named } from "./named";

/** An application may have many actions: typing finds one, by the words it is listed with or by its name. */
const BY_WORDS = { optionFilterProp: ["label", "title"] };

interface EventProps {
  form: WidgetFormState;
  event: EventField;
  bindingsLocked: boolean;
}
interface ReactionProps extends EventProps {
  reaction: ReactionField;
}

/** One thing the action asks for: a yes/no, one of several, a text or a number — objects and lists as JSON. */
function ParamControl({ form, event, reaction, param, bindingsLocked }: ReactionProps & { param: ParamDraft }) {
  const elementId = useElementId();
  const { setReactionParam, cycleParam } = form;
  const { index } = reaction;
  const id = paramFieldId(event.name, param.name, index);
  const text = typeof param.value === "string" ? param.value : "";
  const set = (value: string) => setReactionParam(event.name, index, param.name, value);
  switch (param.kind) {
    case "boolean":
      /* A yes/no the action may also be left to decide: the dash is "not set". A click goes not set -> yes -> no ->
         not set (a required or defaulted one only toggles). */
      return (
        <Checkbox
          id={elementId(id)}
          data-testid={id}
          data-state={param.state}
          disabled={bindingsLocked}
          indeterminate={param.unset && !param.required}
          checked={param.value === true}
          onChange={() => cycleParam(event.name, index, param)}
        >
          <Typography.Text type="secondary">{param.stateLabel}</Typography.Text>
        </Checkbox>
      );
    case "select":
      return (
        <Select
          id={elementId(id)}
          data-testid={id}
          className="ww-builder-field"
          placeholder="choose…"
          allowClear
          disabled={bindingsLocked}
          {...(param.choice === undefined ? {} : { value: param.choice })}
          onChange={(value: string | undefined) => set(value ?? "")}
          options={param.choices ?? []}
        />
      );
    case "json":
      return (
        <Input.TextArea
          id={elementId(id)}
          data-testid={id}
          className="ww-builder-mono"
          autoSize={{ minRows: 1, maxRows: 8 }}
          placeholder="JSON (optional)"
          disabled={bindingsLocked}
          value={text}
          onChange={(change) => set(change.target.value)}
        />
      );
    default:
      return (
        <Input
          id={elementId(id)}
          data-testid={id}
          type={param.kind === "number" ? "number" : "text"}
          className="ww-builder-field"
          placeholder={param.defaultValue === undefined ? undefined : `default: ${String(param.defaultValue)}`}
          disabled={bindingsLocked}
          value={text}
          onChange={(change) => set(change.target.value)}
        />
      );
  }
}

/** What the chosen action asks for: one field per declared parameter, saved as the reaction's `with`. */
function ActionParams(props: ReactionProps) {
  const elementId = useElementId();
  const { event, reaction } = props;
  if (reaction.kind !== "call" || reaction.params.length === 0) return null;
  return (
    <Flex
      vertical
      gap="small"
      className="ww-builder-params"
      data-testid={reactionFieldId(event.name, "params", reaction.index)}
    >
      {reaction.params.map((param) => (
        <Form.Item
          key={param.name}
          htmlFor={elementId(paramFieldId(event.name, param.name, reaction.index))}
          validateStatus={param.error ? "error" : ""}
          help={param.error}
          label={<Named title={fieldTitle(param.name)} needed={param.required} />}
          extra={plainDescription(param.description)}
        >
          <ParamControl {...props} param={param} />
        </Form.Item>
      ))}
      {reaction.argumentsError ? (
        <Typography.Text type="danger" data-testid={reactionFieldId(event.name, "params-error", reaction.index)}>
          {reaction.argumentsError}
        </Typography.Text>
      ) : null}
    </Flex>
  );
}

/** One reaction: what it does, to what — or which action, with what that asks for —, and Remove. */
function ReactionRow(props: ReactionProps) {
  const elementId = useElementId();
  const { form, event, reaction, bindingsLocked } = props;
  const { setReaction, removeReaction, chooseFrom } = form;
  const { name } = event;
  const { index } = reaction;
  const id = (part: string) => reactionFieldId(name, part, index);
  // The first row is what the event does (after what it does by itself, if it does); every row after it follows.
  const follows = index > 0 || event.writesBack !== undefined;
  return (
    <Flex vertical gap="small" component="li" data-testid="widget-reaction" data-event={name} data-index={index}>
      <div className="ww-builder-reaction">
        {follows ? <label htmlFor={elementId(id("kind"))}>then:</label> : null}
        <Select
          id={elementId(id("kind"))}
          data-testid={id("kind")}
          className="ww-builder-field-narrow"
          aria-label={follows ? undefined : `${eventTitle(name)}: what to do`}
          disabled={bindingsLocked}
          value={reaction.kind}
          onChange={(value: ReactionKind) => setReaction(name, index, "kind", value)}
          options={verbChoices(event.kindChoices)}
        />
        {reaction.kind === "call" ? (
          <Select
            id={elementId(id("call"))}
            data-testid={id("call")}
            className="ww-builder-field"
            aria-label="The action"
            placeholder="choose an action…"
            showSearch={BY_WORDS}
            disabled={bindingsLocked}
            {...(reaction.callChoice === undefined ? {} : { value: reaction.callChoice })}
            onChange={(value: string) => setReaction(name, index, "call", value)}
            options={actionChoices(event)}
          />
        ) : (
          <>
            <label htmlFor={elementId(id("set"))}>at</label>
            <Input
              id={elementId(id("set"))}
              data-testid={id("set")}
              className="ww-builder-field-narrow ww-builder-mono"
              placeholder="page.data"
              disabled={bindingsLocked}
              value={reaction.set}
              onChange={(change) => setReaction(name, index, "set", change.target.value)}
            />
            <label htmlFor={elementId(id("from"))}>to its</label>
            {event.fromChoices ? (
              <Select
                id={elementId(id("from"))}
                data-testid={id("from")}
                className="ww-builder-field-narrow"
                disabled={bindingsLocked}
                value={reaction.fromChoice}
                onChange={(value: string) => chooseFrom(name, index, value)}
                options={partChoices(event.fromChoices)}
              />
            ) : (
              <Input
                id={elementId(id("from"))}
                data-testid={id("from")}
                className="ww-builder-field-narrow ww-builder-mono"
                placeholder="part (optional)"
                disabled={bindingsLocked}
                value={reaction.from}
                onChange={(change) => setReaction(name, index, "from", change.target.value)}
              />
            )}
          </>
        )}
        <Button
          size="small"
          type="text"
          data-testid={id("remove")}
          aria-label={`${eventTitle(name)}: remove number ${index + 1}`}
          disabled={bindingsLocked}
          onClick={() => removeReaction(name, index)}
        >
          ×
        </Button>
      </div>
      <ActionParams {...props} />
    </Flex>
  );
}

/**
 * One event: what it does by itself — a controlled widget writes its value back, which follows the place of its input
 * and is shown, never edited —, its reactions in the order they run, and one more.
 */
function EventRows({ form, event, bindingsLocked }: EventProps) {
  const { name, writesBack, reactions } = event;
  return (
    <>
      {writesBack ? (
        <div className="ww-add-quiet" data-testid={reactionFieldId(name, "default")} data-path={writesBack.path}>
          {writesBack.path === "" ? (
            <>
              By itself it keeps {saidPart(writesBack.from)} where “{fieldTitle(writesBack.port)}” comes from — once
              that is set under Data it shows.
            </>
          ) : (
            <>
              By itself it sets <Typography.Text code>{writesBack.path}</Typography.Text> to{" "}
              {writesBack.from === undefined ? saidPart(undefined) : `its ${saidPart(writesBack.from)}`}.
            </>
          )}
        </div>
      ) : null}
      {reactions.length > 0 ? (
        <Flex vertical gap="small" component="ul" className="ww-builder-reactions">
          {reactions.map((reaction) => (
            <ReactionRow
              key={reaction.index}
              form={form}
              event={event}
              reaction={reaction}
              bindingsLocked={bindingsLocked}
            />
          ))}
        </Flex>
      ) : null}
      <div>
        <Button
          size="small"
          data-testid={reactionFieldId(name, "add")}
          disabled={bindingsLocked}
          onClick={() => form.addReaction(name)}
        >
          + then also…
        </Button>
      </div>
    </>
  );
}

/** All of them, each under the moment it happens at. */
export function EventFields({ form, bindingsLocked }: Omit<EventProps, "event">) {
  if (form.events.length === 0) {
    return (
      <span className="ww-add-quiet" data-testid="widget-events-empty">
        Nothing happens in this widget that something could follow.
      </span>
    );
  }
  return (
    <Flex vertical gap="middle" data-testid="widget-events" component="ul" className="ww-builder-reactions">
      {form.events.map((event) => {
        const said = plainDescription(event.description);
        return (
          <Flex vertical gap="small" component="li" key={event.name} data-testid="widget-event" data-event={event.name}>
            <div>
              <strong>
                <Named title={eventTitle(event.name)} needed={event.required} />
              </strong>
              {said === undefined ? null : <div className="ww-add-quiet">{said}</div>}
            </div>
            <EventRows form={form} event={event} bindingsLocked={bindingsLocked} />
          </Flex>
        );
      })}
    </Flex>
  );
}

/**
 * One event where only the first things are asked. As a `choice` it is a single question: which action to run — and what
 * that asks for. One that does something else already, or more, is shown as it is.
 */
export function FirstEventField({ form, event, bindingsLocked, choice }: EventProps & { choice: boolean }) {
  const elementId = useElementId();
  const { name, reactions } = event;
  const [only] = reactions;
  const title = <Named title={eventTitle(name)} needed={event.required} />;
  if (!choice) {
    return (
      <div className="ww-first-event">
        <strong>{title}</strong>
        <EventRows form={form} event={event} bindingsLocked={bindingsLocked} />
      </div>
    );
  }
  const id = reactionFieldId(name, "call");
  const chosen = only?.kind === "call" ? only.callChoice : undefined;
  return (
    <>
      <Form.Item
        htmlFor={elementId(id)}
        label={title}
        {...(event.required || chosen !== undefined ? {} : { extra: "Can also be set later." })}
      >
        <Select
          id={elementId(id)}
          data-testid={id}
          className="ww-builder-field"
          placeholder={event.required ? "choose an action…" : "Nothing yet"}
          allowClear
          showSearch={BY_WORDS}
          disabled={bindingsLocked}
          {...(chosen === undefined ? {} : { value: chosen })}
          onChange={(value: string | undefined) => form.chooseAction(name, 0, value)}
          options={actionChoices(event)}
        />
      </Form.Item>
      {only === undefined ? null : (
        <ActionParams form={form} event={event} reaction={only} bindingsLocked={bindingsLocked} />
      )}
    </>
  );
}
