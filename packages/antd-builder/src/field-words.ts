/**
 * WHAT A WIDGET'S FIELDS ARE CALLED (doc/ADR/0026-customization-ux.md "Adding a widget"). A contract names its settings,
 * inputs and events for who writes a page as code — `rowKey`, "Store path holding the rows", "Fired on every click".
 * Who sets a widget up on the page reads the same things as words. The name behind them stays the field's test id
 * (ids.ts), and what the contract says about it is said whole, under the field.
 */
import {
  WHOLE_PAYLOAD,
  type CatalogGroupName,
  type Choice,
  type EventField,
  type ReactionKind,
  type WidgetStep,
  type WidgetStepName,
} from "@wirework/builder";

/** Where a contract says how a value is found, a person reads where it is. */
const plainPlaces = (text: string): string => text.replace(/\ba store path\b/g, "a place in the page's data");

const upFirst = (words: string): string => words.charAt(0).toUpperCase() + words.slice(1);

/** A name of the code as words: "rowKey" is "Row key", "row-selected" is "Row selected". */
export const fieldTitle = (name: string): string =>
  upFirst(
    name
      .replace(/([\p{Ll}\p{N}])(\p{Lu})/gu, "$1 $2")
      .replace(/[-_]+/g, " ")
      .toLowerCase()
      .trim(),
  );

/** When each of the standard events happens. */
const MOMENTS: ReadonlyMap<string, string> = new Map([
  ["clicked", "When it is pressed"],
  ["changed", "When it is changed"],
  ["incremented", "When it is counted up"],
  ["load", "When it appears"],
  ["refresh", "When it asks to refresh"],
  ["more", "When more rows are needed"],
  ["window", "When other rows are needed"],
  ["selected", "When something in it is picked"],
  ["chosen", "When an option is picked"],
  ["copied", "When the text is copied"],
  ["downloaded", "When the text is downloaded"],
  ["row-selected", "When a row is pressed"],
  ["row-selection-changed", "When other rows are ticked"],
  ["row-action", "When an action of a row is used"],
  ["link-clicked", "When a link in it is pressed"],
  ["filter-changed", "When a filter is changed"],
  ["sort-changed", "When the sorting is changed"],
  ["columns-changed", "When the columns are changed"],
  ["toolbar-action", "When a tool above it is used"],
  ["cells-copied", "When cells are copied"],
  ["rows-exported", "When the rows are exported"],
  ["position-changed", "When it is scrolled"],
]);

/** The event as a moment; an application's own keeps its name, in words. */
export const eventTitle = (name: string): string =>
  MOMENTS.get(name) ?? `When “${fieldTitle(name).toLowerCase()}” happens`;

/** What a contract says of a field, without the words that only say how it is wired. */
export function plainDescription(description: string | undefined): string | undefined {
  if (description === undefined) return undefined;
  const plain = plainPlaces(description)
    .replace(
      /^Store path whose value replaces the static ([\p{L} ]+)/u,
      "The $1 from the page's data, in place of the one typed",
    )
    .replace(/^Store path (?:holding|of|that is) /, "")
    .replace(/^Fired (?:once )?/, "")
    .replace(/(when|while) no [\p{L}-]+ input is bound/u, "$1 the page's data gives none")
    .trim();
  return plain === "" ? undefined : upFirst(plain);
}

/** What an action does, short enough for a line of a list: its description up to the first aside. */
export function actionTitle(name: string, description: string | undefined): string {
  const [first = ""] = (description ?? "").split(/: | \(| — |; |\. /);
  return first.trim() === "" ? fieldTitle(name.replaceAll("/", " ")) : upFirst(first.trim());
}

/* ---- the steps ---- */

export const STEP_TITLES: Record<WidgetStepName, string> = {
  first: "The basics",
  settings: "How it looks",
  inputs: "Data it shows",
  events: "What happens",
  conditions: "When it shows",
};

const counted = (count: number, one: string): string => `${count} ${one}${count === 1 ? "" : "s"}`;

/** How a step stands, in a word or two. */
export function stepState({ name, count, filled, unfinished }: WidgetStep): string {
  if (unfinished) return "something is needed";
  switch (name) {
    case "first":
      return "asked first";
    case "settings":
      return counted(count, "setting");
    case "inputs":
      return counted(count, "place");
    case "events":
      return filled === 0 ? "nothing yet" : `${filled} set`;
    case "conditions":
      return filled === 0 ? "always" : counted(filled, "condition");
  }
}

/* ---- the catalog ---- */

export const GROUP_TITLES: Record<CatalogGroupName, string> = {
  text: "Text and status",
  tables: "Tables and lists",
  fields: "Fields to fill in",
  boxes: "Boxes for other widgets",
  actions: "Buttons and ways to go",
  others: "Others",
};

/* ---- what a reaction does ---- */

const VERBS: Record<ReactionKind, string> = { set: "set a value", call: "run an action" };

export const verbChoices = (choices: readonly Choice<ReactionKind>[]): Choice<ReactionKind>[] =>
  choices.map((choice) => ({ ...choice, label: VERBS[choice.value] }));

/** The host's actions by what they do; the name the host gave each is its tip. */
export const actionChoices = ({ actions }: Pick<EventField, "actions">): (Choice & { title: string })[] =>
  actions.map(({ name, description }) => ({ value: name, label: actionTitle(name, description), title: name }));

/** What a widget says of an event, as a part of it: "value", "next offset" — or everything. */
export const saidPart = (from: string | undefined): string =>
  from === undefined || from === WHOLE_PAYLOAD ? "everything it says" : fieldTitle(from).toLowerCase();

export const partChoices = (choices: readonly Choice[]): Choice[] =>
  choices.map((choice) => ({ ...choice, label: saidPart(choice.value) }));

/** What a widget is, in a few words: the contract's own, without how it is wired. */
export function widgetBrief(description: string | undefined): string | undefined {
  const [first = ""] = (description ?? "").split(/; | — | \(/);
  const brief = plainPlaces(first.replace(/(?:the )?text at a store path/, "text from the page's data"))
    .replace(/ that emits .*$/, "")
    .replace(/\bthe store\b/, "the page's data")
    .replace(/ while its `.*$/, "")
    .trim();
  return brief === "" ? undefined : upFirst(brief);
}
