/**
 * What is said about the place the caret is in (doc/ADR/0033-page-structure-as-text.md): the widget in a sentence —
 * what it reads, what it does —, and what stands at the caret: a setting with its choices, an input, an event, an
 * action, a store path. What each of these is comes from the application's catalog, in the words of who made it; the
 * text's own grammar — where a widget stands, a condition, what a role sees — is said in `labels`.
 *
 * Pure. What stands at a store path is not looked up here: `stored` names the path.
 */
import { isPlainObject, pageEvents, whenSchema } from "@wirework/schema";
import {
  createPredicates,
  whenText,
  type Catalog,
  type CatalogAction,
  type CatalogEvent,
  type CatalogField,
  type CatalogWidget,
} from "@wirework/engine";
import type { TextPath } from "@wirework/text-editor/components";
import { filled, viewTitle } from "./customize-texts";
import { spotOf, valueAt, type DetailsSpot, type Spot } from "./page-spot";
import { nameOf, type NamingWords, type PlacedWidget, type ReadPage } from "./read-page";
import type { StructureLabels } from "./structure-texts";
import { widgetTitle } from "./widget-words";

export interface PlaceWords {
  /** What the caret is in: a widget by its name, a version, a role's part, the page. */
  title: string;
  /** The kind of widget. */
  kind?: string | undefined;
  says: string;
  /** What stands at the caret, by its name in the text. */
  part?: { name: string; says: string } | undefined;
  /** The store path at the caret. */
  stored?: string | undefined;
}

/** What is known of the application, where the host gives its catalog. */
export type KnownParts = Pick<Catalog, "widgets" | "actions" | "predicates" | "appearances">;
export const NOTHING_KNOWN: KnownParts = { widgets: [], actions: [], predicates: [], appearances: [] };

interface Words extends NamingWords {
  known: KnownParts;
}

/** What is told of the page's own events: the same shape as a widget's. */
export const PAGE_EVENTS: readonly CatalogEvent[] = Object.entries(pageEvents).map(([name, { description }]) => ({
  name,
  description,
  payload: ["page"],
  required: false,
}));

const listed = (names: readonly { name: string }[]): string => names.map(({ name }) => name).join(", ");
const sentences = (...said: (string | undefined)[]): string => said.filter(Boolean).join(" ");
/** As a sentence: what an author wrote need not begin with a capital, or end with a full stop. */
export function sentence(said: string | undefined): string | undefined {
  const words = said?.trim() ?? "";
  if (words === "") return undefined;
  return words.charAt(0).toUpperCase() + words.slice(1) + (/[.!?…)]$/.test(words) ? "" : ".");
}
const byName = <Named extends { name: string }>(all: readonly Named[], name: unknown): Named | undefined =>
  all.find((one) => one.name === name);

/* ---- a widget in a sentence ---- */

/** What each event does: "When clicked: runs reset-counter, then writes demo.last." */
function doesIn(on: unknown, labels: StructureLabels): string[] {
  if (!isPlainObject(on)) return [];
  return Object.entries(on).flatMap(([event, reactions]) => {
    const steps = (Array.isArray(reactions) ? reactions : []).flatMap((reaction: unknown) => {
      if (!isPlainObject(reaction)) return [];
      if (typeof reaction["call"] === "string") return [filled(labels.runs, { action: reaction["call"] })];
      if (typeof reaction["set"] === "string") return [filled(labels.writes, { path: reaction["set"] })];
      return [];
    });
    return steps.length === 0 ? [] : [filled(labels.whenEvent, { event, does: steps.join(labels.then) })];
  });
}

/** What it reads; and what of that it changes itself, by an event that writes back what somebody picked. */
function readsIn(details: Record<string, unknown>, kind: CatalogWidget | undefined, labels: StructureLabels): string[] {
  const inputs = isPlainObject(details["inputs"]) ? details["inputs"] : {};
  const back = new Set((kind?.events ?? []).map(({ writesBack }) => writesBack));
  const bound = Object.entries(inputs).filter((entry): entry is [string, string] => typeof entry[1] === "string");
  const paths = (changed: boolean) => [
    ...new Set(bound.filter(([port]) => back.has(port) === changed).map(([, path]) => path)),
  ];
  const [read, changed] = [paths(false), paths(true)];
  return [
    ...(read.length > 0 ? [filled(labels.reads, { paths: read.join(", ") })] : []),
    ...(changed.length > 0 ? [filled(labels.readsAndChanges, { paths: changed.join(", ") })] : []),
  ];
}

function conditionIn(when: unknown, { known, labels }: Words): string | undefined {
  const condition = whenSchema.safeParse(when);
  if (!condition.success) return undefined;
  const checks = createPredicates();
  for (const { name, description, phrase } of known.predicates)
    if (checks.get(name) === undefined) checks.register({ name, description, phrase, test: () => false });
  return filled(labels.shown, { condition: whenText(condition.data, checks) });
}

function widgetSays({ at, details }: PlacedWidget, page: ReadPage, words: Words, kind: CatalogWidget | undefined) {
  const { labels } = words;
  if (details === undefined) return labels.noDetails;
  // Those in it, and not those in a card in it.
  const within = page.widgets.filter((one) => one.at.length > at.length && at.every((step, i) => one.at[i] === step));
  const inside = within.filter((one) => !within.some((other) => other !== one && isAround(other.at, one.at))).length;
  const reads = readsIn(details, kind, labels);
  return sentences(
    ...(reads.length > 0 ? reads : inside > 0 ? [] : [labels.readsNothing]),
    inside > 0 ? filled(inside === 1 ? labels.holdsOne : labels.holdsMany, { count: String(inside) }) : undefined,
    ...doesIn(details["on"], labels),
    conditionIn(details["when"], words),
  );
}

const isAround = (outer: TextPath, inner: TextPath): boolean =>
  outer.length < inner.length && outer.every((step, index) => inner[index] === step);

/* ---- what stands at the caret ---- */

type Part = Pick<PlaceWords, "part" | "stored">;

/** What is said under a name of the text. */
const said = (name: string | number, says: string | undefined, stored?: unknown): Part => ({
  part: { name: String(name), says: says ?? "" },
  ...(typeof stored === "string" && stored !== "" ? { stored } : {}),
});

/** A setting, or a parameter of an action: what it is, what it takes, and what holds without it. */
function fieldSays(field: CatalogField, labels: StructureLabels): string {
  const { kind, description, options, defaultValue } = field;
  const what = sentence(description);
  const takes =
    options !== undefined
      ? filled(labels.oneOf, { names: options.join(", ") })
      : kind === "boolean"
        ? labels.trueOrFalse
        : what !== undefined
          ? undefined
          : { number: labels.aNumber, text: labels.aText }[kind as "number" | "text"];
  const value = defaultValue === undefined ? undefined : filled(labels.without, { value: shortly(defaultValue) });
  return sentences(what, takes, value);
}

const LONGEST = 40;
/** A value in one line, no longer than a line has room for; one that JSON has no words for by its kind. */
function shortly(value: unknown): string {
  let json: unknown;
  try {
    json = JSON.stringify(value);
  } catch {
    // It goes round in a circle, or is a number JSON does not have.
  }
  const words = typeof json === "string" ? json : typeof value;
  return words.length > LONGEST ? `${words.slice(0, LONGEST)}…` : words;
}

function actionSays(name: unknown, { known, labels }: Words): string {
  const action = byName(known.actions, name);
  if (action === undefined) return known.actions.length === 0 ? "" : filled(labels.noAction, { name: String(name) });
  return sentences(sentence(action.description), action.scope && filled(labels.onlyFor, { scope: action.scope }));
}

function givenSays(action: CatalogAction | undefined, param: string | number | undefined, labels: StructureLabels) {
  if (action === undefined) return "";
  if (param === undefined)
    return action.params.length === 0 ? labels.takesNothing : filled(labels.takes, { names: listed(action.params) });
  const field = byName(action.params, param);
  return field === undefined
    ? filled(labels.hasNo, { kind: action.name, name: String(param) })
    : fieldSays(field, labels);
}

/** In `on`: `way` leads from there. */
function reactionPart(on: unknown, way: TextPath, events: readonly CatalogEvent[] | undefined, words: Words): Part {
  const { labels, known } = words;
  const [event = "", index, key, param] = way;
  const told = byName(events ?? [], event);
  const reaction = index === undefined ? undefined : valueAt(on, [event, index]);
  const held = isPlainObject(reaction) ? reaction : {};
  switch (key) {
    case "call":
      return said("call", actionSays(held["call"], words));
    case "with":
      return said(param ?? "with", givenSays(byName(known.actions, held["call"]), param, labels));
    case "set":
      return said("set", labels.writesAt, held["set"]);
    case "from":
      return said("from", filled(labels.writesFrom, { names: (told?.payload ?? []).join(", ") }));
    case "value":
      return said("value", labels.writesValue);
    default:
      return said(event, sentence(told?.description));
  }
}

/** In `when`: `way` leads from there. */
function conditionPart(when: unknown, way: TextPath, words: Words): Part {
  const { labels, known } = words;
  const key = [...way].reverse().find((step) => typeof step === "string");
  const test = valueAt(when, way.slice(0, way.lastIndexOf(key ?? "")));
  const held = isPlainObject(test) ? test : {};
  switch (key) {
    case "path":
      return said("path", labels.conditionPath, held["path"]);
    case "is":
      return said("is", sentence(byName(known.predicates, held["is"])?.description));
    case "to":
      return said("to", labels.conditionTo);
    case "not":
      return said("not", labels.conditionNot);
    case "any":
      return said("any", labels.conditionAny);
    case "expression":
      return said("expression", labels.conditionWords);
    default:
      return said("when", conditionIn(when, words) ?? labels.condition);
  }
}

/** In what a widget reads, does and is set to. */
function detailsPart({ value, way }: DetailsSpot, kind: CatalogWidget | undefined, title: string, words: Words): Part {
  const { labels, known } = words;
  const [field, ...rest] = way;
  const [first] = rest;
  if (field === undefined) return {};
  const none = (name: string | number) =>
    said(name, kind === undefined ? "" : filled(labels.hasNo, { kind: title, name: String(name) }));
  if (field === "inputs") {
    const ports = kind?.inputs ?? [];
    if (first === undefined)
      return said(field, ports.length === 0 ? labels.canReadNothing : filled(labels.canRead, { names: listed(ports) }));
    const port = byName(ports, first);
    return port === undefined
      ? none(first)
      : said(first, sentence(port.description), valueAt(value, ["inputs", first]));
  }
  if (field === "on") {
    const events = kind?.events ?? [];
    if (first === undefined)
      return said(
        field,
        events.length === 0 ? labels.canHappenNothing : filled(labels.canHappen, { names: listed(events) }),
      );
    return byName(events, first) === undefined && kind !== undefined
      ? none(first)
      : reactionPart(valueAt(value, ["on"]), rest, kind?.events, words);
  }
  if (field === "when") return conditionPart(valueAt(value, ["when"]), rest, words);
  if (field === "appear" || field === "disappear") {
    const how = field === "appear" ? labels.appears : labels.disappears;
    return said(field, filled(how, { names: listed(known.appearances) }));
  }
  const setting = byName(kind?.settings ?? [], field);
  if (setting === undefined) return none(field);
  return said(
    field,
    sentences(fieldSays(setting, labels), kind?.contains.includes(String(field)) === true ? labels.inside : undefined),
  );
}

/** Where a widget stands, and which it is — or what a role says of it. */
function cellPart({ widget, way, role, details }: Spot, kind: CatalogWidget | undefined, words: Words): Part {
  const { labels, known } = words;
  const [key] = way;
  if (key === undefined) return {};
  if (key === "view" && role !== undefined) return said(key, labels.roleWidgetView);
  if (key === "settings" && role !== undefined) return said(details?.name ?? key, labels.roleWidgetSettings);
  if (key === "widget") {
    const type = widget?.cell.widget ?? "";
    if (kind === undefined) return said(key, known.widgets.length === 0 ? "" : filled(labels.noKind, { name: type }));
    return said(
      key,
      sentences(sentence(kind.description), kind.scope && filled(labels.onlyFor, { scope: kind.scope })),
    );
  }
  const says: Record<string, string> = {
    id: labels.cellId,
    model: labels.cellModel,
    template: labels.cellTemplate,
    templates: labels.cellDetails,
    x: labels.cellX,
    y: labels.cellY,
    w: labels.cellW,
    h: labels.cellH,
    classes: labels.cellClasses,
  };
  const about = Object.hasOwn(says, key) ? says[key] : undefined;
  return about === undefined ? {} : said(details?.name ?? key, about);
}

/* ---- what is not in a widget ---- */

function pageWords(way: TextPath, page: ReadPage, words: Words): PlaceWords {
  const { labels, texts: bar } = words;
  const [part, ...rest] = way;
  const thePage = { title: labels.thePage, says: labels.thePageIs };
  const version = (at: TextPath, role?: string): PlaceWords => {
    const name = String(at[0]);
    return {
      title: viewTitle(role === undefined ? { kind: "base", name } : { kind: "role", role, name }, bar),
      says: labels.versionIs,
      ...(at[1] === "engine" ? said("engine", labels.fixed) : {}),
    };
  };
  if (part === undefined) return thePage;
  if (part === "templates")
    return rest.length === 0 ? { ...thePage, ...said(part, labels.pageVersions) } : version(rest);
  if (part === "on") {
    const own = { ...thePage, says: sentences(...doesIn(page.value["on"], labels)) || labels.thePageIs };
    if (rest.length === 0) return { ...own, ...said(part, filled(labels.pageDoes, { names: listed(PAGE_EVENTS) })) };
    return { ...own, ...reactionPart(page.value["on"], rest, PAGE_EVENTS, words) };
  }
  if (part === "roles") {
    const [role, key, ...inner] = rest;
    if (role === undefined) return { ...thePage, ...said(part, labels.pageRoles) };
    if (key === "templates" && inner.length > 0) return version(inner, String(role));
    const says: Record<string, string> = {
      view: labels.roleSeesVersion,
      templates: labels.roleVersions,
      cells: labels.roleWidgets,
      viewCells: labels.roleWidgetsOfVersion,
    };
    const about = key !== undefined && Object.hasOwn(says, key) ? says[key] : undefined;
    return {
      title: filled(labels.roleSees, { role: String(role) }),
      says: labels.roleIs,
      ...(about === undefined || key === undefined ? {} : said(key, about)),
    };
  }
  if (part === "widgets") return { ...thePage, ...said(part, labels.detailsApart) };
  return { ...thePage, ...said(part, labels.fixed) };
}

/** What is said while the caret is at a place of the text. */
export function placeWords(page: ReadPage, at: TextPath, words: Words): PlaceWords {
  const spot = spotOf(page, at);
  const { widget, details } = spot;
  if (widget === undefined) return pageWords(at, page, words);
  const kind = words.known.widgets.find(({ type }) => type === widget.cell.widget);
  const title = widgetTitle(widget.cell.widget);
  const inDetails = details !== undefined && details.way.length > 0;
  return {
    title: nameOf(widget, words),
    kind: title,
    says: widgetSays(widget, page, words, kind),
    ...(inDetails ? detailsPart(details, kind, title, words) : cellPart(spot, kind, words)),
  };
}

/** A value of the store, said shortly: never all of a long list. */
export function valueWords(value: unknown, labels: StructureLabels): string {
  if (value === undefined) return labels.storedNothing;
  if (Array.isArray(value)) return filled(labels.storedList, { count: String(value.length) });
  const names = isPlainObject(value) ? Object.keys(value) : [];
  if (names.length === 0) return shortly(value);
  return filled(labels.storedObject, { names: names.slice(0, 4).join(", ") + (names.length > 4 ? ", …" : "") });
}

/** What stands at a store path now. */
export const storedWords = (path: string, value: unknown, labels: StructureLabels): string =>
  filled(labels.storedNow, { path, value: valueWords(value, labels) });
