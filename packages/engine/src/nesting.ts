/**
 * Layouts INSIDE widgets (doc/ADR/0009-containers.md): a container's template
 * holds a page template in one of its settings (`WidgetDefinition.contains`),
 * and the adapter, boot validation and the builder all need the same three
 * facts about it — which layouts a view model holds, how deep they may go,
 * and which part of the user overlay belongs to the cells inside.
 */
import {
  getPath,
  isPlainObject,
  setPath,
  type AnyWidgetDefinition,
  type CellBase,
  type PageUserViewModel,
  type UserViewModels,
  type ViewModels,
} from "@wirework/schema";
import { givenAt, layoutsUnder, type HeldLayout } from "./given";
import { foldSettings, innerCellKey, ownPlace, type Layer, type Overlays } from "./layers";
import { cellsOf, type LayoutEngineRegistry } from "./layout-engines";
import { deepMerge } from "./paths";
import type { WidgetRegistry } from "./registry";
import { pageTemplates, updateUserViewCellSettings } from "./trees";

/** How deep layouts may nest: a card in a card in a card in a card, and no further. */
export const MAX_LAYOUT_DEPTH = 4;

export type { HeldLayout } from "./given";
export { innerCellKey, layoutChain } from "./layers";

/**
 * The layouts a resolved view model holds, by the definition's `contains`:
 * a setting that is a layout, or a list of items each holding a `content`
 * layout (tabs, panels). An item without one holds nothing yet.
 */
export const layoutsOf = (definition: AnyWidgetDefinition, viewModel: unknown): HeldLayout[] =>
  (definition.contains ?? []).flatMap((setting) => layoutsUnder(setting, viewModel));

/** Which of a widget's layouts one is, where it holds a list of them: counted from 1, and what the page calls it. */
export interface LayoutPart {
  number: number;
  /** The label of the tab, of the panel. */
  label?: string;
}

/** The part of a widget the layout at `path` is ("tabs.0.content": its first tab); undefined for the one a widget holds whole. */
export function layoutPart(viewModel: unknown, path: string): LayoutPart | undefined {
  const [setting = "", index] = path.split(".");
  if (index === undefined) return undefined;
  const item = getPath(viewModel, [setting, index]);
  const label = isPlainObject(item) ? item["label"] : undefined;
  return { number: Number(index) + 1, ...(typeof label === "string" && label.trim() !== "" ? { label } : {}) };
}

/** One step of a chain of containers: the container's cell and the layout taken inside it. */
export interface ChainStep {
  cell: string;
  layoutPath: string;
  /** The chain down to and including this step — what `innerCellKey` would prefix an inner cell with. */
  at: string;
}

/**
 * A chain of containers (`card-1`, `card-1/card-2`, `tabs-1/tabs.0.content`)
 * read step by step — the same notation as the overlay keys and the nested
 * page name: a segment with a dot is the layout path inside the cell before
 * it; without one the layout is `content`.
 */
export function chainSteps(at: string): ChainStep[] {
  const steps: ChainStep[] = [];
  const segments = at.split("/");
  for (let index = 0; index < segments.length; index += 1) {
    const cell = segments[index] ?? "";
    const next = segments[index + 1];
    const layoutPath = next !== undefined && next.includes(".") ? segments[(index += 1)] : undefined;
    steps.push({ cell, layoutPath: layoutPath ?? "content", at: segments.slice(0, index + 1).join("/") });
  }
  return steps;
}

/**
 * The layout `at` a chain of containers under a page, located: where its
 * BASE lives in the view models, which container's setting holds it, and
 * the layout as a user SEES it — the base one under the user's settings for
 * that container, when a user overlay is given (a user's own layout inside
 * a card is a setting of the card: `cells["card-1"].settings.default.content`).
 */
export interface LocatedLayout {
  /** The dot-path segments of the base layout: `widgets.custom.card-1.default.content`. */
  path: string[];
  /** The container that holds it: its key as the page's user overlay has it (`card-1`, `card-1/card-2`), and what it shows. */
  container: Container;
  /** The container's setting that holds the layout (`content`, `tabs`), its value as the user sees it, and the path of the layout within it (`0.content`, or nothing). */
  holder: { setting: string; value: unknown; within: string[] };
  /** The layout as the user sees it. */
  template: unknown;
  /** The layers as the cells of the layout see them, under the page's name (`innerOverlays`). */
  overlays: Overlays;
}

/**
 * Where the layout `at` a chain lives and what it is — or undefined when
 * the chain leads nowhere. The chain's first cell is looked for in every
 * template of the page (a view is a layout of the same cells); the layouts
 * below are read from the widget templates, each under the overlays'
 * settings for its container — the roles' then the user's (layers.ts),
 * none for the shared page as it is. A person's own layer leads into no
 * container the page does not give them there (given.ts). A container is
 * read in the template that the first layout with it NAMES, or in the page's
 * own for it where the page does not show the person that one. A template
 * that a role or the person PICKS for the container is not followed: the
 * page may show it in another one than the one read here.
 */
export function locateLayoutAt(
  layoutEngines: LayoutEngineRegistry,
  viewModels: ViewModels,
  overlays: Overlays,
  page: string,
  at: string,
): LocatedLayout | undefined {
  let templates: unknown[] = Object.values(pageTemplates(viewModels, overlays, page) ?? {});
  let layers = overlays;
  let located: LocatedLayout | undefined;
  const steps = chainSteps(at);
  for (const [index, step] of steps.entries()) {
    const own = ownPlace(layers);
    const given = own === undefined ? undefined : givenAt({ viewModels, layoutEngines, page }, own);
    const found = cellsOf(layoutEngines, templates).find(
      (candidate) => candidate.id === step.cell && (given === undefined || given.holds(candidate)),
    );
    if (!found) return undefined;
    const shown = given === undefined || given.shows(found, found.template) ? found.template : given.template(found);
    if (shown === undefined) return undefined;
    const cell = { ...found, template: shown };
    // The container's overlay key: the chain above it, then its id (`innerCellKey` of the layout above).
    const above = steps[index - 1];
    const key = above === undefined ? step.cell : `${above.at}/${step.cell}`;
    const base = getPath(viewModels, [...cell.model.split("."), cell.template]);
    const seen = deepMerge(base, foldSettings(overlays, page, key, cell.template));
    layers = innerOverlays(layers, page, { ...cell, key: cell.id }, step.layoutPath);
    const [setting = "", ...within] = step.layoutPath.split(".");
    located = {
      path: [...cell.model.split("."), cell.template, ...step.layoutPath.split(".")],
      container: { key, widget: cell.widget, model: cell.model, template: cell.template },
      holder: { setting, value: getPath(seen, setting), within },
      template: getPath(seen, step.layoutPath),
      overlays: layers,
    };
    templates = [located.template];
  }
  return located;
}

/**
 * Where, in the view models, the BASE of the layout `at` a chain lives — the
 * dot-path segments of `widgets.custom.card-1.default.content` — or
 * undefined when the chain leads nowhere.
 */
export const layoutPathAt = (
  layoutEngines: LayoutEngineRegistry,
  viewModels: ViewModels,
  page: string,
  at: string,
): string[] | undefined => locateLayoutAt(layoutEngines, viewModels, [], page, at)?.path;

/**
 * A VIEW's own layout inside a container: written into the overlay as the
 * container's setting that holds it (the whole `tabs` list for a tab's
 * content) FOR THAT VIEW of the page (`viewCells.<view>`) — another view
 * shows the container as it was —, what the view already holds for the
 * container kept.
 */
export function updateUserLayoutAt(
  userViewModels: UserViewModels,
  page: string,
  view: string,
  located: LocatedLayout,
  template: unknown,
): UserViewModels {
  const { key, template: name } = located.container;
  const { setting, value, within } = located.holder;
  const held = within.length === 0 ? template : setPath(value, within, template);
  const settings = userViewModels.pages?.[page]?.viewCells?.[view]?.[key]?.settings?.[name] ?? {};
  return updateUserViewCellSettings(userViewModels, page, view, key, name, { ...settings, [setting]: held });
}

/** The layers of a page under another name — the nested page name a builder shows a located layout as. */
export const overlaysNamed = (overlays: Overlays, page: string, name: string): Overlays =>
  overlays.map(({ pages, ...layer }) => ({ ...layer, pages: { [name]: pages?.[page] ?? {} } }));

/** What a layer is narrowed to a container by: its cell's id, and the template it shows. A resolved cell is one. */
export interface Container {
  readonly key: string;
  readonly widget: string;
  readonly model: string;
  readonly template: string;
}

/**
 * Every overlay layer as the cells INSIDE a container see it (`innerOverlay`
 * of each). A layer with nothing for them is left out — but for the person's
 * own: with nothing to say of the cells it may still have put them there, so
 * it goes along and says WHERE they are (`OwnPlace`), which is how the
 * resolver knows what the page gives inside this container.
 *
 * `layout` is the layout as the widget renders it. A widget may make it in
 * its code, and then no template says what the page gives there: it counts
 * as the page's while the person's own layer has no setting of the widget —
 * nothing of theirs can be in it.
 */
export const innerOverlays = (
  overlays: Overlays,
  page: string,
  container: Container,
  layoutPath: string,
  layout?: unknown,
): readonly Layer[] =>
  overlays.flatMap((overlay): Layer[] => {
    const inner = innerOverlay(overlay, page, container.key, layoutPath);
    const { own } = overlay;
    if (own === undefined) return inner === undefined ? [] : [inner];
    const { key, widget, model, template } = container;
    const outer = own.inside;
    const settings = overlay.pages?.[page]?.cells?.[key]?.settings?.[template] ?? {};
    const inside = {
      page: outer?.page ?? page,
      key: outer === undefined ? key : innerCellKey(outer.key, outer.layoutPath, key),
      widget,
      model,
      template,
      layoutPath,
      ...(layout === undefined || Object.keys(settings).length > 0 ? {} : { layout }),
    };
    return [{ ...(inner ?? { pages: {} }), own: { roles: own.roles, inside } }];
  });

/**
 * Every cell of a layout, the ones inside its containers included — what a
 * builder walks to know whether a widget template is still referenced, and
 * the page file to know what goes into it. A container is followed into
 * EVERY template it has: the cell names one of them, and a role or a person
 * may pick another. Reads the containers' RAW templates: no overlay, no
 * resolution — the layouts a layer puts inside are `layoutsSetInside`.
 */
export function cellsWithin(
  registry: WidgetRegistry,
  layoutEngines: LayoutEngineRegistry,
  viewModels: ViewModels,
  template: unknown,
  depth = 0,
): CellBase[] {
  if (depth >= MAX_LAYOUT_DEPTH) return [];
  return cellsOf(layoutEngines, [template]).flatMap((cell) => {
    const definition = registry.get(cell.widget);
    const templates = getPath(viewModels, cell.model);
    const inner =
      definition && isPlainObject(templates)
        ? Object.values(templates).flatMap((viewModel) =>
            layoutsOf(definition, viewModel).flatMap((held) =>
              cellsWithin(registry, layoutEngines, viewModels, held.template, depth + 1),
            ),
          )
        : [];
    return [cell, ...inner];
  });
}

/** The objects among what an object holds: none of what is no object itself. */
const objectsIn = (held: unknown): Record<string, unknown>[] =>
  Object.values(isPlainObject(held) ? held : {}).filter(isPlainObject);

/**
 * The layouts that a layer puts INSIDE the containers of a page, for every
 * view of it and for one: settings of the container like any other. What
 * else is set there comes along, and is no layout to an engine (`cellsOf`).
 * A person's document is read here as it is stored, also one the page
 * refuses, so what has another shape than a layer's holds no layout.
 */
export const layoutsSetInside = (entry: PageUserViewModel | undefined): unknown[] =>
  [entry?.cells, ...objectsIn(entry?.viewCells)]
    .flatMap(objectsIn)
    .flatMap(({ settings }) => objectsIn(settings))
    .flatMap((held) => Object.keys(held).flatMap((setting) => layoutsUnder(setting, held)))
    .map(({ template }) => template);

/**
 * The user overlay as the cells INSIDE a container see it: their entries,
 * re-keyed to their own ids. Composes: a layout inside that layout narrows
 * it again. Undefined when there is nothing for them.
 */
export function innerOverlay(
  userViewModels: UserViewModels | undefined,
  page: string,
  container: string,
  layoutPath: string,
): UserViewModels | undefined {
  const cells = userViewModels?.pages?.[page]?.cells;
  if (cells === undefined) return undefined;
  const prefix = innerCellKey(container, layoutPath, "");
  const inner = Object.fromEntries(
    Object.entries(cells).flatMap(([key, value]) =>
      key.startsWith(prefix) ? [[key.slice(prefix.length), value] as const] : [],
    ),
  );
  return Object.keys(inner).length === 0 ? undefined : { pages: { [page]: { cells: inner } } };
}
