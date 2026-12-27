/**
 * The OVERLAY LAYERS (doc/ADR/0012-roles.md): the base view models are read
 * through a list of overlays, every one in the user overlay's shape — the
 * entries of the roles the user holds, in the session's order from the
 * broadest to the most specific, then the user's own. ONE rule at every
 * place an overlay is read: base, then the roles in the order given, then
 * the user — the LAST layer that sets a thing wins, per thing (a page's
 * view, a cell's template, one setting). No inheritance between roles: the
 * host orders the list, because it knows who is also an admin. A role entry
 * has the tree's shape (`viewModelsSchema`), so it is read as it is.
 *
 * The person's own layer is MARKED as such (`own`): a role's entry is
 * written by the page's authors and may add what it likes, a person's own
 * arranges what the page gives them (given.ts, doc/ADR/0019-security.md).
 */
import type { UserViewModels, ViewModels, WidgetUserViewModel } from "@wirework/schema";
import type { Migrations } from "./migrations";
import { checkOverlay } from "./overlay";
import { deepMerge } from "./paths";
import { cellsOfView } from "./trees";

/**
 * The chain step for a layout inside a container cell: the cell's id, with
 * the layout's path when it is not the one `content` — `card-1`,
 * `tabs-1/tabs.0.content`. Chains join with "/".
 */
export const layoutChain = (container: string, layoutPath: string): string =>
  layoutPath === "content" ? container : `${container}/${layoutPath}`;

/**
 * The key of an inner cell in the overlays of its page: the chain to its
 * layout, then its id — `card-1/button`, `tabs-1/tabs.0.content/button`.
 */
export const innerCellKey = (container: string, layoutPath: string, cell: string): string =>
  `${layoutChain(container, layoutPath)}/${cell}`;

/** A container's cell and the layout taken inside it: where the cells of a nested layout stand. */
export interface ContainerPlace {
  /** The page's own name, however deep the layout is. */
  readonly page: string;
  /** The container as the page's overlays key it: `card-1`, `card-1/card-2`. */
  readonly key: string;
  readonly widget: string;
  readonly model: string;
  readonly template: string;
  readonly layoutPath: string;
  /** The layout itself, while the person's own layer has no setting of the widget: nothing of theirs can be in it, so it is the page's as it stands — one the widget makes in its code too. */
  readonly layout?: unknown;
}

/** Where a person's own layer is read: with which roles — undefined while they are not known —, and inside which container, none on the page itself. */
export interface OwnPlace {
  readonly roles: readonly string[] | undefined;
  readonly inside?: ContainerPlace;
}

/** One overlay as a page is read through it. `own` is on the PERSON'S layer alone, put there by `ownLayer` and never stored (the schemas are strict). */
export interface Layer extends UserViewModels {
  readonly own?: OwnPlace;
}

/** The overlays a page is read through, in the order they apply; the person's own is the last. */
export type Overlays = readonly Layer[];

/** The person's own overlay as a layer, with the roles they hold — undefined while nobody knows them: what the page gives them is measured by both. */
export const ownLayer = (userViewModels: UserViewModels, roles: readonly string[] | undefined): Layer => ({
  ...userViewModels,
  own: { roles },
});

/** Where the person's own layer stands, when there is one among the layers. */
export const ownPlace = (overlays: Overlays): OwnPlace | undefined => overlays.at(-1)?.own;

/**
 * The whole fold: the entries of the roles held (a role without an entry is
 * nothing), then the user's own overlay — as it was STORED: a document that
 * is refused (`checkOverlay`) makes no layer here, so nobody who reads the
 * page through its layers can read it all the same. `migrations` are the
 * formats this version reads; absent, format 1 alone.
 */
export const overlayLayers = (
  viewModels: ViewModels,
  roles: readonly string[] | undefined,
  userViewModels: UserViewModels | undefined,
  migrations?: Migrations,
): Overlays => {
  const { overlay } = checkOverlay(userViewModels, migrations);
  return [
    ...(roles ?? []).map((role) => viewModels.roles?.[role]).filter((entry) => entry !== undefined),
    ...(overlay === undefined ? [] : [ownLayer(overlay, roles)]),
  ];
};

/**
 * The layers as ONE VIEW of a page reads them: in every layer, what it
 * holds for that view alone (`viewCells.<view>` — a view's own layouts
 * inside its containers, doc/ADR/0006-page-views.md) merged over its `cells`.
 * The result has the overlays' own shape, so everything below — a cell's
 * settings, the layouts inside containers, validation — reads it unchanged.
 * A layer with nothing for the view is the layer itself.
 */
export const viewLayers = (overlays: Overlays, page: string, view: string | undefined): Overlays =>
  overlays.map((overlay) => {
    const entry = overlay.pages?.[page];
    const own = view === undefined ? undefined : cellsOfView(entry, view);
    if (entry === undefined || own === undefined) return overlay;
    const cells = { ...entry.cells };
    for (const [key, cell] of Object.entries(own)) {
      // The one cast: two cell entries merged key by key are a cell entry.
      cells[key] = deepMerge(cells[key], cell) as WidgetUserViewModel;
    }
    return { ...overlay, pages: { ...overlay.pages, [page]: { ...entry, cells } } };
  });

/** What every layer holds for one view alone, merged in order — what a COPY of that view takes along. Undefined when none has any. */
export const foldViewCells = (
  overlays: Overlays,
  page: string,
  view: string,
): Record<string, WidgetUserViewModel> | undefined =>
  overlays.reduce<Record<string, WidgetUserViewModel> | undefined>(
    // The one cast: maps of cell entries merged are a map of cell entries.
    (merged, overlay) =>
      deepMerge(merged, cellsOfView(overlay.pages?.[page], view)) as Record<string, WidgetUserViewModel> | undefined,
    undefined,
  );

/** The page views the layers choose, the LAST layer's first — candidates for `pickTemplate`. */
export const viewCandidates = (overlays: Overlays, page: string): string[] =>
  overlays
    .map((overlay) => overlay.pages?.[page]?.view)
    .filter((view) => view !== undefined)
    .reverse();

/** The widget templates the layers choose for one cell, the LAST layer's first. */
export const cellViewCandidates = (overlays: Overlays, page: string, cellId: string): string[] =>
  overlays
    .map((overlay) => overlay.pages?.[page]?.cells?.[cellId]?.view)
    .filter((view) => view !== undefined)
    .reverse();

/** Every layer's settings for one cell's template, merged in order — undefined when no layer has any. */
export const foldSettings = (overlays: Overlays, page: string, cellId: string, template: string): unknown =>
  overlays.reduce<unknown>(
    (merged, overlay) => deepMerge(merged, overlay.pages?.[page]?.cells?.[cellId]?.settings?.[template]),
    undefined,
  );
