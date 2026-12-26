/**
 * The id of a widget that was ADDED is chosen when it is added, and everything the edit does to it afterwards calls it
 * by that id. Somebody else may save a widget under the same id before this edit is saved: written over theirs, it
 * would take their widget's place on their page.
 *
 * So the edit keeps the id it has, and THEIRS goes by a free one while the edit is open: the two names are exchanged in
 * the trees the changes are replayed on, and exchanged back in what is saved — where theirs has its id again, and the
 * added one the free one, in its cell, its template's place and the paths made of its id alike.
 */
import { isPlainObject } from "@wirework/schema";
import { widgetTemplates } from "@wirework/engine";
import { modelNamespaceOf, type BuilderNaming } from "./naming";
import type { EditableTrees } from "./use-commit";

/** Two names that stand in each other's place. */
export type NamePair = readonly [added: string, free: string];

/** The ids a builder's widgets have in trees: the names of the templates in its group. */
export const placedIds = (naming: BuilderNaming, source: EditableTrees): string[] =>
  Object.keys(widgetTemplates(source.viewModels, modelNamespaceOf(naming)) ?? {});

/** For each widget the edit added whose id is somebody else's by now (`stored`: the ids in use), a name nobody has. */
export function takenMeanwhile(naming: BuilderNaming, added: readonly string[], stored: readonly string[]): NamePair[] {
  const inUse = [...stored, ...added];
  return added
    .filter((id) => stored.includes(id))
    .map((id) => {
      const free = naming.cellId(inUse);
      inUse.push(free);
      return [id, free];
    });
}

/** An id, or a path with ids among its steps, with each pair of names exchanged. */
export function exchangedId(path: string, pairs: readonly NamePair[]): string {
  const other = new Map(pairs.flatMap(([added, free]) => [[added, free] as const, [free, added] as const]));
  return path
    .split(/([./])/)
    .map((step) => other.get(step) ?? step)
    .join("");
}

/** The trees with each pair of names exchanged, wherever one stands: as a key, an id, or a step of a path. Done twice, nothing is done. */
export function exchanged(source: EditableTrees, pairs: readonly NamePair[]): EditableTrees {
  if (pairs.length === 0) return source;
  const renamed = (text: string): string => exchangedId(text, pairs);
  const walked = (value: unknown): unknown => {
    if (typeof value === "string") return renamed(value);
    if (Array.isArray(value)) return value.map(walked);
    if (!isPlainObject(value)) return value;
    return Object.fromEntries(Object.entries(value).map(([key, held]) => [renamed(key), walked(held)]));
  };
  // Names are exchanged and nothing else: what comes out has the shape of what went in.
  return walked(source) as EditableTrees;
}
