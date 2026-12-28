/**
 * The words the add-widget card and the widget editor share (doc/ADR/0026-customization-ux.md "Adding a widget"):
 * a widget's name as a person reads it, and what the form still needs, said in the form's own section words.
 */
import { isPlainObject, storePathSchema } from "@wirework/schema";
import type { AddLock, FormGap, LayoutLevel } from "@wirework/builder";

/**
 * The class every confirmation toast carries: a toast only TELLS — it has no control of its own —, so it lets the
 * pointer through to whatever is under it (styles.css), never in the way of the next press or drag.
 */
export const TOAST = "ww-toast";

/**
 * A widget's name as a person reads it: its type without the library's prefix, dashes as spaces, the first letter
 * up — "antd-infinite-table" is "Infinite table", "status-badge" is "Status badge".
 */
export function widgetTitle(type: string): string {
  const words = type.replace(/^antd-/, "").replace(/-/g, " ");
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/** A placed widget as far as its name needs it: a cell of the page, or one the edit session keeps as hidden. */
export interface NamedCell {
  widget: string;
  viewModel?: unknown;
}

/** What calls a placed widget by a name: `cellTitle`, or a host's own. */
export type CellTitle = (id: string, cell: NamedCell) => string;

/** The settings a widget's own words are in, the most telling one first. */
const WORDS = ["title", "label", "text"] as const;

/**
 * A placed widget's name as a person knows it: what it says on the page — its title, label or text, or what the page's
 * data puts in its place, asked for with `read` (a store's `get`) —, else its id in words ("runs-table" is "Runs
 * table"). An id that is only a word and a number came from the builder: then the kind of widget says more, and
 * "custom-2" is "Infinite table 2".
 */
export function cellTitle(id: string, { widget, viewModel }: NamedCell, read?: (path: string) => unknown): string {
  const model = isPlainObject(viewModel) ? viewModel : {};
  const inputs = isPlainObject(model["inputs"]) ? model["inputs"] : {};
  const said = WORDS.flatMap((name) => {
    const path = Object.hasOwn(inputs, name) ? inputs[name] : undefined;
    if (typeof path !== "string") return [model[name]];
    // Data takes the setting's place — once there is some. Who gives no `read` cannot tell, and says neither.
    if (read === undefined) return [];
    // One that somebody is typing is no path yet: a store has no answer for it, and throws.
    return storePathSchema.safeParse(path).success ? [read(path), model[name]] : [model[name]];
  }).find((words): words is string => typeof words === "string" && words.trim() !== "");
  const number = /^[a-z0-9]+-(\d+)$/.exec(id)?.[1];
  return said ?? (number === undefined ? widgetTitle(id) : `${widgetTitle(widget)} ${number}`);
}

/**
 * What the inside of a widget is called: the widget's name, and which of its tabs or panels it is — "Preferences",
 * "Tabs: Runs". Undefined for the page itself, whose title is the host's (`usePageToolbar`'s `titleOf`).
 */
export function levelTitle({ cell, part }: LayoutLevel, title: CellTitle = cellTitle): string | undefined {
  if (cell === undefined) return undefined;
  const name = title(cell.key, cell);
  return part === undefined ? name : `${name}: ${part.label ?? String(part.number)}`;
}

/** Why a widget cannot be added now. */
export const DEFAULT_ADD_LOCK_TEXTS: Record<AddLock, string> = {
  permission: "Your permissions do not include changing pages.",
  editing: "Save or discard the layout you are editing to add widgets.",
  "user-view":
    "You see your own page — a new widget goes on the page everyone has. Choose “Everyone” under ⋯ → See the page as to add one.",
};

/** One thing still needed, in words that point at where to do it. */
export function gapText(gap: FormGap): string {
  switch (gap.kind) {
    case "setting":
      return `the setting “${gap.name}”`;
    case "items":
      return `named entries for “${gap.name}”`;
    case "input":
      return `where “${gap.name}” comes from (Data it reads)`;
    case "reaction":
      return `what happens on “${gap.name}”`;
    case "action":
      return `the details of the action called on “${gap.name}”`;
    case "condition":
      return "a condition that is not finished (Show when)";
  }
}

/** The whole line: "Still needed: the setting “text”, what happens on “refresh”." — undefined when nothing is. */
export const stillNeeded = (gaps: readonly FormGap[]): string | undefined =>
  gaps.length === 0 ? undefined : `Still needed: ${gaps.map(gapText).join(", ")}.`;
