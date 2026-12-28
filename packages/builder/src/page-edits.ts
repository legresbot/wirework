/**
 * Page EDITS as pure functions: everything an edit session does to the two
 * trees, without React — `usePageEditing` keeps the session (its ops, the
 * selected cell, Save and Cancel) and calls these. Every edit is an `Op`,
 * `(trees) => trees`, made from an `EditContext` of eight facts and
 * replayed over the store's live trees; what it needs it reads from the
 * trees it is given, never from the moment it was made.
 *
 * Edit target (doc/ADR/0003-layout-engines.md, "Where edits go"):
 *  - "user": a page with the user overlay on — the demo as it opens, the
 *    builder once it holds a widget and the visitor turns the overlay on.
 *    Page-template ops edit what the user SEES: one of their own views in
 *    place, or a prebuilt one as a fresh copy named USER_PAGE_TEMPLATE (the
 *    first free "my-own", "my-own-2", …) that becomes the page view
 *    (doc/ADR/0006-page-views.md); widget edits become per-cell settings
 *    overlays. The base view models stay untouched.
 *  - { role }: a ROLE's pages (doc/ADR/0012-roles.md) — the same ops as the
 *    user's, written into `viewModels.roles.<role>` through `updateRole`:
 *    a prebuilt view edited becomes the role's own copy named after the
 *    role, a widget's edit the role's settings for that cell, a chosen
 *    widget template the role's `view` for it. The page is read AS THAT
 *    ROLE SEES IT: the roles up to it, no user overlay.
 *  - "base": the overlay is off (how the builder opens). Ops rewrite the
 *    view models — the shared page.
 * The user overlay is ON exactly when the target is the user's.
 *
 * Engine ops never look inside a template: the registered plugin for the
 * template's engine applies the change, removes the cell, etc.
 *
 * The LOCATION (doc/ADR/0009-containers.md): an edit is of the page's layout
 * — or, `at` a chain of containers (`card-1`, `tabs-1/tabs.0.content`), of
 * the layout INSIDE a container's widget template, shown as the page and
 * edited by the same ops. On the shared page the ops rewrite that template;
 * in a user's (or a role's) view they write that overlay's OWN copy of the
 * layout as the container's setting FOR THE VIEW of the page that shows it
 * (`viewCells["my-own"]["card-1"].settings.default.content` — a prebuilt
 * view is copied into the overlay's own first, as a page edit copies it),
 * so every view keeps its own layouts inside its containers; the cells
 * inside are customised under their chain keys (`cells["card-1/button"]`).
 */
import {
  RESERVED_VIEW_MODEL_KEYS,
  deletePath,
  getPath,
  isPlainObject,
  setPath,
  settingFields,
  type AnyLayoutEngine,
  type CellBase,
  type PageViewModel,
  type UserViewModels,
  type ViewModels,
  type WidgetBindings,
} from "@wirework/schema";
import {
  cellsWithin,
  checkOverlay,
  foldViewCells,
  givenAt,
  holdsUserCellSettings,
  layoutPathAt,
  layoutsSetInside,
  locateLayoutAt,
  overlayLayers,
  overlaysNamed,
  ownPlace,
  pageTemplates,
  putUserViewCells,
  removeUserPageTemplate,
  resetUserCellSettings,
  resolveTemplate,
  selectUserCellView,
  selectUserPageView,
  shownLayers,
  shownView,
  stampProblem,
  updateRole,
  updateUserCellSettings,
  updateUserLayoutAt,
  updateUserPageTemplate,
  updateWidgetTemplate,
  widgetTemplates,
  type Given,
  type LayoutEngineRegistry,
  type Migrations,
  type Overlays,
  type ResolveLayers,
  type WidgetRegistry,
} from "@wirework/engine";
import type { EditLock } from "./locks";
import { freeTemplateName } from "./page-views";
import { modelNamespaceOf, withEmptyLayouts, type BuilderNaming } from "./naming";
import { placedIds } from "./page-ids";
import type { EditableTrees, TreesChange } from "./use-commit";
import type { EditableCell } from "./use-widget-editor";
import { templateOf, type WidgetSettings } from "./form-drafts";

/** Where edits go: the shared page, a role's pages, or the user's own overlay. */
export type EditTarget = "user" | "base" | { role: string };

/** Name of the user's own copy of a prebuilt page template (the sketch's "my own" pill); numbered when taken. */
export const USER_PAGE_TEMPLATE = "my-own";

/**
 * Whether a view of the user's own carries a name an edit gave it — "my-own", "my-own-2" — and not one they chose.
 * Nobody can choose such a name (`use-page-views` refuses it), so this tells the two apart.
 */
export const isUnnamedView = (name: string): boolean => new RegExp(`^${USER_PAGE_TEMPLATE}(-\\d+)?$`).test(name);

/**
 * A page as it was before this user changed it: the views their edits made and what they set in its widgets are
 * gone, and no view is chosen. The views they saved under a name stay, with the layouts inside their containers.
 */
export function originalUserPage(entry: UserViewModels, page: string): UserViewModels {
  const unnamed = Object.keys(entry.pages?.[page]?.templates ?? {}).filter(isUnnamedView);
  const without = unnamed.reduce((left, name) => removeUserPageTemplate(left, page, name), entry);
  const { cells: _settings, view: _chosen, ...kept } = without.pages?.[page] ?? {};
  return { ...without, pages: { ...without.pages, [page]: kept } };
}

/** The role a target edits for, if it is one. */
export const roleOf = (target: EditTarget): string | undefined =>
  typeof target === "object" ? target.role : undefined;

/**
 * The OVERLAY a user or role target writes: how to read its entry out of
 * the trees and how to write it back — the one difference between the two,
 * so every op (here and in use-page-views) is written once.
 */
export interface OverlayTarget {
  read: (trees: EditableTrees) => UserViewModels;
  write: (trees: EditableTrees, update: (entry: UserViewModels) => UserViewModels) => EditableTrees;
  /** What a copy of a prebuilt view is named for this overlay: the user's "my-own", a role's own name. */
  copyName: string;
}

/**
 * The overlay a target writes — none for the shared page. The user's own
 * document is read as the page reads it: one the page refuses
 * (`checkOverlay`) holds nothing, and is not written over — it stays as it
 * is for whoever can repair it (`personalDocumentLock` says so beforehand).
 */
export const overlayTargetOf = (target: EditTarget, migrations?: Migrations): OverlayTarget | undefined => {
  if (target === "base") return undefined;
  if (target === "user") {
    return {
      read: (trees) => checkOverlay(trees.userViewModels, migrations).overlay ?? {},
      write: (trees, update) =>
        checkOverlay(trees.userViewModels, migrations).problem === undefined
          ? { ...trees, userViewModels: update(trees.userViewModels) }
          : trees,
      copyName: USER_PAGE_TEMPLATE,
    };
  }
  const { role } = target;
  return {
    read: (trees) => trees.viewModels.roles?.[role] ?? {},
    write: (trees, update) => ({ ...trees, viewModels: updateRole(trees.viewModels, role, update) }),
    copyName: role,
  };
};

/**
 * What an edit hands to `commit`: the ONE tree its target writes. For oneself that is one's own — whatever the changes
 * did, the shared pages stay as they are, and "Nobody else will see it" is true (doc/ADR/0026-customization-ux.md) —,
 * for everyone and for a role the shared one, also for somebody whose own views the page does not read: those are not
 * touched, so they refuse nothing.
 */
export const writtenBy = (target: EditTarget, { viewModels, userViewModels }: EditableTrees): TreesChange =>
  target === "user" ? { userViewModels } : { viewModels };

/**
 * Why nothing can be saved to the user's own document: it was saved by a
 * version this one cannot read, or the page refuses it for what is in it.
 * For a host's `editLock` while the user overlay is on.
 */
export function personalDocumentLock(userViewModels: UserViewModels, migrations?: Migrations): EditLock | undefined {
  if (checkOverlay(userViewModels, migrations).problem === undefined) return undefined;
  // The boundary: a refused document may be anything, `null` too.
  const stored = userViewModels as { versions?: unknown } | null;
  return stampProblem(stored?.versions, migrations) === undefined ? "refused-data" : "newer-data";
}

/**
 * The way OUT of a document the page refuses for what is in it: the document without what is stored for the pages whose
 * part is refused, and which pages those are — also one the application no longer has. Their part is taken out unread —
 * nobody can say what in it is good —, and every other page's stays as it is stored. Undefined where it is no way out:
 * the document is refused for something that is no page's, and would be afterwards.
 */
export function withoutRefusedPages(
  userViewModels: UserViewModels,
  migrations?: Migrations,
): { document: UserViewModels; pages: readonly string[] } | undefined {
  if (personalDocumentLock(userViewModels, migrations) !== "refused-data") return undefined;
  // The boundary: refused, it may be anything.
  const stored: unknown = userViewModels;
  if (!isPlainObject(stored) || !isPlainObject(stored["pages"])) return undefined;
  /** The document with some of its pages alone — as it is stored, so of the schema's shape by name only. */
  const holding = (kept: [string, unknown][]) => ({ ...stored, pages: Object.fromEntries(kept) }) as UserViewModels;
  const isRead = (kept: [string, unknown][]) => checkOverlay(holding(kept), migrations).problem === undefined;
  const good: [string, unknown][] = [];
  const pages: string[] = [];
  for (const entry of Object.entries(stored["pages"])) {
    if (isRead([entry])) good.push(entry);
    else pages.push(entry[0]);
  }
  return isRead(good) ? { document: holding(good), pages } : undefined;
}

/**
 * One pure edit, replayed onto the store's current trees on every render and on Save. `past`: the trees of that replay
 * before it — the stored ones first, then those after each edit —, for an edit that brings something BACK: it is as it
 * is stored by now, not as it was when the edit was made.
 */
export type Op = (trees: EditableTrees, past?: readonly EditableTrees[]) => EditableTrees;

/** The trees before the first of some edits and after each. */
export const statesOf = (trees: EditableTrees, edits: readonly { op: Op }[]): EditableTrees[] =>
  edits.reduce<EditableTrees[]>((past, { op }) => [...past, op(past.at(-1) ?? trees, past)], [trees]);

/** Where the shown layout is read and written from — what every op needs, and nothing else. */
export interface EditLocation {
  readonly layoutEngines: LayoutEngineRegistry;
  readonly page: string;
  /** The layout edited: the page's own when absent, else the one inside the containers chained here. */
  readonly at: string | undefined;
  /** Where edits go — and whether the user overlay is on: it is, exactly for the user's target. */
  readonly target: EditTarget;
  /** The roles the page is shown AS (doc/ADR/0012-roles.md): the viewer's, or the application's up to the role edited for. */
  readonly roles: readonly string[] | undefined;
  /** The data formats this version reads (doc/ADR/0017-versioning-and-upgrades.md): a user's document of another one is refused. Absent: format 1 alone. */
  readonly migrations?: Migrations | undefined;
}

/** The eight facts an op is made from: the location, the widgets, the builder's naming, and the view the shown layout resolved to. */
export interface EditContext extends EditLocation {
  readonly registry: WidgetRegistry;
  readonly naming: BuilderNaming;
  /** The plan's view of the shown layout; undefined while it does not resolve. */
  readonly view: string | undefined;
}

/** A chain of names joined by "/": the nested page name (`demo/card-1`), a cell's overlay key (`card-1/button`). */
export const chained = (...parts: (string | undefined)[]): string =>
  parts.filter((part) => part !== undefined).join("/");

/**
 * The layers a page is read through — the roles' entries, then the user's
 * overlay when it is on — from the trees given, as the page's SHOWN view
 * reads them: what a layer holds for that view alone (the layouts inside
 * its containers) on top of its cells.
 */
export const layersOf = ({ page, target, roles, migrations }: EditLocation, source: EditableTrees): Overlays =>
  shownLayers(
    source.viewModels,
    overlayLayers(source.viewModels, roles, target === "user" ? source.userViewModels : undefined, migrations),
    page,
  );

/**
 * What the plan of the shown layout is made of: the page itself — or the
 * layout `at` the chain, shown AS a page under its nested name: the shared
 * page's layout, or through the overlays the one the viewer sees (their own
 * copy, held as the container's setting), with the inner cells' overlay
 * entries under their own ids. A chain that leads nowhere is a page without
 * a template, and the plan says so. A user's document the page refuses is
 * refused here too, and the plan of the layout inside says it as the page's.
 */
export function plannedInput(
  where: EditLocation,
  shown: EditableTrees,
): { page: string; viewModels: ViewModels } & ResolveLayers {
  const { layoutEngines, page, at, target, roles, migrations } = where;
  const userViewModels = target === "user" ? shown.userViewModels : undefined;
  if (at === undefined) {
    return { page, viewModels: shown.viewModels, userViewModels, roles };
  }
  const layoutPage = chained(page, at);
  const overlays = layersOf(where, shown);
  const located = locateLayoutAt(layoutEngines, shown.viewModels, overlays, page, at);
  // The boundary: a layout read out of a widget template is raw; the plan validates it as it does a page's.
  const template = located?.template as PageViewModel | undefined;
  const viewModels: ViewModels = {
    ...shown.viewModels,
    pages: { [layoutPage]: template === undefined ? {} : { default: template } },
  };
  return {
    page: layoutPage,
    viewModels,
    overlays: overlaysNamed(located?.overlays ?? [], page, layoutPage),
    overlayProblem: checkOverlay(userViewModels, migrations).problem,
  };
}

/**
 * What the page GIVES the person where the shown layout stands (the engine's given.ts, doc/ADR/0019-security.md): what
 * a view of their own may hold, whichever way it comes there — as text, or a hidden widget shown again. Undefined where
 * nobody is held to it: page authors write a role's view and the shared page.
 */
export function givenHere(
  where: EditLocation & Pick<EditContext, "registry">,
  shown: EditableTrees,
): Given | undefined {
  const { registry, layoutEngines, page } = where;
  const place = ownPlace(plannedInput(where, shown).overlays ?? layersOf(where, shown));
  return place === undefined
    ? undefined
    : givenAt({ viewModels: shown.viewModels, layoutEngines, registry, page }, place);
}

/**
 * The SHOWN layout as the shared page holds it, found in `source`: the
 * page's own template, or the one at the chain inside a container — with
 * its engine, the raw template validated and its cells. Undefined when the
 * page does not resolve or the chain leads nowhere.
 */
export function locateShown({ layoutEngines, page, at, view }: EditContext, source: EditableTrees) {
  const path =
    at === undefined
      ? view === undefined
        ? undefined
        : ["pages", page, view]
      : layoutPathAt(layoutEngines, source.viewModels, page, at);
  if (path === undefined) return undefined;
  const resolution = resolveTemplate(layoutEngines, getPath(source.viewModels, path));
  return resolution.problem === undefined ? { path, ...resolution } : undefined;
}

/**
 * Where an overlay-target page op lands: the shown view itself when it is
 * one of the overlay's own, else a free name for the copy it makes of the
 * shown prebuilt one.
 */
const ownTemplateFor = (overlay: OverlayTarget, trees: EditableTrees, layers: Overlays, page: string, shown: string) =>
  Object.hasOwn(overlay.read(trees).pages?.[page]?.templates ?? {}, shown)
    ? shown
    : freeTemplateName(overlay.copyName, Object.keys(pageTemplates(trees.viewModels, layers, page) ?? {}));

/**
 * An op on the SHOWN layout, routed by target and location: the shared
 * page's template wherever it is (`locateShown`); an overlay's own copy of
 * the layout inside a container, as the container's setting; or the
 * overlay's own view of the page. The engine plugin of that template
 * applies the edit to the VALIDATED template.
 */
export const pageOp =
  (ctx: EditContext, edit: (engine: AnyLayoutEngine, template: PageViewModel) => PageViewModel): Op =>
  (source) => {
    const { layoutEngines, page, at, target, migrations } = ctx;
    const overlay = overlayTargetOf(target, migrations);
    if (overlay === undefined) {
      // The shared page: a layout inside a container is the widget template's, the same in every prebuilt view.
      const located = locateShown(ctx, source);
      if (located === undefined) return source;
      return {
        ...source,
        viewModels: setPath(source.viewModels, located.path, edit(located.engine, located.template)),
      };
    }
    const layers = layersOf(ctx, source);
    // The PAGE's view, wherever the edit is: a layout inside a container belongs to the view of the page that shows it.
    const pageView = pageViewOf(ctx, source);
    if (pageView === undefined) return source;
    const current = resolveTemplate(layoutEngines, pageTemplates(source.viewModels, layers, page)?.[pageView]);
    if (current.problem !== undefined) return source;
    const name = ownTemplateFor(overlay, source, layers, page, pageView);
    // A copy of the shown view takes along what the layers hold for that view alone: the layouts inside its containers.
    const carried = name === pageView ? undefined : foldViewCells(layers, page, pageView);
    const intoOwn = (entry: UserViewModels, update: (raw: PageViewModel) => PageViewModel): UserViewModels => {
      const next = updateUserPageTemplate(entry, page, name, current.template, update);
      return carried === undefined ? next : putUserViewCells(next, page, name, carried);
    };
    if (at !== undefined) {
      const located = locateLayoutAt(layoutEngines, source.viewModels, layers, page, at);
      const inner = located === undefined ? undefined : resolveTemplate(layoutEngines, located.template);
      if (located === undefined || inner === undefined || inner.problem !== undefined) return source;
      const edited = edit(inner.engine, inner.template);
      // The page's layout as it is, in the overlay's own view — and the layout inside the container as THAT view's.
      return overlay.write(source, (entry) =>
        updateUserLayoutAt(
          intoOwn(entry, (raw) => raw),
          page,
          name,
          located,
          edited,
        ),
      );
    }
    // The overlay's own template is raw: validated by its engine before the edit, kept as it was if it fails.
    const edited = (raw: PageViewModel): PageViewModel => {
      const own = resolveTemplate(layoutEngines, raw);
      return own.problem === undefined ? edit(own.engine, own.template) : raw;
    };
    return overlay.write(source, (entry) => intoOwn(entry, edited));
  };

type WholePage = Pick<EditContext, "registry" | "layoutEngines" | "page">;

/**
 * Every cell of the page — in any view of the layers, all of them unless told, down into its containers, and in what a
 * layer puts inside those. The user's document counts as it is stored, refused or not: it is read here to KEEP a
 * template, never to show anything.
 */
export const cellsOfPage = (
  { registry, layoutEngines, page }: WholePage,
  source: EditableTrees,
  layers: Overlays = [...Object.values(source.viewModels.roles ?? {}), source.userViewModels],
): CellBase[] =>
  [
    ...Object.values(pageTemplates(source.viewModels, layers, page) ?? {}),
    ...layers.flatMap((layer) => layoutsSetInside(layer.pages?.[page])),
  ].flatMap((raw) => cellsWithin(registry, layoutEngines, source.viewModels, raw));

/** Every widget template a cell of the page references (`cellsOfPage`). */
export const referencedModels = (where: WholePage, source: EditableTrees, layers?: Overlays): Set<string> =>
  new Set(cellsOfPage(where, source, layers).map((cell) => cell.model));

/**
 * Whether a widget template, as it is stored, is anybody's but the ROLE's that is edited for: the wiring in it is then
 * everyone's who has the widget. One a builder made for the role alone is the role's; one not stored yet is nobody's.
 */
export function isEveryones(ctx: EditContext, source: EditableTrees, model: string, template: string): boolean {
  const role = roleOf(ctx.target);
  if (role === undefined || widgetTemplates(source.viewModels, model)?.[template] === undefined) return false;
  const others = Object.entries(source.viewModels.roles ?? {}).flatMap(([name, entry]) => (name === role ? [] : entry));
  return !model.startsWith(`${modelNamespaceOf(ctx.naming)}.`) || referencedModels(ctx, source, others).has(model);
}

/**
 * Builder-owned template maps an op stopped referencing — a removed cell's, a removed tab's — go with it: those that no
 * other page shows either.
 */
export const withoutOrphans = (ctx: EditContext, before: EditableTrees, after: EditableTrees): EditableTrees => {
  const namespace = `${modelNamespaceOf(ctx.naming)}.`;
  const kept = referencedModels(ctx, after);
  const orphans = [...referencedModels(ctx, before)].filter((model) => model.startsWith(namespace) && !kept.has(model));
  if (orphans.length === 0) return after;
  const elsewhere = Object.keys(after.viewModels.pages)
    .filter((page) => page !== ctx.page)
    .map((page) => referencedModels({ ...ctx, page }, after));
  return orphans
    .filter((model) => !elsewhere.some((models) => models.has(model)))
    .reduce((next, model) => ({ ...next, viewModels: deletePath(next.viewModels, model) }), after);
};

/** Keys the form owns: dropped from a base template before the form's values are re-applied. */
const withoutFormKeys = (template: unknown, settingNames: string[]): Record<string, unknown> => {
  const owned = new Set([...RESERVED_VIEW_MODEL_KEYS, ...settingNames]);
  return Object.fromEntries(Object.entries(isPlainObject(template) ? template : {}).filter(([key]) => !owned.has(key)));
};

/* ---- the ops ---- */

/** The engine's change payload, already checked by the engine's own validator, applied to the shown layout. */
export const changeLayoutOp = (ctx: EditContext, checked: unknown): Op =>
  pageOp(ctx, (engine, template) => engine.applyChange(template, checked));

/**
 * The view a ROLE sees, chosen for everybody who has it: a change of the edit like any other, seen by nobody before
 * Save. (For oneself it is a preference, and `usePageViews` keeps it at once.)
 */
export const chooseViewOp = (
  { target, page, migrations }: Pick<EditContext, "target" | "page" | "migrations">,
  name: string,
): Op => {
  const overlay = overlayTargetOf(target, migrations);
  return (source) =>
    overlay === undefined ? source : overlay.write(source, (entry) => selectUserPageView(entry, page, name));
};

/**
 * A layout op that may take cells out: on the shared page the templates nobody uses any more go with them. In an
 * overlay's view a cell is hidden, not gone (doc/ADR/0026-customization-ux.md): what the overlay holds for it stays —
 * the overlay's other views show the cell with it, and so does this one when the cell comes back.
 */
const takingOut = (ctx: EditContext, edit: Op): Op =>
  ctx.target === "base" ? (source) => withoutOrphans(ctx, source, edit(source)) : edit;

/** A cell gone from the shown layout. */
export const removeCellOp = (ctx: EditContext, cellId: string): Op =>
  takingOut(
    ctx,
    pageOp(ctx, (plugin, template) => plugin.removeCell(template, cellId)),
  );

/**
 * What went with a cell taken off the shared page, brought back with the cell: its template and those of the cells
 * inside it, each as the replay had it LAST — with what somebody else saved since, and with what this edit had set —,
 * and only where nothing stands in its place. One that is not stored any more, because somebody else took the cell off
 * the page, is as the text's writer `knew` it.
 */
function broughtBack(
  ctx: EditContext,
  template: PageViewModel,
  { past, knew }: { past: readonly EditableTrees[]; knew: EditableTrees },
  source: EditableTrees,
): EditableTrees {
  const { registry, layoutEngines } = ctx;
  const has = (trees: EditableTrees | undefined, model: string) =>
    trees !== undefined && getPath(trees.viewModels, model) !== undefined;
  const missing = cellsWithin(registry, layoutEngines, source.viewModels, template).flatMap(({ model }) => {
    if (has(source, model)) return [];
    const from = has(past[0], model) ? [...past].reverse().find((trees) => has(trees, model)) : knew;
    return from !== undefined && has(from, model) ? [[model, getPath(from.viewModels, model)] as const] : [];
  });
  if (missing.length === 0) return source;
  const viewModels = missing.reduce((next, [model, was]) => setPath(next, model, was), source.viewModels);
  // Its layouts are there now: what is in them comes along.
  return broughtBack(ctx, template, { past, knew }, { ...source, viewModels });
}

/**
 * The shown layout REPLACED whole by one its engine has validated — the page's structure edited as text
 * (doc/ADR/0033-page-structure-as-text.md). A cell that is not in it goes as a removed one does. One that the edit had
 * taken out before, and the text puts back, is on the shared page as it is stored (`broughtBack`; `knew`: the trees the
 * text was written over); in an overlay it never lost anything.
 */
export function replaceLayoutOp(ctx: EditContext, template: PageViewModel, knew?: EditableTrees): Op {
  const replace = takingOut(
    ctx,
    pageOp(ctx, () => template),
  );
  return knew === undefined || ctx.target !== "base"
    ? replace
    : (source, past = [source]) => broughtBack(ctx, template, { past, knew }, replace(source));
}

/**
 * The PAGE's view an edit at a location belongs to — the plan's on the page, the page's own from inside a container. The
 * plan's may be one that an edit before made, in a layout inside a container, and that edit may be undone by then: the
 * trees show the one it was made from, and this edit makes the copy.
 */
function pageViewOf(ctx: EditContext, source: EditableTrees): string | undefined {
  const { at, view, page } = ctx;
  if (at === undefined && view === undefined) return undefined;
  const layers = layersOf(ctx, source);
  const there = at === undefined && Object.hasOwn(pageTemplates(source.viewModels, layers, page) ?? {}, view ?? "");
  return there ? view : shownView(source.viewModels, layers, page);
}

/**
 * Whether the target's overlay holds a layout of its own inside a container
 * cell of the shown layout — what "Reset to original" would take away.
 * Never on the shared page: there the layout IS the original.
 */
export function holdsOwnLayout(ctx: EditContext, source: EditableTrees, cellId: string, widget: string): boolean {
  const overlay = overlayTargetOf(ctx.target, ctx.migrations);
  const contains = ctx.registry.get(widget)?.contains ?? [];
  if (overlay === undefined || contains.length === 0) return false;
  const key = chained(ctx.at, cellId);
  return holdsUserCellSettings(overlay.read(source), ctx.page, pageViewOf(ctx, source), key, contains);
}

/**
 * "Reset to original" for a container cell: the overlay's own layouts
 * inside it — the shown view's and any it holds for every view — are
 * dropped, so the container shows the layout the layers below have (the
 * shared page's, or a role's). Nothing on the shared page.
 */
export function resetLayoutOp(ctx: EditContext, cellId: string, widget: string): Op | undefined {
  const overlay = overlayTargetOf(ctx.target, ctx.migrations);
  const contains = ctx.registry.get(widget)?.contains ?? [];
  if (overlay === undefined || contains.length === 0) return undefined;
  const key = chained(ctx.at, cellId);
  // The view shown in the trees it is given: one of the overlay's own that an edit before made may be undone by then.
  const viewIn = (source: EditableTrees) => shownView(source.viewModels, layersOf(ctx, source), ctx.page);
  return (source) =>
    overlay.write(source, (entry) => resetUserCellSettings(entry, ctx.page, viewIn(source), key, contains));
}

/**
 * Wrap a cell in a CONTAINER (doc/ADR/0009-containers.md, "Wrap in a card"):
 * one op on the shared page — a new container cell appended (tall) where
 * the layout puts it, its first layout the engine's empty one with the cell
 * inside, the cell gone from the layout it was in. The container's
 * template is builder-owned, named as a placed widget's. Nothing for an
 * overlay's view (it cannot hold a template) or a widget that is no container.
 * `named` is the new cell's id, a free one: what is changed in it next goes
 * by it, however often the changes are replayed. Without it each replay
 * takes the first that is free.
 */
export function wrapCellOp(ctx: EditContext, cellId: string, widget: string, named?: string): Op | undefined {
  const inside = ctx.registry.get(widget)?.contains?.[0];
  if (inside === undefined || overlayTargetOf(ctx.target, ctx.migrations) !== undefined) return undefined;
  const { naming } = ctx;
  return (source) => {
    const located = locateShown(ctx, source);
    const wrapped = located?.cells.find((cell) => cell.id === cellId);
    if (!located || !wrapped) return source;
    const { path, engine, template } = located;
    const containerId = named ?? naming.cellId([...placedIds(naming, source), ...located.cells.map((cell) => cell.id)]);
    const model = `${modelNamespaceOf(naming)}.${containerId}`;
    const container = { id: containerId, widget, model, template: naming.widgetTemplate };
    const outer = engine.appendCell(engine.removeCell(template, cellId), container, "tall");
    // The cell's four facts, never its placement: the new layout decides that.
    const { id, widget: kind, model: wrappedModel, template: wrappedTemplate } = wrapped;
    const inner = engine.appendCell(engine.empty(), {
      id,
      widget: kind,
      model: wrappedModel,
      template: wrappedTemplate,
    });
    const viewModels = setPath(source.viewModels, path, outer);
    return {
      ...source,
      viewModels: updateWidgetTemplate(viewModels, model, naming.widgetTemplate, () => ({ [inside]: inner })),
    };
  };
}

/**
 * The editor's form saved into the cell's template. An overlay carries
 * SETTINGS only — a user's or a role's view never rewires inputs or
 * reactions (doc/ADR/0003-layout-engines.md, "Where edits go") — and keeps
 * its own copy of a layout the container holds, which the form never shows.
 * On the shared page a container's edit may have ADDED a tab (its layout
 * starts empty, on the engine of the layout the cell is in) or REMOVED one
 * (the templates of the cells inside it go, as with a removed cell).
 *
 * `rewires` — an ADMINISTRATOR's edit from a ROLE's session
 * (doc/ADR/0012-roles.md, "Amended (17 November 2026)"): the overlay still
 * gets the settings and nothing else, and the form's WIRING — the ports,
 * the reactions, the condition, the appearance — is written into the
 * SHARED template, for everyone who uses it. Wiring is never an overlay's,
 * and an edit for ONESELF never writes it, whoever makes it
 * (doc/ADR/0026-customization-ux.md): "Nobody else will see it" holds.
 */
export function saveWidgetOp(
  ctx: EditContext,
  cell: EditableCell & { template: string },
  bindings: WidgetBindings,
  settings: WidgetSettings,
  rewires = false,
): Op {
  const overlay = overlayTargetOf(ctx.target, ctx.migrations);
  const { model, template, key, definition } = cell;
  const overlayKey = chained(ctx.at, key);
  const settingNames = settingFields(definition.viewModel).map((field) => field.name);
  return (source) => {
    if (overlay !== undefined) {
      const kept = overlay.read(source).pages?.[ctx.page]?.cells?.[overlayKey]?.settings?.[template] ?? {};
      const layouts = Object.fromEntries(Object.entries(kept).filter(([held]) => definition.contains?.includes(held)));
      const written = overlay.write(source, (entry) =>
        updateUserCellSettings(entry, ctx.page, overlayKey, template, { ...layouts, ...settings }),
      );
      if (!rewires || ctx.target === "user") return written;
      return {
        ...written,
        viewModels: updateWidgetTemplate(written.viewModels, model, template, (current) => ({
          ...withoutFormKeys(current, []),
          ...templateOf(bindings, {}),
        })),
      };
    }
    const engine = locateShown(ctx, source)?.engine;
    const viewModels = updateWidgetTemplate(source.viewModels, model, template, (current) => {
      const merged = { ...withoutFormKeys(current, settingNames), ...templateOf(bindings, settings) };
      return engine === undefined ? merged : withEmptyLayouts(definition, merged, engine);
    });
    return withoutOrphans(ctx, source, { ...source, viewModels });
  };
}

/**
 * A cell's widget TEMPLATE chosen for the overlay (the user's or a role's
 * `view` for that cell, doc/ADR/0012-roles.md): how an admin's table gets
 * its admin wiring without touching wiring. Nothing on the shared page:
 * there the cell's own `template` is edited as configuration.
 */
export function setCellViewOp(ctx: EditContext, cellId: string, view: string | undefined): Op | undefined {
  const overlay = overlayTargetOf(ctx.target, ctx.migrations);
  if (overlay === undefined) return undefined;
  const key = chained(ctx.at, cellId);
  return (source) => overlay.write(source, (entry) => selectUserCellView(entry, ctx.page, key, view));
}
