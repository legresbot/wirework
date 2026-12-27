/**
 * WHERE a place of the whole page's text is (doc/ADR/0033-page-structure-as-text.md): which widget it belongs to, and
 * which part of what that widget reads, does and is set to. The words about the caret (page-words.ts) and what is
 * offered while somebody types (page-suggestions.ts) both go by it.
 */
import { isPlainObject } from "@wirework/schema";
import type { TextPath } from "@wirework/text-editor/components";
import type { PlacedWidget, ReadPage } from "./read-page";

/** What a widget reads, does and is set to, and the way to a place in it. */
export interface DetailsSpot {
  name: string;
  value: unknown;
  way: TextPath;
  /** What a role says of a widget is settings alone: what it reads and does is the same for everybody. */
  settingsOnly: boolean;
}

export interface Spot {
  widget: PlacedWidget | undefined;
  /** The way from the widget's place — or from what a role says of it —, or from the text's beginning in none. */
  way: TextPath;
  details: DetailsSpot | undefined;
  /** The role whose part of the page it is in. */
  role: string | undefined;
}

export const startsWith = (path: TextPath, start: TextPath): boolean =>
  start.length <= path.length && start.every((step, index) => path[index] === step);

/** What the text says at a place; undefined where it says nothing. */
export function valueAt(value: unknown, path: TextPath): unknown {
  let held = value;
  for (const step of path) {
    if (Array.isArray(held) && typeof step === "number") held = held[step];
    else if (isPlainObject(held) && Object.hasOwn(held, step)) held = held[step];
    else return undefined;
  }
  return held;
}

/** The widget whose place is the innermost around a path. */
const around = (widgets: readonly PlacedWidget[], path: TextPath): PlacedWidget | undefined =>
  widgets
    .filter(({ at }) => startsWith(path, at))
    .reduce<PlacedWidget | undefined>(
      (inner, one) => (inner === undefined || one.at.length > inner.at.length ? one : inner),
      undefined,
    );

/** Where one of a widget's details begins, on the way from the widget — `templates.<name>`, a role's `settings.<name>`. */
function detailsAt(
  { value }: ReadPage,
  start: TextPath,
  way: TextPath,
  under: "templates" | "settings",
): DetailsSpot | undefined {
  const [held, name, ...rest] = way;
  if (held !== under || typeof name !== "string") return undefined;
  return { name, value: valueAt(value, [...start, held, name]), way: rest, settingsOnly: under === "settings" };
}

/** Under a role, by what a widget is told apart: its cell's id, for the whole page or for one version of it. */
const CELLS_OF_ROLE = { cells: 1, viewCells: 2 };

export function spotOf(page: ReadPage, path: TextPath): Spot {
  const [part, second, third] = path;
  const role = part === "roles" && typeof second === "string" ? second : undefined;
  const inner = around(page.widgets, path);
  if (inner !== undefined) {
    const way = path.slice(inner.at.length);
    return { widget: inner, way, role, details: detailsAt(page, inner.at, way, "templates") };
  }
  if (part === "widgets" && typeof second === "string") {
    const start = path.slice(0, 1);
    const [, name, ...rest] = path.slice(1);
    return {
      widget: page.widgets.find(({ cell }) => cell.model === second),
      way: path.slice(2),
      role,
      details:
        typeof name === "string"
          ? { name, value: valueAt(page.value, [...start, second, name]), way: rest, settingsOnly: false }
          : undefined,
    };
  }
  if (role !== undefined && (third === "cells" || third === "viewCells")) {
    const start = path.slice(0, 3 + CELLS_OF_ROLE[third]);
    const id = start.length === 3 + CELLS_OF_ROLE[third] ? start.at(-1) : undefined;
    const widget = page.widgets.find(({ cell }) => cell.id === id);
    const way = path.slice(start.length);
    if (widget !== undefined) return { widget, way, role, details: detailsAt(page, start, way, "settings") };
  }
  return { widget: undefined, way: path, role, details: undefined };
}
