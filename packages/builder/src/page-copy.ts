/**
 * "Save as a new version" while an edit is open (doc/ADR/0026-customization-ux.md): the copy keeps EVERYTHING the edit
 * holds — its layout and the ones inside its containers, the widgets that were added, what was set in a widget —, and
 * the view the edit was of stays as it is stored. A view alone is its layout (doc/ADR/0006-page-views.md); the rest is
 * the page's, and is written with it: also the page's other views, where the text of the whole page changed them
 * (doc/ADR/0033-page-structure-as-text.md).
 */
import { deletePath, getPath, setPath, type PageViewModel, type WidgetUserViewModel } from "@wirework/schema";
import {
  layoutsOf,
  putPageTemplate,
  putUserPageTemplate,
  putUserViewCells,
  shownView,
  widgetTemplates,
} from "@wirework/engine";
import { layoutIn } from "./page-cells";
import { cellsOfPage, layersOf, overlayTargetOf, referencedModels, type EditContext } from "./page-edits";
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

/** The layouts inside the widgets that an edit leaves on the page: before it and after, with where each of them is. */
const layoutsInside = (
  where: Pick<EditContext, "registry" | "layoutEngines" | "page">,
  stored: EditableTrees,
  edited: EditableTrees,
) =>
  cellsOfPage(where, stored).flatMap(({ widget, model }) => {
    const definition = where.registry.get(widget);
    if (definition?.contains === undefined) return [];
    const held = (details: unknown) => layoutsOf(definition, details).filter((layout) => layout.template !== undefined);
    return Object.entries(widgetTemplates(stored.viewModels, model) ?? {}).flatMap(([name, was]) => {
      const now = widgetTemplates(edited.viewModels, model)?.[name];
      return now === undefined ? [] : [{ was: held(was), now: held(now) }];
    });
  });

/**
 * Whether an edit took a layout out of a widget that stays, or put another in its place: a tab taken away in the
 * widget's form. What a widget holds is every view's (doc/ADR/0009-containers.md), so the views that stay would lose it
 * with the new one. A widget that is gone itself takes nothing from them (`withCopy`).
 */
export const takesLayouts = (...edit: Parameters<typeof layoutsInside>): boolean =>
  layoutsInside(...edit).some(({ was, now }) =>
    was.some(({ path, template }) => !now.some((one) => one.path === path && sameContent(one.template, template))),
  );

/** … or whether it changed anything there, a new layout with the others: in the text of the whole page that is one change. */
export const changesLayouts = (...edit: Parameters<typeof layoutsInside>): boolean =>
  layoutsInside(...edit).some(({ was, now }) => !sameContent(was, now));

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
