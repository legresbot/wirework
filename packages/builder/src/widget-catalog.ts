/**
 * THE CATALOG AS ONE CHOOSES FROM IT (doc/ADR/0026-customization-ux.md "Adding a widget"): the few widgets most pages
 * are made of, the others in groups by what they are for, and — once something is typed — the best match first, for
 * Enter takes that one. The groups are names; the words for them are the UI's. Pure.
 */
import type { PaletteItem } from "./use-widget-palette";

export type CatalogGroupName = "text" | "tables" | "fields" | "boxes" | "actions" | "others";

export interface CatalogGroup {
  name: CatalogGroupName;
  items: readonly PaletteItem[];
}

export interface WidgetCatalog {
  often: readonly PaletteItem[];
  groups: readonly CatalogGroup[];
}

/** The kinds most pages are made of, in the order they are shown. */
const OFTEN = ["label", "button", "table", "card", "statistic", "alert"];

const GROUPS: readonly CatalogGroupName[] = ["text", "tables", "fields", "boxes", "actions", "others"];

/** The standard kinds that what they declare does not tell apart. */
const OF_KIND: ReadonlyMap<string, CatalogGroupName> = new Map([
  ...["steps", "result"].map((kind) => [kind, "text"] as const),
  ...["descriptions", "pagination", "list-position", "filter-bar"].map((kind) => [kind, "tables"] as const),
  ...["button", "menu", "breadcrumbs", "refresher"].map((kind) => [kind, "actions"] as const),
]);

/** What a widget is for: its kind says it, else what it declares — an application's own kinds have their place, too. */
function groupOf({ kind, definition }: PaletteItem): CatalogGroupName {
  // A widget of no kind promises nothing: it stands apart.
  if (definition.kind === undefined) return "others";
  if ((definition.contains ?? []).length > 0) return "boxes";
  const known = OF_KIND.get(kind);
  if (known !== undefined) return known;
  if (Object.hasOwn(definition.io.inputs, "rows")) return "tables";
  const isWritten = Object.values(definition.events as AnyEvents).some((event) => event.writesBack !== undefined);
  return isWritten ? "fields" : "text";
}
/** The registry keeps a definition without the names of its events: any of them is looked at here. */
type AnyEvents = Record<string, { writesBack?: string | undefined }>;

export function catalogOf(items: readonly PaletteItem[]): WidgetCatalog {
  return {
    often: OFTEN.flatMap((kind) => items.find((item) => item.kind === kind) ?? []),
    groups: GROUPS.map((name) => ({ name, items: items.filter((item) => groupOf(item) === name) })).filter(
      (group) => group.items.length > 0,
    ),
  };
}

const WORD_APART = 3;
/** An often used widget is ahead of one that is nearer by up to two steps: "text" means the label, not the text editor. */
const OFTEN_AHEAD = 2.5;

/** How far a widget is from what was typed: its name, a word of its name, then a word of what it does. */
function distance({ title, description = "", kind }: PaletteItem, typed: string): number {
  const name = title.toLowerCase();
  if (name === typed) return -WORD_APART;
  const words = (text: string) => text.toLowerCase().split(/[^\p{L}\p{N}]+/u);
  const apart = name.startsWith(typed)
    ? 0
    : words(name).some((word) => word.startsWith(typed))
      ? 1
      : words(description).some((word) => word.startsWith(typed))
        ? 2
        : WORD_APART;
  return OFTEN.includes(kind) ? apart - OFTEN_AHEAD : apart;
}

/** The widgets that match, the likeliest first; those equally likely as they were. */
export function bestFirst(items: readonly PaletteItem[], query: string): PaletteItem[] {
  const typed = query.trim().toLowerCase();
  return items
    .map((item) => ({ item, apart: typed === "" ? 0 : distance(item, typed) }))
    .sort((a, b) => a.apart - b.apart)
    .map(({ item }) => item);
}
