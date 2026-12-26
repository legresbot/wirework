/**
 * Cells that COME to a layout, as pure functions beside the edits of page-edits.ts: a new widget, and one that was
 * taken out and comes back to where it was. Both are ops of the open session, so Save keeps them, Undo and Discard
 * drop them, and nobody else sees them before.
 *
 * HIDDEN is what the page has for whom it is edited and the shown layout leaves out. What the page has is read from
 * the layers below the target — the shared page and the roles —, never from the target's own copy: a person's view
 * arranges what the page gives them (doc/ADR/0019-security.md, finding 1), so a widget taken from the page since is
 * not offered, and one brought back is not put there when the page has lost it meanwhile.
 */
import type { AnyLayoutEngine, CellBase, PageViewModel, WidgetBindings, WidgetUserViewModel } from "@wirework/schema";
import {
  layoutsOf,
  locateLayoutAt,
  pageTemplates,
  putUserCell,
  resolveTemplate,
  shownView,
  updateWidgetTemplate,
  type TemplateResolution,
} from "@wirework/engine";
import { templateOf, type WidgetSettings } from "./form-drafts";
import { modelNamespaceOf, withEmptyLayouts } from "./naming";
import {
  chained,
  layersOf,
  overlayTargetOf,
  pageOp,
  roleOf,
  type EditContext,
  type EditLocation,
  type Op,
} from "./page-edits";
import type { EditableTrees } from "./use-commit";

/* ---- a new widget ---- */

/** A widget as a builder places it: its cell, the template that is everyone's, and the layouts it holds, by path. */
export interface NewWidget {
  cell: CellBase;
  template: Record<string, unknown>;
  layouts: string[];
}

/** The widget somebody filled the form for, under the first free id: `taken` are the ids and template names in use. */
export function newWidget(
  { registry, naming }: Pick<EditContext, "registry" | "naming">,
  engine: AnyLayoutEngine,
  taken: readonly string[],
  widget: string,
  bindings: WidgetBindings,
  settings: WidgetSettings,
): NewWidget {
  const id = naming.cellId(taken);
  const definition = registry.get(widget);
  const template = withEmptyLayouts(definition, templateOf(bindings, settings), engine);
  return {
    cell: { id, widget, model: `${modelNamespaceOf(naming)}.${id}`, template: naming.widgetTemplate },
    template,
    layouts: definition ? layoutsOf(definition, template).map((held) => held.path) : [],
  };
}

/** The room a cell asks for: a container's layout needs twice the usual. */
export const sizeOf = (holdsLayout: boolean) => (holdsLayout ? ("tall" as const) : ("default" as const));

/** The new widget placed: its cell appended to the shown layout, its template under the builder's group. A layout that is gone takes neither. */
export const placeWidgetOp = (ctx: EditContext, { cell, template, layouts }: NewWidget): Op => {
  const place = pageOp(ctx, (engine, shown) => engine.appendCell(shown, cell, sizeOf(layouts.length > 0)));
  return (source) => {
    const placed = place(source);
    return placed === source
      ? source
      : { ...placed, viewModels: updateWidgetTemplate(placed.viewModels, cell.model, cell.template, () => template) };
  };
};

/* ---- a cell taken out, and back ---- */

/**
 * A cell the page has and the shown layout leaves out. `seen` are the session's last trees that show it, where it says
 * what a person knows it by — their own words too, which go with it when it is hidden —; the present ones for a cell
 * that was hidden before.
 */
export type HiddenCell = CellBase & { seen: EditableTrees };

type Layout = Extract<TemplateResolution, { problem?: undefined }>;

/** The shown layout at a location — its template validated, its cells —, as the trees given have it. */
export function layoutIn(where: EditLocation, source: EditableTrees): Layout | undefined {
  const { layoutEngines, page, at } = where;
  const layers = layersOf(where, source);
  const raw =
    at === undefined
      ? pageTemplates(source.viewModels, layers, page)?.[shownView(source.viewModels, layers, page) ?? ""]
      : locateLayoutAt(layoutEngines, source.viewModels, layers, page, at)?.template;
  const layout = resolveTemplate(layoutEngines, raw);
  return layout.problem === undefined ? layout : undefined;
}

/** The page without what the target itself changed: a person's page as their roles have it, a role's as the roles before it do. */
export const below = (where: EditLocation): EditLocation => ({
  ...where,
  target: "base",
  roles: where.target === "user" ? where.roles : where.roles?.filter((role) => role !== roleOf(where.target)),
});

const identity = ({ id, widget, model, template }: CellBase): string => JSON.stringify([id, widget, model, template]);
const sameCell = (a: CellBase, b: CellBase): boolean => identity(a) === identity(b);
const holds = (layout: Layout | undefined, cell: CellBase): boolean =>
  layout?.cells.some((other) => sameCell(other, cell)) === true;

/** Whether the page gives the target this cell at the location, in any view: a person is held to it, whoever edits for others is not. */
function gives(where: EditLocation, source: EditableTrees, cell: CellBase): boolean {
  if (where.target !== "user") return true;
  const page = below(where);
  const { layoutEngines, at } = page;
  const layers = layersOf(page, source);
  const layouts: unknown[] =
    at === undefined
      ? Object.values(pageTemplates(source.viewModels, layers, page.page) ?? {})
      : [locateLayoutAt(layoutEngines, source.viewModels, layers, page.page, at)?.template];
  return layouts.some((raw) => resolveTemplate(layoutEngines, raw).cells?.some((given) => sameCell(given, cell)));
}

/**
 * What the shown layout leaves out though the page has it, in the page's order — and what the session took out
 * (`states`: the trees before it and after each change), which another view of the page may have. Nothing on the
 * shared page: there a cell is removed, not hidden.
 */
export function hiddenCells(where: EditLocation, states: readonly EditableTrees[]): HiddenCell[] {
  const shown = states.at(-1);
  const layout = shown === undefined ? undefined : layoutIn(where, shown);
  if (shown === undefined || layout === undefined || where.target === "base") return [];
  const known = new Set(layout.cells.map((cell) => cell.id));
  const past = states.map((state) => ({ state, layout: layoutIn(where, state) }));
  const lastSeen = [...past].reverse();
  return [layoutIn(below(where), shown), ...past.map((step) => step.layout)]
    .flatMap((candidate) => candidate?.cells ?? [])
    .filter((cell) => !known.has(cell.id) && gives(where, shown, cell) && known.add(cell.id))
    .map((cell) => ({
      id: cell.id,
      widget: cell.widget,
      model: cell.model,
      template: cell.template,
      seen: lastSeen.find((step) => holds(step.layout, cell))?.state ?? shown,
    }));
}

/** Where a hidden cell stood: the layout that had it last, and what the target's own overlay held for it. */
interface Place {
  like: PageViewModel | undefined;
  held: WidgetUserViewModel | undefined;
}

/** The session's last state that shows the cell — else the page's own layout, for one that was hidden and saved. */
export function placeOf(where: EditLocation, states: readonly EditableTrees[], cell: CellBase): Place {
  const overlay = overlayTargetOf(where.target);
  for (const state of [...states].reverse()) {
    const layout = layoutIn(where, state);
    if (layout === undefined || !holds(layout, cell)) continue;
    return {
      like: layout.template,
      held: overlay?.read(state).pages?.[where.page]?.cells?.[chained(where.at, cell.id)],
    };
  }
  const shown = states.at(-1);
  const page = shown === undefined ? undefined : layoutIn(below(where), shown);
  return { like: holds(page, cell) ? page?.template : undefined, held: undefined };
}

/**
 * A hidden cell shown again: in its old place and size, with the settings the target had given it. When nothing else
 * changed since, the layout is `like` itself, in every engine; else the engine makes room for it (`placeCell`), and
 * an engine that cannot — or another one, chosen meanwhile — appends it.
 */
export const restoreCellOp = (ctx: EditContext, hidden: CellBase, { like, held }: Place): Op => {
  const { id, widget, model, template } = hidden;
  const cell: CellBase = { id, widget, model, template };
  const overlay = overlayTargetOf(ctx.target);
  const holdsLayout = (ctx.registry.get(cell.widget)?.contains ?? []).length > 0;
  const restore = pageOp(ctx, (engine, shown) => {
    if (engine.cells(shown).some((other) => other.id === cell.id)) return shown;
    if (like !== undefined && like.engine === engine.name) {
      if (JSON.stringify(engine.removeCell(like, cell.id)) === JSON.stringify(shown)) return like;
      if (engine.placeCell !== undefined) return engine.placeCell(shown, cell.id, like);
    }
    return engine.appendCell(shown, cell, sizeOf(holdsLayout));
  });
  return (source) => {
    if (!gives(ctx, source, cell)) return source;
    const restored = restore(source);
    return overlay === undefined || held === undefined
      ? restored
      : overlay.write(restored, (entry) => putUserCell(entry, ctx.page, chained(ctx.at, cell.id), held));
  };
};
