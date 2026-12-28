/**
 * What could be written at a place of the whole page's text (doc/ADR/0033-page-structure-as-text.md): the kinds of
 * widgets, a widget's settings with their choices, what it can read and what can happen in it, the actions with what
 * they are given, the checks of a condition, and the paths of the page's data. All of it is read from the application's
 * catalog and its store: nothing is offered that is not there.
 *
 * What is only for one page is offered with a word on that, not left out: the text's own check says whether it may be
 * here. Pure.
 */
import { compatibleStorePaths, type CatalogEvent, type CatalogField } from "@wirework/engine";
import { isPlainObject, storePathSchema, type ReadableStore } from "@wirework/schema";
import type { Suggestion, TextPath, TextPlaces } from "@wirework/text-editor/components";
import { filled } from "./customize-texts";
import { spotOf, valueAt } from "./page-spot";
import { PAGE_EVENTS, sentence, valueWords, type KnownParts } from "./page-words";
import type { ReadPage } from "./read-page";
import type { StructureLabels } from "./structure-texts";
import { widgetTitle } from "./widget-words";

export interface SuggestionInput {
  page: ReadPage;
  known: KnownParts;
  store: ReadableStore | undefined;
  labels: StructureLabels;
}

type Written = Parameters<NonNullable<TextPlaces["suggest"]>>[0];

/** The first sentence: beside what is offered there is one line. */
const short = (said: string | undefined): string | undefined =>
  sentence(said)?.replace(/^(.*?[.!?])\s+[A-Z].*$/s, "$1");
const offer = (value: Suggestion["value"], says?: string): Suggestion =>
  says === undefined || says === "" ? { value } : { value, says };
const named = (all: readonly { name: string; description?: string; scope?: string }[], labels: StructureLabels) =>
  all.map(({ name, description, scope }) =>
    offer(name, [scope && filled(labels.onlyFor, { scope }), short(description)].filter(Boolean).join(" ")),
  );

const YES_OR_NO: readonly Suggestion[] = [offer(true), offer(false)];
/** The choices of a setting, or of what an action is given. */
const choices = (field: CatalogField | undefined): readonly Suggestion[] | undefined =>
  field?.options !== undefined
    ? field.options.map((option) => offer(option))
    : field?.kind === "boolean"
      ? YES_OR_NO
      : undefined;

/** Paths with what stands there now. One that is being typed is none yet, and the store has no answer for it. */
const offeredPaths = (paths: readonly string[], { store, labels }: SuggestionInput): Suggestion[] =>
  paths
    .filter((path) => storePathSchema.safeParse(path).success)
    .map((path) => offer(path, store && valueWords(store.get(path), labels)));

/** Where the page's data is; what is in a list has no path anybody would write. */
function dataPaths(input: SuggestionInput): Suggestion[] {
  if (input.store === undefined) return [];
  const paths = compatibleStorePaths(input.store, { parse: (value) => value });
  return offeredPaths(
    paths.filter((path) => !/\.\d+(\.|$)/.test(path)),
    input,
  );
}

/** What the page's widgets read: something that is written elsewhere, nobody sees. */
function readPaths(input: SuggestionInput): Suggestion[] {
  const paths = input.page.widgets.flatMap(({ details }) => {
    const inputs = details?.["inputs"];
    return isPlainObject(inputs)
      ? Object.values(inputs).filter((path): path is string => typeof path === "string")
      : [];
  });
  return offeredPaths([...new Set(paths)].sort(), input);
}

/* ---- keys ---- */

/** In one step of what happens on an event. */
function stepKeys(step: unknown, labels: StructureLabels): Suggestion[] {
  const held = isPlainObject(step) ? step : {};
  const [call, set] = [offer("call", labels.callIs), offer("set", labels.writesAt)];
  if ("call" in held) return [call, offer("with", short(labels.takes))];
  if ("set" in held) return [set, offer("from", short(labels.writesFrom)), offer("value", labels.writesValue)];
  return [call, set];
}

const checkKeys = (labels: StructureLabels, inAny: boolean): Suggestion[] => [
  offer("path", labels.conditionPath),
  offer("is", labels.conditionIs),
  offer("to", labels.conditionTo),
  offer("not", labels.conditionNot),
  ...(inAny ? [] : [offer("any", labels.conditionAny), offer("expression", labels.conditionWords)]),
];

/** What can be on in `on`, or in a part of it: `way` leads there. */
function onKeys(on: unknown, way: TextPath, events: readonly CatalogEvent[], input: SuggestionInput) {
  const [event, index, key, ...deeper] = way;
  const { labels, known } = input;
  if (event === undefined) return named(events, labels);
  if (index === undefined) return undefined;
  const step = valueAt(on, [event, index]);
  if (key === undefined) return stepKeys(step, labels);
  if (key !== "with" || deeper.length > 0) return undefined;
  const action = known.actions.find(({ name }) => name === valueAt(step, ["call"]));
  return action === undefined ? undefined : named(action.params, labels);
}

function keysAt(at: TextPath, input: SuggestionInput): Suggestion[] | undefined {
  const { page, known, labels } = input;
  const { widget, details } = spotOf(page, at);
  if (widget === undefined)
    return at[0] === "on" ? onKeys(page.value["on"], at.slice(1), PAGE_EVENTS, input) : undefined;
  const kind = known.widgets.find(({ type }) => type === widget.cell.widget);
  if (details === undefined || kind === undefined) return undefined;
  const [field, ...rest] = details.way;
  if (field === undefined)
    return [
      ...named(kind.settings, labels),
      ...(details.settingsOnly
        ? []
        : [
            ...(kind.inputs.length === 0 ? [] : [offer("inputs", short(labels.canRead))]),
            ...(kind.events.length === 0 ? [] : [offer("on", short(labels.canHappen))]),
            offer("when", labels.condition),
            offer("appear", filled(labels.appears, { names: known.appearances.map(({ name }) => name).join(", ") })),
            offer(
              "disappear",
              filled(labels.disappears, { names: known.appearances.map(({ name }) => name).join(", ") }),
            ),
          ]),
    ];
  if (details.settingsOnly) return undefined;
  if (field === "inputs") return rest.length === 0 ? named(kind.inputs, labels) : undefined;
  if (field === "on") return onKeys(valueAt(details.value, ["on"]), rest, kind.events, input);
  if (field === "when" && typeof rest.at(-1) === "number") return checkKeys(labels, rest.includes("any"));
  return undefined;
}

/* ---- values ---- */

/** What can stand in `on`: `way` leads there. */
function onValues(on: unknown, way: TextPath, events: readonly CatalogEvent[], input: SuggestionInput) {
  const [event = "", index = 0, key, param, ...deeper] = way;
  const { labels, known } = input;
  if (key === "call") return named(known.actions, labels);
  if (key === "set") return readPaths(input);
  if (key === "from") return events.find(({ name }) => name === event)?.payload.map((name) => offer(name));
  if (key !== "with" || param === undefined || deeper.length > 0) return undefined;
  const action = known.actions.find(({ name }) => name === valueAt(on, [event, index, "call"]));
  return choices(action?.params.find(({ name }) => name === param));
}

function valuesAt(at: TextPath, input: SuggestionInput): readonly Suggestion[] | undefined {
  const { page, known, labels } = input;
  // One of a list of places, also one that is only being written and is no widget yet.
  if (at.at(-1) === "widget" && typeof at.at(-2) === "number")
    return known.widgets.map(({ type, scope }) =>
      offer(type, [widgetTitle(type), scope && filled(labels.onlyFor, { scope })].filter(Boolean).join(". ")),
    );
  const { widget, details } = spotOf(page, at);
  if (widget === undefined)
    return at[0] === "on" ? onValues(page.value["on"], at.slice(1), PAGE_EVENTS, input) : undefined;
  if (details === undefined) return undefined;
  const kind = known.widgets.find(({ type }) => type === widget.cell.widget);
  const [field, ...rest] = details.way;
  const last = rest.at(-1);
  if (!details.settingsOnly) {
    if (field === "inputs") return rest.length === 1 ? dataPaths(input) : undefined;
    if (field === "on") return onValues(valueAt(details.value, ["on"]), rest, kind?.events ?? [], input);
    if (field === "when") {
      if (last === "path") return dataPaths(input);
      if (last === "is") return named(known.predicates, labels);
      return last === "not" ? YES_OR_NO : undefined;
    }
    if (field === "appear" || field === "disappear") return named(known.appearances, labels);
  }
  return rest.length === 0 ? choices(kind?.settings.find(({ name }) => name === field)) : undefined;
}

/** What could be written where the caret is; undefined where nothing is known. */
export function suggestionsAt({ at, part, beside }: Written, input: SuggestionInput) {
  if (part === "value") return valuesAt(at, input);
  // A key that is there already is not offered a second time.
  return keysAt(at, input)?.filter(({ value }) => !beside.includes(String(value)));
}
