/**
 * Cells that COME to a layout, as pure functions beside the edits of page-edits.ts: a new widget, and one that was
 * taken out and comes back to where it was. Both are ops of the open session, so Save keeps them, Undo and Discard
 * drop them, and nobody else sees them before.
 *
 * HIDDEN is what the page has for whom it is edited and the shown layout leaves out. What the page has is read from
 * the layers below the target — the shared page and the roles —, never from the target's own copy: a person's view
 * arranges what the page gives them (doc/ADR/0019-security.md, finding 1; the engine's given.ts says what that is), so
 * a widget taken from the page since is not offered, and one brought back is not put there when the page has lost it
 * meanwhile. The roles are those the edit began with, until it is over (use-page-editing.ts): what only a role gives
 * can still be shown again and saved when the person lost the role meanwhile. The page shows it no more after that.
 */
import type {
  AnyLayoutEngine,
  CellBase,
  CellSize,
  PageViewModel,
  WidgetBindings,
  WidgetDefinition,
} from "@wirework/schema";
import {
  layoutsOf,
  locateLayoutAt,
  pageTemplates,
  resolveTemplate,
  shownView,
  updateWidgetTemplate,
  type TemplateResolution,
} from "@wirework/engine";
import { templateOf, type WidgetSettings } from "./form-drafts";
import { modelNamespaceOf, withEmptyLayouts } from "./naming";
import {
  chooseViewOp,
  givenHere,
  layersOf,
  pageOp,
  roleOf,
  type EditContext,
  type EditLocation,
  type Op,
} from "./page-edits";
import type { EditableTrees } from "./use-commit";

/* ---- a new widget ---- */

/** A widget as a builder places it: its cell and that one's room, the template that is everyone's, and the layouts it holds, by path. */
export interface NewWidget {
  cell: CellBase;
  size: CellSize;
  template: Record<string, unknown>;
  layouts: string[];
}

/** The room a cell asks for: twice the usual for a container, whose layout needs it, and for a widget that says so. */
const sizeOf = (definition: WidgetDefinition | undefined, holdsLayout: boolean): CellSize =>
  holdsLayout ? "tall" : (definition?.cellSize ?? "default");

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
  const layouts = definition ? layoutsOf(definition, template).map((held) => held.path) : [];
  return {
    cell: { id, widget, model: `${modelNamespaceOf(naming)}.${id}`, template: naming.widgetTemplate },
    size: sizeOf(definition, layouts.length > 0),
    template,
    layouts,
  };
}

/** The new widget placed: its cell appended to the shown layout, its template under the builder's group. A layout that is gone takes neither. */
export const placeWidgetOp = (ctx: EditContext, { cell, size, template }: NewWidget): Op => {
  const place = pageOp(ctx, (engine, shown) => engine.appendCell(shown, cell, size));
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
 * what a person knows it by; the present ones for a cell that was hidden before. `after` is the cell it follows in the
 * layout that has it, shown or hidden itself: undefined for the first one.
 */
export type HiddenCell = CellBase & { seen: EditableTrees; after?: string | undefined };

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
const holds = (layout: Layout | undefined, cell: CellBase): boolean =>
  layout?.cells.some((other) => identity(other) === identity(cell)) === true;

/** A location, and the widgets there are: what a container holds by default is in their schemas. */
type Place = EditLocation & Pick<EditContext, "registry">;

/**
 * Whether the page gives the target a cell at the location, in the template it names: a person is held to it, whoever
 * edits for others is not. While nobody knows the person's roles, what one of the roles would give is not lost to them.
 */
function givesAt(where: Place, source: EditableTrees): (cell: CellBase) => boolean {
  const given = givenHere(where, source);
  return (cell) => given === undefined || given.shows(cell, cell.template) || given.awaits(cell);
}

/**
 * What the shown layout leaves out though the page has it, in the page's order — and what the session took out
 * (`states`: the trees before it and after each change), which another view of the page may have. Nothing on the
 * shared page: there a cell is removed, not hidden.
 */
export function hiddenCells(where: Place, states: readonly EditableTrees[]): HiddenCell[] {
  const shown = states.at(-1);
  const layout = shown === undefined ? undefined : layoutIn(where, shown);
  if (shown === undefined || layout === undefined || where.target === "base") return [];
  const gives = givesAt(where, shown);
  const known = new Set(layout.cells.map((cell) => cell.id));
  const past = states.map((state) => ({ state, layout: layoutIn(where, state) }));
  const lastSeen = [...past].reverse();
  return [layoutIn(below(where), shown), ...past.map((step) => step.layout)]
    .flatMap((candidate) => (candidate?.cells ?? []).map((cell, index, all) => ({ cell, ahead: all.slice(0, index) })))
    .filter(({ cell }) => !known.has(cell.id) && gives(cell) && known.add(cell.id))
    .map(({ cell, ahead }) => ({
      id: cell.id,
      widget: cell.widget,
      model: cell.model,
      template: cell.template,
      seen: lastSeen.find((step) => holds(step.layout, cell))?.state ?? shown,
      after: ahead.reverse().find((other) => known.has(other.id))?.id,
    }));
}

/**
 * The cells that can be hidden and shown again later, by id: those of the page below the target. One that only the
 * target's own layout has — a widget added for a role, a prebuilt view's that the page's first view has not — is
 * nobody's to offer once it is out and saved. One that is out ALREADY is not gone while another version of the page
 * has it: with that one chosen it is there. One that waits for the person's roles is not gone either: nobody knows yet.
 * On the shared page there is nothing below.
 */
export function lastingCells(where: Place, source: EditableTrees): ReadonlySet<string> {
  if (where.target === "base") return new Set();
  const cells = layoutIn(where, source)?.cells ?? [];
  const given = givenHere(where, source);
  const waiting = cells.filter((cell) => given?.awaits(cell) === true);
  const versions = Object.keys(pageTemplates(source.viewModels, layersOf(where, source), where.page) ?? {});
  const elsewhere = versions
    .flatMap((name) => layoutIn(where, chooseViewOp(where, name)(source))?.cells ?? [])
    .filter((other) => cells.every((cell) => cell.id !== other.id));
  const lasting = [...(layoutIn(below(where), source)?.cells ?? []), ...waiting, ...elsewhere];
  return new Set(lasting.map((cell) => cell.id));
}

/**
 * Where a hidden cell stood: the session's last layout that has it together with every cell shown now — in a later
 * one, from which another cell was gone, the gap of that one is closed —, else the last that has it at all, else the
 * page's own, for one that was hidden and saved. Undefined when none has it.
 */
export function placeOf(
  where: EditLocation,
  states: readonly EditableTrees[],
  cell: CellBase,
): PageViewModel | undefined {
  const shown = states.at(-1);
  if (shown === undefined) return undefined;
  const now = layoutIn(where, shown)?.cells ?? [];
  const having = [...states]
    .reverse()
    .map((state) => layoutIn(where, state))
    .filter((layout) => holds(layout, cell));
  const whole = having.find((layout) => now.every((other) => layout?.cells.some(({ id }) => id === other.id)));
  const page = layoutIn(below(where), shown);
  return (whole ?? having[0] ?? (holds(page, cell) ? page : undefined))?.template;
}

/**
 * A hidden cell shown again in its old place and size. Other cells of `like` that are not shown are hidden, too, and
 * leave it first: when nothing else changed since, what is left is the layout, in every engine; else the engine makes
 * room for the cell (`placeCell`), and an engine that cannot — or another one, chosen meanwhile — appends it.
 */
export const restoreCellOp = (ctx: EditContext, hidden: CellBase, like: PageViewModel | undefined): Op => {
  const { id, widget, model, template } = hidden;
  const cell: CellBase = { id, widget, model, template };
  const definition = ctx.registry.get(cell.widget);
  const holdsLayout = (definition?.contains ?? []).length > 0;
  const restore = pageOp(ctx, (engine, shown) => {
    const ids = new Set(engine.cells(shown).map((other) => other.id));
    if (ids.has(id)) return shown;
    if (like !== undefined && like.engine === engine.name) {
      const place = engine
        .cells(like)
        .filter((other) => other.id !== id && !ids.has(other.id))
        .reduce<PageViewModel>((left, other) => engine.removeCell(left, other.id), like);
      if (JSON.stringify(engine.removeCell(place, id)) === JSON.stringify(shown)) return place;
      if (engine.placeCell !== undefined) return engine.placeCell(shown, id, place);
    }
    return engine.appendCell(shown, cell, sizeOf(definition, holdsLayout));
  });
  return (source) => (givesAt(ctx, source)(cell) ? restore(source) : source);
};
