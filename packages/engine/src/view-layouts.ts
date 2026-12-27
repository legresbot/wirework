/**
 * What ONE VIEW of a page holds beside the page's layout, as it TRAVELS
 * (doc/ADR/0006-page-views.md, "The file"): the layouts INSIDE its
 * containers — a card's content, a tab's — and nothing else. A view's own
 * cell entries (`viewCells.<view>`) are narrowed to that before they go into
 * a file, and again when a file comes back: the file is somebody else's
 * (doc/ADR/0019-security.md), and a view is a layout — it chooses no widget
 * template and carries no other setting. A layout ARRANGES: every cell of it,
 * on the page and inside a container, is one the page has at that place
 * (given.ts) — a file that brings a cell of its own names it here.
 *
 * Pure: the entries come back narrowed, with what was left out, what an
 * engine refuses and what the page does not have said beside them. Whether
 * that is a refusal is the caller's: a file read is refused, a file written
 * simply leaves it out.
 */
import {
  setPath,
  type AnyWidgetDefinition,
  type CellBase,
  type PageViewModel,
  type ViewModels,
  type WidgetUserViewModel,
} from "@wirework/schema";
import { givenAt } from "./given";
import type { ContainerPlace, Overlays } from "./layers";
import { resolveTemplate, type LayoutEngineRegistry } from "./layout-engines";
import { chainSteps, innerCellKey, layoutsOf, locateLayoutAt, MAX_LAYOUT_DEPTH } from "./nesting";
import type { WidgetRegistry } from "./registry";

export interface ViewLayoutsInput {
  registry: WidgetRegistry;
  layoutEngines: LayoutEngineRegistry;
  viewModels: ViewModels;
  /** The layers the view is read through, under what it holds for itself: the roles' entries, then the user's. */
  overlays: Overlays;
  page: string;
  /** The roles whose cells are the page's as much as the shared ones: what a file's cells are held to. Absent: the shared ones alone. */
  roles?: readonly string[] | undefined;
}

export interface ViewLayouts {
  /** The layouts inside the view's containers, by the container's overlay key (`card-1`, `card-1/card-2`); undefined when it holds none. */
  cells: Record<string, WidgetUserViewModel> | undefined;
  /** What the entries held that is NO layout inside a container, each at its place (`card-1: view`) — left out. */
  beside: readonly string[];
  /** The layouts their engines refuse, each at its place — kept as they were given. */
  problems: readonly string[];
  /** The cells of the view the page does not have at their place, or does not show in the template they name or hold a layout for — by their overlay keys (`label`, `card-1/button`). */
  foreign: readonly string[];
}

/** The one view the walk reads the page as. */
const VIEW = "view";

/** One entry narrowed: what is kept of it, what was left out, what an engine refuses, what the page does not have. */
interface Narrowed {
  kept: WidgetUserViewModel | undefined;
  beside: string[];
  problems: string[];
  foreign: string[];
}

/** Where a layout is held: the container, and the path in its view model. */
type Inside = Omit<ContainerPlace, "page">;

/** The cells of a layout the page does not have there, by their keys: `inside` a container, or on the page. */
type ForeignCells = (cells: readonly CellBase[], inside?: Inside) => string[];

/** A cell entry narrowed to the layouts its container holds, each as its engine validated it. */
function narrowed(
  layoutEngines: LayoutEngineRegistry,
  key: string,
  entry: WidgetUserViewModel,
  { widget, model }: CellBase,
  definition: AnyWidgetDefinition | undefined,
  foreignCells: ForeignCells,
): Narrowed {
  const contains = definition?.contains ?? [];
  const beside = entry.view === undefined ? [] : [`${key}: view`];
  const problems: string[] = [];
  const foreign: string[] = [];
  const settings = Object.entries(entry.settings ?? {}).flatMap(([name, held]) => {
    const layouts = Object.entries(held).filter(([setting]) => contains.includes(setting));
    beside.push(
      ...Object.keys(held)
        .filter((setting) => !contains.includes(setting))
        .map((setting) => `${key}: settings.${name}.${setting}`),
    );
    if (definition === undefined || layouts.length === 0) return [];
    let checked: Record<string, unknown> = Object.fromEntries(layouts);
    for (const { path, template } of layoutsOf(definition, checked)) {
      const resolved = resolveTemplate(layoutEngines, template);
      if (resolved.problem === undefined) {
        checked = setPath(checked, path, resolved.template);
        foreign.push(...foreignCells(resolved.cells, { key, widget, model, template: name, layoutPath: path }));
      } else problems.push(`${key}: ${path}: ${resolved.problem}`);
    }
    return [[name, checked] as const];
  });
  const kept = settings.length === 0 ? undefined : { settings: Object.fromEntries(settings) };
  return { kept, beside, problems, foreign };
}

/**
 * A view's own cell entries narrowed to the LAYOUTS INSIDE ITS CONTAINERS.
 * `template` is the view's layout of the page; an entry is read by its key —
 * the chain of containers down to the cell (`card-1`, `card-1/card-2`,
 * `tabs-1/tabs.0.content/card-2`) —, found in the layout that chain leads to
 * as the view shows it, and kept only for what its widget's definition says
 * holds a layout (`contains`). An entry whose key names no cell of the view
 * (a container since removed, a page that differs) is dropped: nobody would
 * read it.
 */
export function viewLayoutCells(
  { registry, layoutEngines, viewModels, overlays, page, roles = [] }: ViewLayoutsInput,
  template: PageViewModel,
  cells: Record<string, WidgetUserViewModel> | undefined,
): ViewLayouts {
  const foreignCells: ForeignCells = (found, inside) => {
    if (found.length === 0) return [];
    const place = inside === undefined ? { roles } : { roles, inside: { ...inside, page } };
    const given = givenAt({ viewModels, layoutEngines, registry, page }, place);
    return found
      .filter((cell) => !given.shows(cell, cell.template))
      .map((cell) => (inside === undefined ? cell.id : innerCellKey(inside.key, inside.layoutPath, cell.id)));
  };
  const outside = foreignCells(resolveTemplate(layoutEngines, template).cells ?? []);
  if (cells === undefined) return { cells: undefined, beside: [], problems: [], foreign: outside };
  // The view ALONE: its layout as the page's one template, read through the layers' cells and — last — its own.
  const only: ViewModels = { ...viewModels, pages: { [page]: { [VIEW]: template } } };
  const layers: Overlays = [...overlays.map((overlay) => overlay.pages?.[page]?.cells ?? {}), cells].map((held) => ({
    pages: { [page]: { cells: held } },
  }));
  /** The cell an entry is of, and the container whose layout holds it. */
  const cellAt = (key: string): { cell: CellBase | undefined; inside?: Inside } => {
    if (chainSteps(key).length > MAX_LAYOUT_DEPTH) return { cell: undefined };
    const cut = key.lastIndexOf("/");
    const located = cut < 0 ? undefined : locateLayoutAt(layoutEngines, only, layers, page, key.slice(0, cut));
    const resolved = resolveTemplate(layoutEngines, cut < 0 ? template : located?.template);
    const cell = resolved.cells?.find(({ id }) => id === key.slice(cut + 1));
    if (located === undefined) return { cell };
    const { container, holder } = located;
    return { cell, inside: { ...container, layoutPath: [holder.setting, ...holder.within].join(".") } };
  };
  const read = Object.entries(cells).flatMap(([key, entry]) => {
    const { cell, inside } = cellAt(key);
    if (cell === undefined) return [];
    const taken = narrowed(layoutEngines, key, entry, cell, registry.get(cell.widget), foreignCells);
    // A layout for another template than the view names: the page must show the container in that one too.
    const others = Object.keys(taken.kept?.settings ?? {}).filter((name) => name !== cell.template);
    const unseen = foreignCells(
      others.map((name) => ({ ...cell, template: name })),
      inside,
    );
    return [{ key, ...taken, foreign: [...taken.foreign, ...unseen] }];
  });
  const kept = read.flatMap(({ key, kept: entry }) => (entry === undefined ? [] : [[key, entry] as const]));
  return {
    cells: kept.length === 0 ? undefined : Object.fromEntries(kept),
    beside: read.flatMap((entry) => entry.beside),
    problems: read.flatMap((entry) => entry.problems),
    foreign: [...outside, ...read.flatMap((entry) => entry.foreign)],
  };
}
