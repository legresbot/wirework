/**
 * "Save as a new version" while an edit is open (doc/ADR/0026-customization-ux.md): the copy keeps EVERYTHING the edit
 * holds — its layout and the ones inside its containers, the widgets that were added, what was set in a widget —, and
 * the view the edit was of stays as it is stored. A view alone is its layout (doc/ADR/0006-page-views.md); the rest is
 * the page's, and is written with it: also the page's other views, where the text of the whole page changed them
 * (doc/ADR/0033-page-structure-as-text.md).
 */
import {
  deletePath,
  getPath,
  isPlainObject,
  setPath,
  type PageViewModel,
  type WidgetUserViewModel,
} from "@wirework/schema";
import {
  foldViewCells,
  layoutsUnder,
  putPageTemplate,
  putUserPageTemplate,
  putUserViewCells,
  shownView,
} from "@wirework/engine";
import { layoutIn } from "./page-cells";
import { layersOf, overlayTargetOf, referencedModels, type EditContext } from "./page-edits";
import { sameContent } from "./same-content";
import type { EditableTrees } from "./use-commit";

/** Where a copy is made: a page and whose it is. */
type CopyContext = Pick<EditContext, "registry" | "layoutEngines" | "page" | "target" | "roles" | "migrations">;

/** The new view: its name, its layout, and what it holds for itself alone (the layouts inside its containers). */
export interface ViewCopy {
  name: string;
  template: PageViewModel;
  cells?: Record<string, WidgetUserViewModel> | undefined;
}

/** Whether the view shown has the cell a setting is kept for: a cell of the page, or — `card-1/button` — of a container on it. */
function shows(where: CopyContext, source: EditableTrees, key: string): boolean {
  const last = key.lastIndexOf("/");
  const has = (at: string | undefined, id: string | undefined) =>
    layoutIn({ ...where, at }, source)?.cells.some((cell) => cell.id === id) === true;
  return last === -1
    ? has(undefined, key)
    : has(undefined, key.split("/")[0]) && has(key.slice(0, last), key.slice(last + 1));
}

/**
 * Whether a copy of the SHARED page made from an edit changes the page everybody has, too: a widget's words and data are
 * every view's (doc/ADR/0006-page-views.md), so what was set in one of the page's widgets goes to all of them.
 */
export const reachesPage = (where: CopyContext, stored: EditableTrees, edited: EditableTrees): boolean =>
  [...referencedModels(where, stored)].some((model) => {
    const now = getPath(edited.viewModels, model);
    return now !== undefined && !sameContent(getPath(stored.viewModels, model), now);
  });

/** The layouts in what a widget is set to: a card's, each tab's. */
const layoutsInside = (details: unknown): unknown[] =>
  isPlainObject(details)
    ? Object.keys(details)
        .flatMap((setting) => layoutsUnder(setting, details))
        .filter(({ template }) => isPlainObject(template) && typeof template["engine"] === "string")
        .map(({ path, template }) => [path, template])
    : [];

/**
 * What a copy would NOT have for itself: what is inside a card is the card's, and with it every version's
 * (doc/ADR/0009-containers.md). `also`: it was changed beside what the copy keeps. `alone`: the shown version is as it
 * is stored, so that a copy of it and the version it is made from would be the same.
 */
export type SharedInside = "also" | "alone";

export function sharedInside(
  where: CopyContext,
  stored: EditableTrees,
  edited: EditableTrees,
): SharedInside | undefined {
  if (stored.viewModels === edited.viewModels) return undefined;
  const changed = [...referencedModels(where, stored)].some((model) => {
    const [was, is] = [getPath(stored.viewModels, model), getPath(edited.viewModels, model)];
    if (!isPlainObject(was) || !isPlainObject(is)) return false;
    return Object.keys({ ...was, ...is }).some(
      (name) => !sameContent(layoutsInside(was[name]), layoutsInside(is[name])),
    );
  });
  if (!changed) return undefined;
  /** What is the shown version's alone: its layout, and what a role's or a person's has inside its cards. */
  const versionIn = (source: EditableTrees) => {
    const at = { ...where, at: undefined };
    const layers = layersOf(at, source);
    const name = shownView(source.viewModels, layers, where.page);
    return [layoutIn(at, source)?.template, name === undefined ? {} : (foldViewCells(layers, where.page, name) ?? {})];
  };
  return sameContent(versionIn(stored), versionIn(edited)) ? "alone" : "also";
}

/** The views as an edit leaves them, but for the one it was of: that is as it is stored, or not there at all. */
function withStored<T>(of: string | undefined, stored: Record<string, T> = {}, edited: Record<string, T> = {}) {
  const views = Object.fromEntries(
    Object.entries({ ...stored, ...edited }).filter(([name]) => Object.hasOwn(edited, name) || name === of),
  );
  if (of === undefined) return views;
  const { [of]: _changed, ...others } = views;
  const was = Object.hasOwn(stored, of) ? stored[of] : undefined;
  return was === undefined ? others : { ...views, [of]: was };
}

/** A part of what is stored of a page: none, where there is nothing in it. */
const someOf = <K extends string, T>(key: K, held: Record<string, T>): Partial<Record<K, Record<string, T>>> =>
  (Object.keys(held).length === 0 ? {} : { [key]: held }) as Partial<Record<K, Record<string, T>>>;

/** The trees with the view added, made of what an edit shows: `stored` without the edit, `edited` with it. */
export function withCopy(
  where: CopyContext,
  stored: EditableTrees,
  edited: EditableTrees,
  copy: ViewCopy,
): EditableTrees {
  const { page } = where;
  const { name, template } = copy;
  const of = shownView(edited.viewModels, layersOf({ ...where, at: undefined }, edited), page);
  const overlay = overlayTargetOf(where.target, where.migrations);
  if (overlay === undefined) {
    // The shared page: the edit's widgets, and the ones it dropped that a view which stays still shows.
    const views = withStored(of, stored.viewModels.pages[page], edited.viewModels.pages[page]);
    const pages = { ...edited.viewModels.pages, [page]: views };
    const added = putPageTemplate({ ...edited.viewModels, pages }, page, name, template);
    const dropped = [...referencedModels(where, stored)].filter(
      (model) => getPath(edited.viewModels, model) === undefined && getPath(stored.viewModels, model) !== undefined,
    );
    const whole = dropped.reduce((next, model) => setPath(next, model, getPath(stored.viewModels, model)), added);
    const used = referencedModels(where, { ...stored, viewModels: whole });
    return {
      ...stored,
      viewModels: dropped.filter((model) => !used.has(model)).reduce((next, model) => deletePath(next, model), whole),
    };
  }
  const { cells: before = {}, ...was } = overlay.read(stored).pages?.[page] ?? {};
  const { cells: after, templates, viewCells, ...is } = overlay.read(edited).pages?.[page] ?? {};
  // What is set in a widget is every version's. A widget the edit took out of ITS view keeps it for the others.
  const taken = Object.entries(before).filter(([key]) => !shows(where, edited, key));
  const cells = { ...Object.fromEntries(taken), ...after };
  const held = {
    ...is,
    ...someOf("templates", withStored(of, was.templates, templates)),
    ...someOf("viewCells", withStored(of, was.viewCells, viewCells)),
    ...someOf("cells", cells),
  };
  return overlay.write(edited, (entry) => {
    const asStored = { ...entry, pages: { ...entry.pages, [page]: held } };
    return putUserViewCells(putUserPageTemplate(asStored, page, name, template), page, name, copy.cells);
  });
}
