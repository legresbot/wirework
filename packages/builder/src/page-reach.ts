/**
 * WHOM a page shows what, as pure functions (doc/ADR/0033-page-structure-as-text.md, "The whole page"): a widget's
 * details — what it reads, what it does, how it is set up — are one template that many may see: everybody, only the
 * people of one role, another page. An edit that writes several of them at once asks here whose they are: to be refused
 * what is another role's, and to name everybody it reaches before it is saved.
 *
 * A template is known by its PATH in the tree (`widgets.orders.table.default`).
 */
import { getPath, isPlainObject, type CellBase, type PageUserViewModel, type UserViewModels } from "@wirework/schema";
import { MAX_LAYOUT_DEPTH, innerCellKey, layoutsOf, layoutsUnder, resolveTemplate } from "@wirework/engine";
import { isEveryones, roleOf, type EditContext } from "./page-edits";
import { sameContent } from "./same-content";
import type { EditableTrees } from "./use-commit";

type Where = Pick<EditContext, "registry" | "layoutEngines" | "page">;

/** Where one template of a widget stands. */
export const templatePath = (model: string, template: string): string => `${model}.${template}`;

/** The template a cell shows of what its widget has: the one it names, else the default (the resolver's rule). */
const shownTemplate = (held: unknown, name: string): string =>
  isPlainObject(held) && held[name] == null ? "default" : name;

/**
 * Every template that the cells of these layouts show, down into their containers. `picks` is the template somebody
 * chose for a cell, by the cell's key on the page (`card-1/button`).
 */
function shownIn(
  { registry, layoutEngines }: Where,
  { viewModels }: EditableTrees,
  layouts: readonly { raw: unknown; keyOf: (id: string) => string }[],
  picks: (key: string) => readonly string[] = () => [],
): Set<string> {
  const shown = new Set<string>();
  const visit = (raw: unknown, keyOf: (id: string) => string, depth: number): void => {
    if (depth >= MAX_LAYOUT_DEPTH) return;
    const cells: readonly CellBase[] = resolveTemplate(layoutEngines, raw).cells ?? [];
    for (const cell of cells) {
      const key = keyOf(cell.id);
      const held = getPath(viewModels, cell.model);
      const definition = registry.get(cell.widget);
      for (const name of [cell.template, ...picks(key)].map((said) => shownTemplate(held, said))) {
        shown.add(templatePath(cell.model, name));
        if (definition === undefined || !isPlainObject(held)) continue;
        for (const inner of layoutsOf(definition, held[name])) {
          visit(inner.template, (id) => innerCellKey(key, inner.path, id), depth + 1);
        }
      }
    }
  };
  for (const { raw, keyOf } of layouts) visit(raw, keyOf, 0);
  return shown;
}

const itself = (id: string): string => id;
const pageLayouts = (templates: Record<string, unknown> | undefined) =>
  Object.values(templates ?? {}).map((raw) => ({ raw, keyOf: itself }));

/** What a role says of single cells: for every version, and for one. */
const saidOfCells = (entry: PageUserViewModel | undefined) =>
  [entry?.cells, ...Object.values(entry?.viewCells ?? {})]
    .flatMap((cells) => Object.entries(cells ?? {}))
    // What is stored may be anything, `null` too.
    .filter(([, said]) => isPlainObject(said));

/** What a page shows: to everybody, and to the people of each role — with what everybody sees among it. */
export interface Shown {
  everyone: ReadonlySet<string>;
  roles: ReadonlyMap<string, ReadonlySet<string>>;
}

export function shownTo(where: Where, source: EditableTrees): Shown {
  const { page } = where;
  const base = pageLayouts(source.viewModels.pages?.[page]);
  const ofRole = (entry: UserViewModels): ReadonlySet<string> => {
    const held = entry.pages?.[page];
    const said = saidOfCells(held);
    const picks = (key: string) => said.flatMap(([of, { view }]) => (of === key && view !== undefined ? [view] : []));
    // A layout the role puts inside a card is a setting of the card.
    const inside = said.flatMap(([key, { settings }]) =>
      Object.values(settings ?? {})
        .flatMap((values) => Object.keys(values).flatMap((setting) => layoutsUnder(setting, values)))
        .map(({ path, template }) => ({ raw: template, keyOf: (id: string) => innerCellKey(key, path, id) })),
    );
    return shownIn(where, source, [...base, ...pageLayouts(held?.templates), ...inside], picks);
  };
  return {
    everyone: shownIn(where, source, base),
    roles: new Map(
      Object.entries(source.viewModels.roles ?? {}).flatMap(([role, entry]) =>
        entry.pages?.[page] === undefined ? [] : [[role, ofRole(entry)] as const],
      ),
    ),
  };
}

/** The roles that see a template which neither everybody sees nor the role given. */
export const othersAlone = (shown: Shown, path: string, role?: string): string[] =>
  shown.everyone.has(path) || (role !== undefined && shown.roles.get(role)?.has(path) === true)
    ? []
    : [...shown.roles].flatMap(([name, theirs]) => (theirs.has(path) ? [name] : []));

/** Whom an edit reaches beside those it is made for. */
export interface Reach {
  /** Made for a role, it changed what a widget is that others have too. */
  everyone: boolean;
  /** Roles whose own part of the page is another one afterwards, or that alone see a widget which is. */
  roles: readonly string[];
  /** Other pages that show a widget whose details are others afterwards — as far as they are loaded. */
  pages: readonly string[];
}

export const NOBODY_ELSE: Reach = { everyone: false, roles: [], pages: [] };

/** What is different on the page between two states of the trees, and who sees it. */
export function reachOf(ctx: EditContext, before: EditableTrees, after: EditableTrees): Reach {
  if (ctx.target === "user" || sameContent(before.viewModels, after.viewModels)) return NOBODY_ELSE;
  const { page } = ctx;
  const role = roleOf(ctx.target);
  const [was, is] = [shownTo(ctx, before), shownTo(ctx, after)];
  const all = [was, is].flatMap(({ everyone, roles }) => [
    ...everyone,
    ...[...roles.values()].flatMap((set) => [...set]),
  ]);
  const changed = [...new Set(all)].filter(
    (path) => !sameContent(getPath(before.viewModels, path), getPath(after.viewModels, path)),
  );
  const parts = (source: EditableTrees, name: string) => source.viewModels.roles?.[name]?.pages?.[page];
  const seesAlone = (name: string) =>
    changed.some((path) => [was, is].some((shown) => othersAlone(shown, path, role).includes(name)));
  const seenOn = (name: string) => {
    const there = shownTo({ ...ctx, page: name }, before);
    return changed.some((path) => there.everyone.has(path) || [...there.roles.values()].some((set) => set.has(path)));
  };
  const everybodys = (path: string) => {
    const last = path.lastIndexOf(".");
    return isEveryones(ctx, before, path.slice(0, last), path.slice(last + 1));
  };
  return {
    everyone: changed.some(everybodys),
    roles: Object.keys({ ...before.viewModels.roles, ...after.viewModels.roles }).filter(
      (name) => name !== role && (!sameContent(parts(before, name), parts(after, name)) || seesAlone(name)),
    ),
    pages:
      changed.length === 0 ? [] : Object.keys(after.viewModels.pages).filter((name) => name !== page && seenOn(name)),
  };
}
