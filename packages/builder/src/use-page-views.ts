/**
 * ALL page-views logic lives here (guidelines: render-only components): the
 * list of a page's views — the team's prebuilt templates, the roles' own and
 * the user's own — which one is shown, choosing another, and the five
 * things a user does with views: Save as (a copy of the shown one under a
 * new name), Rename and Delete (their own only), Share (the shown one as a
 * JSON file — the page's layout and the layouts inside its containers) and
 * Import (such a file, as a new view). doc/ADR/0006-page-views.md.
 *
 * Writes follow the EDIT TARGET, like every other edit: with the overlay on
 * a new view is the user's own; editing for a ROLE it is that role's
 * (doc/ADR/0012-roles.md); with
 * neither it is a prebuilt one — that is how an administrator ships
 * alternatives. Choosing a view for oneself is a preference and needs no
 * permission; choosing what a ROLE sees is an edit for that role, which
 * waits for Save (`chooseForRole`): a role's page is otherwise only looked
 * at. Making, renaming, deleting and importing one change a page and are gated
 * by `editLock`, exactly like Edit page. Every write goes through `commit`.
 *
 * The panel (a name to type, a JSON to read or paste) is state of this hook
 * too, so the component only renders it.
 */
import { useCallback, useMemo, useState } from "react";
import type { PageViewModel, UserViewModels, WidgetUserViewModel } from "@wirework/schema";
import {
  foldViewCells,
  overlayLayers,
  pageTemplates,
  putPageTemplate,
  putUserPageTemplate,
  putUserViewCells,
  removeUserPageTemplate,
  renameUserPageTemplate,
  resolveTemplate,
  selectUserPageView,
  shownView as viewShownBy,
  viewLayoutCells,
  type LayoutEngineRegistry,
  type WidgetRegistry,
} from "@wirework/engine";
import type { EditLock, ViewProblem, ViewsLock } from "./locks";
import {
  exportPageView,
  freeTemplateName,
  pageViewFile,
  pageViews,
  parsePageViewFile,
  templateNameProblem,
  type PageViewChoice,
  type ViewFileDoor,
} from "./page-views";
import type { Commit, EditableTrees } from "./use-commit";
import { reachesPage, sharedInside as sharedInsideOf, withCopy } from "./page-copy";
import {
  isUnnamedView,
  originalUserPage,
  overlayTargetOf,
  personalDocumentLock,
  roleOf,
  withoutRefusedPages,
  writtenBy,
  type EditTarget,
} from "./page-edits";
import type { SaveOutcome } from "./use-page-editing";

/** What the panel under the list is for. */
export type PageViewPanelKind = "save-as" | "rename" | "import" | "share";

export interface PageViewPanel {
  kind: PageViewPanelKind;
  /** The name typed (Save as, Rename; optional on Import — the file's name otherwise). */
  name: string;
  /** The JSON: read-only on Share, pasted on Import. */
  text: string;
  /** Why the last submit was refused, until the next change. */
  problem?: ViewProblem;
}

/**
 * What the last action that SUCCEEDED did, for a host to confirm it ("View “tight” saved"): its kind, the view's
 * name, and a number that grows with every success — the same action twice is two confirmations. `released`: what the
 * page refused of OTHER pages is gone, and this one is as it was stored.
 */
export interface PageViewDone {
  kind: "save-as" | "rename" | "import" | "delete" | "original" | "released";
  name: string;
  seq: number;
}

/** What a person has of their own on a page, as "Back to the original" takes it away — or leaves it. */
export interface CustomizedPage {
  /** They set something in the page's widgets: their versions share it, so it goes for all of them. */
  settings: boolean;
  /** Their versions without a name, which go. */
  unnamed: readonly string[];
  /** Their versions saved under a name, which stay — with their layout. */
  named: readonly string[];
  /**
   * What is stored is refused (doc/ADR/0019-security.md), and that locks every page: all that is stored for these
   * pages goes, and nothing else — the application may have one of them no more. `here`: this page is one of them;
   * else what the person has of their own here stays, and shows again.
   */
  refused?: { pages: readonly string[]; here: boolean };
}

/** Whether a view is the TARGET's own: the user's with the user target, the role's with that role's. None is the shared page's. */
const isOwn = (view: PageViewChoice, target: EditTarget): boolean =>
  target === "user" ? view.kind === "user" : view.kind === "role" && view.role === roleOf(target);

export interface PageViewsInput {
  /** THE write path (use-commit): every change of a view commits through it. */
  commit: Commit;
  /** Why pages cannot be changed right now — then views cannot be made, renamed, deleted or imported either. */
  editLock: EditLock | undefined;
  /** The widgets as registered: which of them hold layouts — what a shared view carries of its containers, and what an imported one may. */
  registry: WidgetRegistry;
  layoutEngines: LayoutEngineRegistry;
  page: string;
  trees: EditableTrees;
  /**
   * The trees as an open edit session SHOWS them (its changes replayed,
   * `usePageEditing().shownTrees`): Save as and Share copy what is on
   * screen, so pressing Save as with changes pending keeps them — in the
   * new view only. Not given: the trees as they are.
   */
  shownTrees?: EditableTrees | undefined;
  /** Where a new view goes and whose choice the list changes: `"user"` the user's own (the overlay on), a role's, or `"base"` a prebuilt one. */
  target: EditTarget;
  /**
   * The roles the page is shown AS (doc/ADR/0012-roles.md): the viewer's, or
   * the one edited for. Their templates are offered as the role's, their
   * chosen view is what the page falls back to.
   */
  roles?: readonly string[] | undefined;
  /** The view the PAGE shows (`usePageEditing().pageView` — the page's also while a layout inside a container is shown); undefined while the page does not resolve. */
  shown: string | undefined;
  /** The stored view an open edit is of (`usePageEditing().beganWith`): what a version that is not kept yet starts from. */
  beganWith?: string | undefined;
  /**
   * Choose the view a ROLE sees (`usePageEditing().chooseView`): an edit for the role, seen by nobody before Save.
   * Without it, and without the permission, the page seen as a role's is only looked at — the list is not offered.
   */
  chooseForRole?: ((name: string) => void) | undefined;
  /** Choosing, saving or deleting a view changes what is on screen: an open edit session ends, once it is written. */
  cancelEditing: () => void;
  /**
   * What reads a shared view of another data format (doc/ADR/0017-versioning-and-upgrades.md):
   * an older file is brought forward on Import, a newer one refused, and a
   * file shared says the format it is in. Absent: format 1 only.
   */
  door?: ViewFileDoor | undefined;
}

export function usePageViews({
  commit,
  editLock: hostLock,
  registry,
  layoutEngines,
  page,
  trees,
  shownTrees,
  target,
  roles,
  shown,
  beganWith,
  chooseForRole,
  cancelEditing,
  door,
}: PageViewsInput) {
  const role = roleOf(target);
  const migrations = door?.migrations;
  /** The overlay the target writes (use-page-editing's): none for the shared page. */
  const overlay = useMemo(() => overlayTargetOf(target, migrations), [target, migrations]);
  const views = useMemo(() => pageViews(trees, page, roles, migrations), [trees, page, roles, migrations]);
  /** The view on screen, as the list has it — in an edit that makes a version not kept yet, the one it began with. */
  const shownView = useMemo(() => {
    if (shown === undefined) return undefined;
    const own = target === "user" ? trees.userViewModels : undefined;
    const overlays = overlayLayers(trees.viewModels, roles, own, migrations);
    const listed = (name: string | undefined) => views.find((view) => view.name === name);
    return listed(shown) ?? listed(beganWith) ?? listed(viewShownBy(trees.viewModels, overlays, page));
  }, [views, shown, beganWith, trees, roles, target, page, migrations]);
  /** The roles that see another view than the shared page's: a change for everyone leaves their layout as it is. */
  const rolesApart = useMemo(() => {
    const { viewModels } = trees;
    const seenBy = (held?: readonly string[]) =>
      viewShownBy(viewModels, overlayLayers(viewModels, held, undefined), page);
    return Object.keys(viewModels.roles ?? {}).filter((name) => seenBy([name]) !== seenBy());
  }, [trees, page]);
  /** A role's open edit chose another of the views for it — which the role sees once it is saved, and not before. */
  const chosen =
    role !== undefined &&
    shownView?.name === shown &&
    shown !== viewShownBy(trees.viewModels, overlayLayers(trees.viewModels, roles, undefined), page);
  const taken = useMemo(() => views.map((view) => view.name), [views]);
  /**
   * The shown view AS IT IS ON SCREEN — an open session's changes included:
   * its template as its engine validated it, what a copy and a file are
   * made of, and what the layers hold for the view alone (the layouts
   * inside its containers), which a copy takes along.
   */
  const { shownTemplate, shownCells, sharedCells } = useMemo(() => {
    if (shown === undefined) return { shownTemplate: undefined, shownCells: undefined, sharedCells: undefined };
    const source = shownTrees ?? trees;
    const own = target === "user" ? source.userViewModels : undefined;
    const overlays = overlayLayers(source.viewModels, roles, own, migrations);
    // An edit of a prebuilt view is a view of the target's own in the session's trees: what is on screen is THAT one,
    // also while the host still names the view the session began on (a layout changed as text, ADR-0033).
    const name = (shownTrees === undefined ? undefined : viewShownBy(source.viewModels, overlays, page)) ?? shown;
    const template = resolveTemplate(layoutEngines, pageTemplates(source.viewModels, overlays, page)?.[name]).template;
    const cells = foldViewCells(overlays, page, name);
    return {
      shownTemplate: template,
      shownCells: cells,
      // A FILE carries of them what a view is: the layouts inside its containers, nothing beside.
      sharedCells:
        template === undefined
          ? undefined
          : viewLayoutCells({ registry, layoutEngines, viewModels: source.viewModels, overlays, page }, template, cells)
              .cells,
    };
  }, [registry, layoutEngines, trees, shownTrees, page, roles, target, shown, migrations]);

  // The user's own document takes no view and no choice while the page refuses it: it would be saved and never shown.
  const documentLock = useMemo(
    () => (target === "user" ? personalDocumentLock(trees.userViewModels, migrations) : undefined),
    [target, trees, migrations],
  );
  const editLock = hostLock ?? documentLock;
  const canManage = editLock === undefined;
  const mayChoose = target === "user" ? documentLock === undefined : canManage && chooseForRole !== undefined;
  const viewsLock: ViewsLock | undefined =
    views.length === 0 ? "no-page" : target === "base" ? "overlay-off" : mayChoose ? undefined : "look-only";
  const canRemove = canManage && shownView !== undefined && isOwn(shownView, target);
  /** An open edit holds changes of the TARGET's, by the trees it shows: the view they are made in keeps its name until Save. */
  const written = target === "user" ? "userViewModels" : "viewModels";
  const unsaved = shownTrees !== undefined && shownTrees[written] !== trees[written];
  const canRename = canRemove && !unsaved;
  const canShare = shownTemplate !== undefined;

  const [panel, setPanel] = useState<PageViewPanel | undefined>(undefined);
  const close = useCallback(() => setPanel(undefined), []);
  const [done, setDone] = useState<PageViewDone | undefined>(undefined);
  const succeeded = useCallback((kind: PageViewDone["kind"], name: string) => {
    setPanel(undefined);
    setDone((last) => ({ kind, name, seq: (last?.seq ?? 0) + 1 }));
  }, []);

  /** Commit what the target may write of both trees; and a change of its overlay — the user's own, or the role's entry. */
  const write = useCallback(
    (next: EditableTrees): SaveOutcome => (commit(writtenBy(target, next)) === false ? "refused" : "committed"),
    [commit, target],
  );
  const writeOverlay = useCallback(
    (update: (entry: UserViewModels) => UserViewModels): SaveOutcome =>
      // The locks above keep the shared page out.
      overlay === undefined ? "unchanged" : write(overlay.write(trees, update)),
    [overlay, trees, write],
  );
  /** What was written shows another page, and the open edit ends — once it IS written: refused, the edit is there with its changes. */
  const ending = useCallback(
    (outcome: SaveOutcome): SaveOutcome => {
      if (outcome === "committed") cancelEditing();
      return outcome;
    },
    [cancelEditing],
  );

  /** Another view: for oneself kept at once — a preference; for a role a change of an edit, which waits for Save. */
  const select = useCallback(
    (name: string): SaveOutcome => {
      if (viewsLock !== undefined) return "unchanged";
      if (role === undefined) return ending(writeOverlay((entry) => selectUserPageView(entry, page, name)));
      chooseForRole?.(name);
      return "unchanged";
    },
    [viewsLock, role, chooseForRole, ending, writeOverlay, page],
  );

  /**
   * An IMPORTED view, where the edit target says: the user's own or the
   * role's (and shown at once) — with the `cells` it holds for itself alone,
   * the layouts inside its containers — or a prebuilt one (whose containers
   * show the shared layouts: those are the widgets' templates).
   */
  const put = useCallback(
    (name: string, template: PageViewModel, cells?: Record<string, WidgetUserViewModel>): EditableTrees =>
      overlay === undefined
        ? { ...trees, viewModels: putPageTemplate(trees.viewModels, page, name, template) }
        : overlay.write(trees, (entry) =>
            putUserViewCells(putUserPageTemplate(entry, page, name, template), page, name, cells),
          ),
    [overlay, trees, page],
  );

  const openSaveAs = useCallback(() => {
    if (!canManage || shown === undefined) return;
    setPanel({ kind: "save-as", name: freeTemplateName(`${shown}-copy`, taken), text: "" });
  }, [canManage, shown, taken]);
  const openRename = useCallback(() => {
    if (!canRename || shown === undefined) return;
    // A version without a name is given its first one: there is none to begin with.
    setPanel({ kind: "rename", name: target === "user" && isUnnamedView(shown) ? "" : shown, text: "" });
  }, [canRename, shown, target]);
  const openImport = useCallback(() => {
    if (!canManage) return;
    setPanel({ kind: "import", name: "", text: "" });
  }, [canManage]);
  const openShare = useCallback(() => {
    if (shown === undefined || shownTemplate === undefined) return;
    const file = pageViewFile(page, shown, shownTemplate, door?.migrations.current(), sharedCells);
    setPanel({ kind: "share", name: shown, text: exportPageView(file) });
  }, [page, shown, shownTemplate, sharedCells, door]);

  const setName = useCallback((name: string) => {
    setPanel((current) => (current ? { kind: current.kind, name, text: current.text } : current));
  }, []);
  const setText = useCallback((text: string) => {
    setPanel((current) => (current ? { kind: current.kind, name: current.name, text } : current));
  }, []);

  const where = useMemo(
    () => ({ registry, layoutEngines, page, target, roles, migrations }),
    [registry, layoutEngines, page, target, roles, migrations],
  );
  const copying = panel?.kind === "save-as";
  /** The copy about to be saved for everyone changes the page they have now, too: a widget's words are every view's. */
  const copyReachesPage = useMemo(
    () => copying && target === "base" && shownTrees !== undefined && reachesPage(where, trees, shownTrees),
    [copying, target, shownTrees, where, trees],
  );

  /** What an open edit changed inside a card, which every version has: said beside a copy, or why there is none to make. */
  const sharedInside = useMemo(
    () => (shownTrees === undefined ? undefined : sharedInsideOf(where, trees, shownTrees)),
    [where, trees, shownTrees],
  );

  /**
   * What the open panel asks for, checked; a refusal stays on the panel, a success closes it. A UI that calls a view
   * nobody named by words of its own ("Original page") says which names those are: nobody gives a view one of them.
   */
  const submitUnless = useCallback(
    (isTitle: (name: string) => boolean) => {
      if (!panel) return;
      /** What is wrong with a name: of the user's own views also one an edit gives, which says "nobody named this". */
      const nameProblem = (name: string): ViewProblem | undefined =>
        (target === "user" && isUnnamedView(name)) || isTitle(name)
          ? { kind: "reserved-name", name }
          : templateNameProblem(name, taken);
      const refuse = (problem: ViewProblem) => setPanel({ ...panel, problem });
      /** Said to have succeeded only once it is written; refused, the panel stays, with why. */
      const settle = (kind: PageViewDone["kind"], view: string, outcome: SaveOutcome) =>
        outcome === "refused" ? refuse({ kind: "refused" }) : succeeded(kind, view);
      if (panel.kind === "share") return close();
      if (!canManage) return refuse({ kind: "permission" });
      const name = panel.name.trim();
      if (panel.kind === "rename") {
        if (shown === undefined || !canRename) return refuse({ kind: unsaved ? "unsaved-changes" : "no-view" });
        const problem = nameProblem(name);
        if (problem) return refuse(problem);
        return settle(
          "rename",
          name,
          writeOverlay((entry) => renameUserPageTemplate(entry, page, shown, name)),
        );
      }
      if (panel.kind === "save-as") {
        if (shownTemplate === undefined) return refuse({ kind: "no-view" });
        const problem = nameProblem(name);
        if (problem) return refuse(problem);
        // The edit ends with it, so everything the edit holds goes along — not the layout alone.
        const copy = { name, template: shownTemplate, cells: shownCells };
        return settle("save-as", name, ending(write(withCopy(where, trees, shownTrees ?? trees, copy))));
      }
      const parsed = parsePageViewFile(panel.text, layoutEngines, door);
      if ("problem" in parsed) return refuse(parsed.problem);
      if (parsed.file.page !== page) return refuse({ kind: "other-page", page: parsed.file.page });
      // The file is somebody else's: of its cells only the layouts inside this view's containers are taken — anything
      // beside them, a layout its engine refuses, or a cell the page does not have refuses the file
      // (doc/ADR/0019-security.md) — the page as those the view is for have it: for everyone no role counts, whoever imports.
      const own = target === "user" ? trees.userViewModels : undefined;
      const theirRoles = target === "base" ? [] : roles;
      const overlays = overlayLayers(trees.viewModels, theirRoles, own, migrations);
      const inside = viewLayoutCells(
        { registry, layoutEngines, viewModels: trees.viewModels, overlays, page, roles: theirRoles },
        parsed.file.template,
        parsed.file.cells,
      );
      const [beside] = inside.beside;
      if (beside !== undefined) return refuse({ kind: "not-a-layout", detail: beside });
      const [refused] = inside.problems;
      if (refused !== undefined) return refuse({ kind: "invalid-template", detail: refused });
      const [foreign] = inside.foreign;
      if (foreign !== undefined) return refuse({ kind: "foreign-cell", cell: foreign });
      // A view of the shared page has no layouts of its own inside containers: said, never dropped in silence.
      if (overlay === undefined && inside.cells !== undefined) {
        return refuse({ kind: "inner-layouts", containers: Object.keys(inside.cells) });
      }
      // A version nobody named, shared by somebody else: nobody names it here either, so it gets the name an edit would
      // give a view of this target — a free one, never in the place of a version that is there.
      const unnamed = name === "" && isUnnamedView(parsed.file.name);
      const given = name === "" ? parsed.file.name : name;
      const imported = unnamed ? freeTemplateName(overlay?.copyName ?? "shared-view", taken) : given;
      const problem = unnamed ? undefined : nameProblem(imported);
      if (problem) return refuse(problem);
      return settle("import", imported, ending(write(put(imported, parsed.file.template, inside.cells))));
    },
    [
      panel,
      close,
      succeeded,
      canManage,
      canRename,
      unsaved,
      shown,
      shownTrees,
      shownTemplate,
      shownCells,
      taken,
      write,
      writeOverlay,
      ending,
      page,
      put,
      where,
      registry,
      layoutEngines,
      trees,
      roles,
      target,
      overlay,
      door,
      migrations,
    ],
  );
  const submit = useCallback(() => submitUnless(() => false), [submitUnless]);

  /**
   * Delete a view of the target's own — the shown one, or the one a question named: another may be shown by the time it
   * is answered. The page goes back to its default. Answers what became of it, as Save does: refused, nothing else says so.
   */
  const remove = useCallback(
    (name: string | undefined = shown): SaveOutcome => {
      const asked = views.find((view) => view.name === name);
      if (asked === undefined || !isOwn(asked, target)) return "unchanged";
      if (!canManage) return "refused";
      const outcome = ending(writeOverlay((entry) => removeUserPageTemplate(entry, page, asked.name)));
      if (outcome === "committed") succeeded("delete", asked.name);
      return outcome;
    },
    [canManage, views, target, shown, ending, writeOverlay, page, succeeded],
  );

  /** The user's document without the pages it is refused for, where that is the way out of it (page-edits.ts) — from every page. */
  const wayOut = useMemo(
    () => (documentLock === undefined ? undefined : withoutRefusedPages(trees.userViewModels, migrations)),
    [documentLock, trees, migrations],
  );
  /** What the user changed on this page for themselves — for nobody else there is a page of one's own to give back. */
  const customized = useMemo((): CustomizedPage | undefined => {
    if (wayOut !== undefined) {
      const { pages } = wayOut;
      return { settings: false, unnamed: [], named: [], refused: { pages, here: pages.includes(page) } };
    }
    const own = target === "user" ? overlay?.read(trees).pages?.[page] : undefined;
    const settings = Object.keys(own?.cells ?? {}).length > 0;
    if (own === undefined || (shownView?.kind !== "user" && !settings)) return undefined;
    const names = Object.keys(own.templates ?? {});
    return {
      settings,
      unnamed: names.filter(isUnnamedView),
      named: names.filter((name) => !isUnnamedView(name)),
    };
  }, [target, overlay, trees, page, shownView, wayOut]);

  /**
   * "Back to the original": the page as everybody — or everybody with the user's roles — has it. Answers as `remove`
   * does. It is the one change a document takes that the page refuses: what is stored for the pages it is refused for
   * goes, unread, and nothing else is touched — also when this page is none of them (doc/ADR/0026-customization-ux.md).
   * Whoever may not edit has no way out of it either.
   */
  const canGoBack = canManage || (wayOut !== undefined && editLock === documentLock);
  const backToOriginal = useCallback((): SaveOutcome => {
    if (customized === undefined) return "unchanged";
    if (!canGoBack) return "refused";
    const outcome = ending(
      wayOut === undefined
        ? writeOverlay((entry) => originalUserPage(entry, page))
        : write({ ...trees, userViewModels: wayOut.document }),
    );
    if (outcome === "committed") succeeded(customized.refused?.here === false ? "released" : "original", page);
    return outcome;
  }, [canGoBack, customized, wayOut, ending, writeOverlay, write, trees, page, succeeded]);

  return {
    views,
    /** What is the user's own on this page, while they see any of it — or what of theirs is refused, on whichever page. */
    customized,
    /** The way back is open: whoever may edit has it, also out of what the page refuses. */
    canGoBack,
    backToOriginal,
    shown: shownView,
    /** `shown` was chosen for the role in the open edit, and is what the role will see: nobody does before Save. */
    chosen,
    /** The roles whose page is another than the shared one, which a change for everyone therefore does not move. */
    rolesApart,
    viewsLock,
    editLock,
    canManage,
    /** The shown view's own name can be changed: it is the target's, and no edit of it is open with changes (`unsaved`). */
    canRename,
    unsaved,
    canRemove,
    canShare,
    select,
    panel,
    openSaveAs,
    openRename,
    openImport,
    openShare,
    setName,
    setText,
    submit,
    submitUnless,
    /** While a name for a copy is asked for: saved for everyone, it changes the page they have now, too. */
    copyReachesPage,
    /**
     * An open edit changed what is inside a card, which every version has: `also` beside what a copy would keep apart,
     * or `alone` — then a copy and the version it is made from would be the same, and Save is the one way to keep it.
     */
    sharedInside,
    remove,
    close,
    /** The last action that succeeded, to confirm it to the user. */
    done,
    /** The page the views are of: a shared view's file is named after it. */
    page,
  };
}

export type PageViewsState = ReturnType<typeof usePageViews>;
export type { PageViewChoice };
