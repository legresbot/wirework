/**
 * The id of a widget that was ADDED is chosen when it is added, and everything the edit does to it afterwards calls it
 * by that id. Somebody else may save a widget under the same id before this edit is saved: written over theirs, it
 * would take their widget's place on their page.
 *
 * So the edit keeps the id it has, and THEIRS goes by another name in the trees the changes are replayed on — one made
 * of its own id, so that what was done to it finds it whoever saves what next. In what is saved theirs has its id
 * again, and the added one a free one, in its cell, its template's place and the paths made of its id alike.
 */
import { isPlainObject } from "@wirework/schema";
import { widgetTemplates } from "@wirework/engine";
import { modelNamespaceOf, type BuilderNaming } from "./naming";
import type { EditableTrees } from "./use-commit";

/** A widget the edit added whose id is somebody else's by now: that id, and the free one it is saved under. */
export type TakenId = readonly [id: string, free: string];

/** What somebody else's widget is called while the edit is open. No builder gives such an id. */
const theirs = (id: string): string => `${id}-theirs`;

/** The ids a builder's widgets have in trees: the names of the templates in its group. */
export const placedIds = (naming: BuilderNaming, source: EditableTrees): string[] =>
  Object.keys(widgetTemplates(source.viewModels, modelNamespaceOf(naming)) ?? {});

/** The widgets the edit added whose id is somebody else's by now (`stored`: the ids in use), each with an id nobody has. */
export function takenMeanwhile(naming: BuilderNaming, added: readonly string[], stored: readonly string[]): TakenId[] {
  const inUse = [...stored, ...added];
  return added
    .filter((id) => stored.includes(id))
    .map((id) => {
      const free = naming.cellId(inUse);
      inUse.push(free);
      return [id, free];
    });
}

type Names = ReadonlyMap<string, string>;

/** An id, or a path with ids among its steps, with each step that has another name called by it. */
const named = (path: string, names: Names): string =>
  path
    .split(/([./])/)
    .map((step) => names.get(step) ?? step)
    .join("");

/** The trees with each name replaced, wherever one stands: as a key, an id, or a step of a path. */
function renamed(source: EditableTrees, names: Names): EditableTrees {
  if (names.size === 0) return source;
  const walked = (value: unknown): unknown => {
    if (typeof value === "string") return named(value, names);
    if (Array.isArray(value)) return value.map(walked);
    if (!isPlainObject(value)) return value;
    return Object.fromEntries(Object.entries(value).map(([key, held]) => [named(key, names), walked(held)]));
  };
  // Names are replaced and nothing else: what comes out has the shape of what went in.
  return walked(source) as EditableTrees;
}

const savedNames = (taken: readonly TakenId[]): Names =>
  new Map(taken.flatMap(([id, free]) => [[id, free] as const, [theirs(id), id] as const]));

/** The stored trees as the changes are replayed on them: an id the edit gave is its own there. */
export const asEdited = (stored: EditableTrees, taken: readonly TakenId[]): EditableTrees =>
  renamed(stored, new Map(taken.map(([id]) => [id, theirs(id)])));

/** The edited trees as they are saved: theirs under its id, the added one under the free one. */
export const asSaved = (edited: EditableTrees, taken: readonly TakenId[]): EditableTrees =>
  renamed(edited, savedNames(taken));

/** The id a cell of the edited page is saved under. */
export const idAsSaved = (cellId: string, taken: readonly TakenId[]): string => named(cellId, savedNames(taken));
