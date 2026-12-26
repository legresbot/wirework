/**
 * What the page GIVES a person at one place (doc/ADR/0019-security.md,
 * finding 1): the cells of the page's own layouts there and of the roles
 * they hold.
 *
 * A cell is free text: an id, a widget, the path of a template, a template's
 * name — and any widget may stand over any template that satisfies its
 * schema. So a layout of the person's own could put a CONTROL over a
 * template that was written to show a value, and the reader of a path
 * became its writer; or hold a button that only another role is given. The
 * rule that closes it: a person's own layer ARRANGES. In a layout of theirs
 * every cell is one the page gives them at that place — the same id, widget
 * and model —, and it shows a template the page shows THAT CELL in, to
 * everyone or to a role they hold. What nobody gives them is refused; who
 * else it may be for is never asked.
 *
 * Asked by the resolver for every layout read through a person's own layer
 * (`OwnPlace`, layers.ts), so the renderer, the layouts inside containers,
 * the builder and validation share one answer; and by the import of a view
 * file (view-layouts.ts), before anything is written.
 */
import { getPath, isPlainObject, type CellBase, type UserViewModels, type ViewModels } from "@wirework/schema";
import { foldSettings, innerCellKey, viewLayers, type ContainerPlace, type OwnPlace, type Overlays } from "./layers";
import { cellsOf, type LayoutEngineRegistry } from "./layout-engines";
import { deepMerge } from "./paths";
import type { WidgetRegistry } from "./registry";
import { hasTemplate } from "./trees";

/** One layout a container's view model holds: where in the view model, and the template. */
export interface HeldLayout {
  /** A dot path into the view model: "content", or "tabs.0.content" for an item of a list. */
  path: string;
  template: unknown;
}

/** The layouts ONE setting of a container holds: the setting itself, or every `content` of a list of items. An item without one holds nothing yet. */
export function layoutsUnder(setting: string, viewModel: unknown): HeldLayout[] {
  const held = getPath(viewModel, setting);
  if (Array.isArray(held)) {
    return held.flatMap((item, index) =>
      isPlainObject(item) && item["content"] !== undefined
        ? [{ path: `${setting}.${index}.content`, template: item["content"] }]
        : [],
    );
  }
  return held === undefined ? [] : [{ path: setting, template: held }];
}

export interface GivenInput {
  viewModels: ViewModels;
  layoutEngines: LayoutEngineRegistry;
  page: string;
  /** The widgets, for a layout that a container's schema brings by default; without them such a layout is not seen. */
  registry?: WidgetRegistry | undefined;
}

/** What the page gives at one place. */
export interface Given {
  /** Whether the page has this cell here: the same id, widget and model. */
  holds: (cell: CellBase) => boolean;
  /** Whether the page shows this cell here in this template — to everyone or to a role the person holds. */
  shows: (cell: CellBase, template: string) => boolean;
  /** The template the page's own layout names for the cell, when it has the cell. */
  template: (cell: CellBase) => string | undefined;
  /** Whether it is not known yet what the person is given (their roles are not), and a role there is would give them this cell. */
  awaits: (cell: CellBase) => boolean;
}

/** The layouts of a container's setting as the page gives them: in the template, in each role's version of it, and in the version of the roles together — in any view. */
function layoutsInside(
  { viewModels, registry }: GivenInput,
  { page, key, widget, model, template, layoutPath, layout }: ContainerPlace,
  roles: readonly UserViewModels[],
): unknown[] {
  const base = getPath(viewModels, [...model.split("."), template]);
  // As the widget reads it: its schema may bring the layout by default. A template it refuses is read as it is written.
  const read = (viewModel: unknown): unknown => {
    try {
      return registry?.get(widget)?.viewModel.parse(viewModel) ?? viewModel;
    } catch {
      return viewModel;
    }
  };
  const views = new Set(
    roles.flatMap((entry) =>
      Object.entries(entry.pages?.[page]?.viewCells ?? {}).flatMap(([view, cells]) =>
        Object.hasOwn(cells, key) ? [view] : [],
      ),
    ),
  );
  const readings: Overlays[] = [[], ...roles.map((entry) => [entry]), roles];
  const setting = layoutPath.split(".")[0] ?? "";
  const held = readings.flatMap((layers) =>
    [undefined, ...views].flatMap((view) => {
      const settings = foldSettings(viewLayers(layers, page, view), page, key, template);
      return layoutsUnder(setting, read(deepMerge(base, settings))).map((found) => found.template);
    }),
  );
  return layout === undefined ? held : [layout, ...held];
}

/** The page's own layouts at a place, whatever the view: on the page itself every template of the base and of the roles. */
const layoutsGiven = (input: GivenInput, { inside }: OwnPlace, roles: readonly UserViewModels[]): unknown[] =>
  inside === undefined
    ? [input.viewModels.pages?.[input.page], ...roles.map((entry) => entry.pages?.[input.page]?.templates)].flatMap(
        (templates) => Object.values(templates ?? {}),
      )
    : layoutsInside(input, inside, roles);

/** What makes two cells the same one. */
const identity = ({ id, widget, model }: CellBase): string => JSON.stringify([id, widget, model]);

/** What the page gives a person at `place`: its layouts there are walked once, however many cells are asked about. */
export function givenAt(input: GivenInput, place: OwnPlace): Given {
  const { viewModels, layoutEngines } = input;
  const { inside } = place;
  const roles = (place.roles ?? [])
    .map((role) => viewModels.roles?.[role])
    .filter((entry): entry is UserViewModels => entry !== undefined);
  /** The templates the page's layouts name for each cell, in the order of the layouts. */
  const named = new Map<string, Set<string>>();
  for (const cell of cellsOf(layoutEngines, [...new Set(layoutsGiven(input, place, roles))])) {
    const key = identity(cell);
    const templates = named.get(key);
    if (templates === undefined) named.set(key, new Set([cell.template]));
    else templates.add(cell.template);
  }
  const namesOf = (cell: CellBase): readonly string[] => [...(named.get(identity(cell)) ?? [])];

  /** A role picks a template for ONE cell, by its key on the page — for every view, or for one. */
  const picks = (cell: CellBase, template: string): boolean => {
    const key = inside === undefined ? cell.id : innerCellKey(inside.key, inside.layoutPath, cell.id);
    return roles.some((entry) => {
      const page = entry.pages?.[inside?.page ?? input.page];
      return [page?.cells, ...Object.values(page?.viewCells ?? {})].some((cells) => cells?.[key]?.view === template);
    });
  };
  /** Where the page names a template that does not exist it shows "default" — to everyone. */
  const missesOne = (cell: CellBase): boolean => {
    const templates = getPath(viewModels, cell.model);
    return namesOf(cell).some((name) => !hasTemplate(templates, name));
  };
  let anyRole: Given | undefined;

  return {
    holds: (cell) => named.has(identity(cell)),
    template: (cell) => namesOf(cell)[0],
    shows: (cell, template) =>
      named.has(identity(cell)) &&
      (namesOf(cell).includes(template) || picks(cell, template) || (template === "default" && missesOne(cell))),
    awaits: (cell) => {
      if (place.roles !== undefined) return false;
      anyRole ??= givenAt(input, { ...place, roles: Object.keys(viewModels.roles ?? {}) });
      return anyRole.holds(cell);
    },
  };
}
