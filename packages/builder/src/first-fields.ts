/**
 * WHAT A FORM ASKS FIRST (doc/ADR/0026-customization-ux.md "Adding a widget"): the one or two things that make a widget
 * useful, by the widget's own word (`WidgetDefinition.asksFirst`) — and whatever it cannot do without, said or not.
 * Where the page's data has taken a setting's place, the data is asked for: a text nobody sees is no question. Pure.
 */
import type { EventField } from "./form-drafts";
import type { WidgetFormState } from "./use-widget-form";

/** The names of what is asked first, by kind, each in the order it is asked. */
export interface FirstFields {
  settings: readonly string[];
  inputs: readonly string[];
  events: readonly string[];
  /** Of the events, those that are one question: which action to run. The others do something else already, or more. */
  choices: readonly string[];
}

/** The settings a widget's own words are in, for one that does not say what it asks first. */
const TELLING = ["title", "label", "text"];

const once = (names: readonly string[]): string[] => [...new Set(names)];
const namesOf = (declared: readonly { name: string }[]): string[] => declared.map(({ name }) => name);

/** Nothing happens on it yet, or one action of the host's: what a single choice can say. */
const isChoice = ({ writesBack, actions, reactions }: EventField): boolean =>
  writesBack === undefined &&
  actions.length > 0 &&
  reactions.length <= 1 &&
  reactions.every((reaction) => reaction.kind === "call" || !reaction.filled);

export function firstFieldsOf({
  definition,
  settings,
  fields,
  events,
  missing,
}: Pick<WidgetFormState, "definition" | "settings" | "fields" | "events" | "missing">): FirstFields {
  const known = namesOf(settings);
  const asks = definition?.asksFirst ?? {
    settings: TELLING.filter((name) => known.includes(name)).slice(0, 1),
    inputs: namesOf(fields.filter((field) => field.required)),
  };
  const lacks = (name: string) => missing.some((gap) => gap.name === name && ["setting", "items"].includes(gap.kind));
  // An input of the same name takes the setting's place on the page once it names data — not while it only might.
  const fromData = (name: string) =>
    !lacks(name) && fields.some((field) => field.name === name && !field.untouched && field.value.trim() !== "");
  const asked = once([...(asks.settings ?? []), ...namesOf(settings.filter((setting) => setting.required))]).filter(
    // A setting the form has no field for (a list written as JSON) cannot be asked.
    (name) => known.includes(name),
  );
  const happens = once([...(asks.events ?? []), ...namesOf(events.filter((event) => event.required))]);
  return {
    settings: asked.filter((name) => !fromData(name)),
    inputs: once([
      ...asked.filter(fromData),
      ...(asks.inputs ?? []),
      ...namesOf(fields.filter((field) => field.required && field.value.trim() === "")),
    ]),
    events: happens,
    choices: namesOf(events.filter((event) => happens.includes(event.name) && isChoice(event))),
  };
}
