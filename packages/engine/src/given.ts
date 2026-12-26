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
 * and model —, and no cell shows a template that only roles they do not
 * hold use for it.
 *
 * Asked by the resolver for every layout read through a person's own layer
 * (`OwnPlace`, layers.ts), so the renderer, the layouts inside containers,
 * the builder and validation share one answer; and by the import of a view
 * file (view-layouts.ts), before anything is written.
 */
import { getPath, isPlainObject, type CellBase, type UserViewModels, type ViewModels } from "@wirework/schema";
import { foldSettings, viewLayers, type OwnPlace, type Overlays } from "./layers";
import { cellsOf, type LayoutEngineRegistry } from "./layout-engines";
import { cellsIn } from "./migrations";
import { deepMerge } from "./paths";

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
}

/** What the page gives at one place. */
export interface Given {
  /** Whether the page has this cell here: the same id, widget and model. */
  holds: (cell: CellBase) => boolean;
  /** Whether this template of the cell's model is only for roles the person does not hold. */
  withholds: (cell: CellBase, template: string) => boolean;
  /** The template the page shows the cell in here, when it has the cell. */
  template: (cell: CellBase) => string | undefined;
}

/**
 * The page's own layouts at a place, whatever the view: on the page itself
 * every template of the base and of the roles; inside a container what its
 * setting holds in the base template, in each role's version of it, and in
 * the version of the roles together — in any view.
 */
function layoutsGiven({ viewModels, page }: GivenInput, { inside }: OwnPlace, roles: readonly UserViewModels[]) {
  if (inside === undefined) {
    return [viewModels.pages?.[page], ...roles.map((entry) => entry.pages?.[page]?.templates)].flatMap((templates) =>
      Object.values(templates ?? {}),
    );
  }
  const { key, model, template, layoutPath } = inside;
  const base = getPath(viewModels, [...model.split("."), template]);
  const views = new Set(roles.flatMap((entry) => Object.keys(entry.pages?.[inside.page]?.viewCells ?? {})));
  const readings: Overlays[] = [[], ...roles.map((entry) => [entry]), roles];
  const setting = layoutPath.split(".")[0] ?? "";
  return readings.flatMap((layers) =>
    [undefined, ...views].flatMap((view) => {
      const settings = foldSettings(viewLayers(layers, inside.page, view), inside.page, key, template);
      return layoutsUnder(setting, deepMerge(base, settings)).map((held) => held.template);
    }),
  );
}

/** The cell a key of an overlay is about: the last step of the chain (`card-1/button`). */
const cellOfKey = (key: string): string => key.slice(key.lastIndexOf("/") + 1);

/** Whether a role shows a model in a template: a cell of its own layouts names it, or the role picks it for one of the cells `ids`. */
const usesTemplate = (entry: UserViewModels, model: string, ids: ReadonlySet<string>, template: string): boolean =>
  cellsIn(entry).some((cell) => cell["model"] === model && cell["template"] === template) ||
  Object.values(entry.pages ?? {}).some((page) =>
    [page.cells, ...Object.values(page.viewCells ?? {})].some((cells) =>
      Object.entries(cells ?? {}).some(([key, picked]) => picked.view === template && ids.has(cellOfKey(key))),
    ),
  );

/** What the page gives a person at `place`. */
export function givenAt(input: GivenInput, place: OwnPlace): Given {
  const { viewModels, layoutEngines, page } = input;
  const entriesOf = (roles: readonly string[]): UserViewModels[] =>
    roles.map((role) => viewModels.roles?.[role]).filter((entry) => entry !== undefined);
  const held = entriesOf(place.roles);
  const cells = cellsOf(layoutEngines, [...new Set(layoutsGiven(input, place, held))]);
  const same = (cell: CellBase): CellBase[] =>
    cells.filter(({ id, widget, model }) => id === cell.id && widget === cell.widget && model === cell.model);

  return {
    holds: (cell) => same(cell).length > 0,
    template: (cell) => same(cell)[0]?.template,
    withholds: (cell, template) => {
      if (same(cell).some((given) => given.template === template)) return false;
      const { model } = cell;
      // A role picks a template for a cell by its id: every id the model stands under, wherever it does.
      const everywhere = cellsIn([viewModels.pages, viewModels.widgets, viewModels.roles]);
      const ids = new Set([
        cell.id,
        ...everywhere.filter((other) => other["model"] === model).map((other) => String(other["id"])),
      ]);
      const uses = (entry: UserViewModels): boolean => usesTemplate(entry, model, ids, template);
      const others = Object.keys(viewModels.roles ?? {}).filter((role) => !place.roles.includes(role));
      const everyone = cellsIn(viewModels.pages?.[place.inside?.page ?? page]);
      return (
        entriesOf(others).some(uses) &&
        !held.some(uses) &&
        !everyone.some((other) => other["model"] === model && other["template"] === template)
      );
    },
  };
}
