/**
 * The edit SESSION (guidelines: render-only components, logic in hooks):
 * ONE per page, engine-agnostic. "Edit page" opens it; every move/resize
 * (the engine's change payload), widget edit and cell removal becomes a
 * pure op (page-edits.ts); the page renders the store's CURRENT trees with
 * the ops replayed on top (so an inspector edit made meanwhile shows
 * through — live rebase); Save commits that replayed result, Cancel drops
 * the ops. Nothing is written until Save.
 *
 * What the ops do — the three targets, the location inside containers, how
 * the shared page and an overlay's own copy are written — is page-edits.ts;
 * this hook holds the state (the ops, the selected cell), resolves the plan
 * of the shown layout, gates every edit on the session and the permission,
 * and hands each op the context it is made from. Every op remembers where
 * it was made, and the editor closes when the target or the location moves
 * under it — so a session survives a change of `at`; a host still ends it
 * first (save or cancel), because a session left open locks Add on every
 * layout.
 */
import { useCallback, useMemo, useState } from "react";
import type { WidgetBindings } from "@wirework/schema";
import {
  shownView,
  widgetTemplates,
  type ActionRegistry,
  type AppearanceRegistry,
  type LayoutEngineRegistry,
  type Migrations,
  type PredicateRegistry,
  type ResolvedCell,
  type WidgetRegistry,
} from "@wirework/engine";
import { usePagePlan } from "@wirework/react";
import {
  chained,
  changeLayoutOp,
  holdsOwnLayout,
  layersOf,
  personalDocumentLock,
  plannedInput,
  removeCellOp,
  resetLayoutOp,
  roleOf,
  sameTarget,
  saveWidgetOp,
  setCellViewOp,
  wrapCellOp,
  type EditContext,
  type EditLocation,
  type EditTarget,
  type Op,
} from "./page-edits";
import {
  readStructure,
  structureIn,
  structureMeaning,
  structureText,
  type StructureMeaning,
  type StructureReading,
} from "./page-structure";
import type { BuilderNaming } from "./use-builder";
import type { Commit, EditableTrees } from "./use-commit";
import type { EditableCell } from "./use-widget-editor";
import type { WidgetSettings } from "./form-drafts";

/** The widget templates a cell may use, the one it shows, and the choice — the overlay's `view` for the cell. */
export interface TemplateChoice {
  names: readonly string[];
  chosen: string;
  choose: (name: string) => void;
}

/**
 * What Save did: the session's changes were COMMITTED (and handed to the
 * host), there was nothing to commit (no session, or one that changed
 * nothing), or the permission REFUSED it — the session ends either way, and
 * the host decides what to say and whether to reload.
 */
export type SaveOutcome = "committed" | "unchanged" | "refused";

/** One edit of the session, and the layout it was made in. */
interface Step {
  op: Op;
  layout: Pick<EditLocation, "at" | "target">;
  /** The cell whose widget it changes — its settings, its template —; absent when it changes the layout: what is moved, taken out, wrapped. */
  cell?: string | undefined;
}

const replayed = (trees: EditableTrees, steps: readonly Step[]): EditableTrees =>
  steps.reduce((current, { op }) => op(current), trees);

export interface PageEditingInput {
  /** THE write path (use-commit): the session commits through it, never to a store itself. */
  commit: Commit;
  /**
   * Whether this user may change pages at all. Gating the BUTTON is not
   * enough: a session must not open, and must not commit, without it.
   * Required: a builder never assumes it may write.
   */
  canEdit: boolean;
  registry: WidgetRegistry;
  layoutEngines: LayoutEngineRegistry;
  actions: ActionRegistry;
  /** The predicates a cell's `when` may name; the standard ones alone when absent. */
  predicates?: PredicateRegistry | undefined;
  /** The appearances a cell's `appear` and `disappear` may name; the standard ones alone when absent. */
  appearances?: AppearanceRegistry | undefined;
  /** The data formats this version reads (doc/ADR/0017-versioning-and-upgrades.md): a tree of another is not shown as if it were today's. */
  migrations?: Migrations | undefined;
  page: string;
  /** The layout edited: the page's own when absent, else the one inside the containers chained here. */
  at?: string | undefined;
  /** Where edits go — and whether the user overlay is on: it is, exactly for the user's target. */
  target: EditTarget;
  /**
   * The roles the page is shown AS (doc/ADR/0012-roles.md): the viewer's, in
   * the session's order — or, editing for a role, the application's roles
   * up to it. Their entries are read between the base and the user's overlay.
   */
  roles?: readonly string[] | undefined;
  trees: EditableTrees;
  /**
   * What a builder calls the things it creates (use-builder.ts) — and so
   * where its widget templates live: removing the last cell that uses one
   * takes the template with it, and "wrap in a container" makes one;
   * templates outside that namespace are the page author's and are never
   * touched.
   */
  naming: BuilderNaming;
  /**
   * Whether the widget editor may save WIRING from an overlay's session —
   * an administrator's: the ports, reactions and condition go into the
   * shared template, for everyone; the settings stay the target's. Absent:
   * an overlay's session saves settings only (the host locks the wiring
   * fields: `bindingsLocked`).
   */
  rewires?: boolean | undefined;
}

export function usePageEditing({
  commit,
  canEdit: permitted,
  registry,
  layoutEngines,
  actions,
  predicates,
  appearances,
  migrations,
  page,
  at,
  target,
  roles,
  trees,
  naming,
  rewires = false,
}: PageEditingInput) {
  /** The user's own document takes no edit while the page refuses it: it would be saved and never shown. */
  const canEdit =
    permitted && (target !== "user" || personalDocumentLock(trees.userViewModels, migrations) === undefined);
  /** null = view mode; [] = an open session with nothing changed yet. */
  const [ops, setOps] = useState<Step[] | null>(null);
  /** Which session is open, counted: one that follows another at once — an engine chosen, a widget added — is a new one. */
  const [session, setSession] = useState(0);
  /** The cell the editor is open on, with where it was opened: another target or location closes it. */
  const [selected, setSelected] = useState<{ cellId: string; target: EditTarget; at: string | undefined } | null>(null);

  /** The store's current trees with the session's ops replayed — live rebase. */
  const shown = useMemo(() => replayed(trees, ops ?? []), [ops, trees]);
  const where = useMemo<EditLocation>(
    () => ({ layoutEngines, page, at, target, roles, migrations }),
    [layoutEngines, page, at, target, roles, migrations],
  );
  const planned = useMemo(() => plannedInput(where, shown), [where, shown]);
  const plan = usePagePlan({ ...planned, registry, layoutEngines, actions, predicates, appearances, migrations });
  const activeView = plan.problem === undefined ? plan.view : undefined;
  /** The PAGE's view, also while a layout inside a container is the one shown (its plan has a view of its own). */
  const pageView = useMemo(
    () => (at === undefined ? activeView : shownView(shown.viewModels, layersOf(where, shown), page)),
    [at, activeView, shown, where, page],
  );
  const engine = plan.problem === undefined ? plan.engine : undefined;
  const cells = useMemo<readonly ResolvedCell[]>(() => (plan.problem === undefined ? plan.cells : []), [plan]);
  /** What every op is made from: the location, the widgets, the naming, and the view the shown layout resolved to. */
  const ctx = useMemo<EditContext>(
    () => ({ ...where, registry, naming, view: activeView }),
    [where, registry, naming, activeView],
  );

  const editingCell = useMemo<EditableCell | undefined>(() => {
    if (!selected || !sameTarget(selected.target, target) || selected.at !== at) return undefined;
    const cell = cells.find((candidate) => candidate.key === selected.cellId);
    return cell?.definition ? { ...cell, definition: cell.definition } : undefined;
  }, [cells, selected, target, at]);

  /**
   * Every edit is gated the same way, whatever control triggered it: there
   * must be an open session, and this user must be allowed to edit. `push`
   * repeats the session check so that no op can ever land outside one.
   */
  const inSession = ops !== null;
  const mayEdit = inSession && canEdit;
  const push = useCallback((op: Op | undefined, layout: Step["layout"], cell?: string) => {
    if (op !== undefined) setOps((current) => (current ? [...current, { op, layout, cell }] : current));
  }, []);

  /* The shown layout as TEXT (doc/ADR/0033-page-structure-as-text.md): what it says, and what it says as it is saved. */
  const layoutText = useMemo(() => (plan.problem === undefined ? structureText(plan.template) : undefined), [plan]);
  // The saved layout is read from the trees the edits are kept on top of, and once a session: with no edit it is the shown one.
  const edited = ops !== null && ops.length > 0;
  const layoutBefore = useMemo(
    () => (edited ? structureIn(trees, where, registry, { actions, predicates, appearances, migrations }) : undefined),
    [edited, trees, where, registry, actions, predicates, appearances, migrations],
  );
  const savedLayoutText = edited ? layoutBefore?.text : layoutText;
  /**
   * What the session changed BESIDE the shown layout: a widget's settings, the template it shows. It is all there is
   * once the layout is the saved one again — a widget dragged there and back, each change undone in the text —: then
   * nothing of the layout is written, and an overlay gets no view of its own that is the one it was made from.
   */
  const beside = useMemo(
    () =>
      (ops ?? []).filter(
        ({ layout, cell }) => cell !== undefined || layout.at !== at || !sameTarget(layout.target, target),
      ),
    [ops, at, target],
  );
  /** The trees with those alone: what a widget the text puts back comes back with. */
  const saved = useMemo(() => replayed(trees, beside), [trees, beside]);
  /**
   * Those there still is something of in the saved layout: the settings of a card that this edit made, and that is gone
   * with the layout's other changes, are nobody's.
   */
  const left = useMemo(
    () =>
      beside.filter(
        ({ layout, cell }) =>
          cell === undefined ||
          layout.at !== at ||
          !sameTarget(layout.target, target) ||
          layoutBefore?.cells.has(cell) !== false,
      ),
    [beside, at, target, layoutBefore],
  );
  const changes = ops !== null && layoutText !== undefined && layoutText === savedLayoutText ? left : ops;

  /* ---- session ---- */

  const startEditing = useCallback(() => {
    if (!canEdit) return;
    setSelected(null);
    setOps([]);
    setSession((count) => count + 1);
  }, [canEdit]);
  /** Save what was changed, with one last edit that is not among the session's yet: the layout changed as text. */
  const finish = useCallback(
    (steps: readonly Step[] | null, last?: Op): SaveOutcome => {
      // Gated here too: a session opened before the permission changed must
      // not be able to write after it. And only a session that CHANGED
      // something commits — an untouched one has nothing to ask the host to
      // persist (`steps` is `[]`, not null, while a session is open).
      let outcome: SaveOutcome;
      if (steps === null || (steps.length === 0 && last === undefined)) outcome = "unchanged";
      else if (!canEdit) outcome = "refused";
      else {
        const next = replayed(trees, steps);
        commit(last === undefined ? next : last(next));
        outcome = "committed";
      }
      setOps(null);
      setSelected(null);
      return outcome;
    },
    [canEdit, trees, commit],
  );
  // Takes nothing: a host may give it to a button as it is, and a press is no edit.
  const save = useCallback(() => finish(changes), [finish, changes]);
  /** … `undefined` for a text that is the saved layout again: what the session did to the layout is undone. */
  const saveWith = useCallback(
    (last: Op | undefined) => (last === undefined ? finish(left) : finish(ops, last)),
    [finish, left, ops],
  );
  const cancel = useCallback(() => {
    setOps(null);
    setSelected(null);
  }, []);

  /* ---- edits: gate, then the op (page-edits.ts) ---- */

  const changeLayout = useCallback(
    (change: unknown) => {
      if (!mayEdit) return;
      // The engine's own validator first: a payload that does not fit (a
      // renderer's bug, a host's) throws at the moment it is made and never
      // becomes an op — a session must not count a change that changes nothing.
      const plugin = engine === undefined ? undefined : layoutEngines.get(engine);
      if (plugin) push(changeLayoutOp(ctx, plugin.change.parse(change)), ctx);
    },
    [mayEdit, engine, layoutEngines, ctx, push],
  );

  /* The shown layout changed as text: what a changed one would do, the change — `undefined` for the saved one again. */
  const readLayout = useCallback(
    (text: string): StructureReading =>
      readStructure(text, { ctx, shown, saved, plan, checks: { actions, predicates, appearances, migrations } }),
    [ctx, shown, saved, plan, actions, predicates, appearances, migrations],
  );
  const readMeaning = useCallback(
    (text: string): StructureMeaning | undefined => structureMeaning(text, layoutEngines, plan),
    [layoutEngines, plan],
  );
  const changeWhole = useCallback(
    (op: Op | undefined) => {
      if (!mayEdit) return;
      if (op === undefined) setOps(left);
      else push(op, ctx);
    },
    [mayEdit, left, ctx, push],
  );

  const removeCellById = useCallback(
    (cellId: string) => {
      if (!mayEdit) return;
      setSelected((current) => (current?.cellId === cellId ? null : current));
      push(removeCellOp(ctx, cellId), ctx);
    },
    [mayEdit, ctx, push],
  );

  const wrapCell = useCallback(
    (cellId: string, widget: string) => {
      if (!mayEdit) return;
      const op = wrapCellOp(ctx, cellId, widget);
      if (op === undefined) return;
      setSelected(null);
      push(op, ctx);
    },
    [mayEdit, ctx, push],
  );

  /** "Reset to original": the target's own layouts inside a container cell go; it shows the layers' below again. */
  const resetLayout = useCallback(
    (cellId: string) => {
      const widget = cells.find((cell) => cell.key === cellId)?.widget;
      if (mayEdit && widget !== undefined) push(resetLayoutOp(ctx, cellId, widget), ctx, cellId);
    },
    [mayEdit, cells, ctx, push],
  );
  /** The container cells of the shown layout that hold a layout of the target's own — the ones Reset has something to do for. */
  const ownLayoutCells = useMemo(
    () => cells.filter((cell) => holdsOwnLayout(ctx, shown, cell.key, cell.widget)).map((cell) => cell.key),
    [cells, ctx, shown],
  );

  const saveWidget = useCallback(
    (cell: EditableCell, bindings: WidgetBindings, settings: WidgetSettings) => {
      if (!mayEdit || cell.template === undefined) return;
      push(saveWidgetOp(ctx, { ...cell, template: cell.template }, bindings, settings, rewires), ctx, cell.key);
      setSelected(null);
    },
    [mayEdit, ctx, push, rewires],
  );

  const setCellView = useCallback(
    (cellId: string, view: string | undefined) => {
      if (mayEdit) push(setCellViewOp(ctx, cellId, view), ctx, cellId);
    },
    [mayEdit, ctx, push],
  );
  /** The templates the editing cell's widget has, for a ROLE's editor to choose from — undefined when there is nothing to choose. */
  const templateChoice = useMemo<TemplateChoice | undefined>(() => {
    const cell = editingCell;
    if (cell?.template === undefined || roleOf(target) === undefined) return undefined;
    const names = Object.keys(widgetTemplates(shown.viewModels, cell.model) ?? {});
    return names.length > 1
      ? { names, chosen: cell.template, choose: (name) => setCellView(cell.key, name) }
      : undefined;
  }, [editingCell, target, shown.viewModels, setCellView]);

  const selectCell = useCallback(
    (cellId: string) => {
      if (mayEdit) setSelected({ cellId, target, at });
    },
    [mayEdit, target, at],
  );
  const clearCell = useCallback(() => setSelected(null), []);

  return {
    plan,
    /** What every op is made from — for a host whose builder places widgets for the same target (useBuilder's `context`). */
    context: ctx,
    /** The name the shown layout renders under: the page's, or the nested one of a layout inside a container. */
    layoutPage: chained(page, at),
    shownViewModels: shown.viewModels,
    shownUserViewModels: target === "user" ? shown.userViewModels : undefined,
    /** Both trees with the session's ops replayed — what a copy of the shown view is made of (usePageViews' `shownTrees`). */
    shownTrees: shown,
    activeView,
    pageView,
    engine,
    cells,
    editing: inSession,
    /** The open session's number: what belongs to a session — its text — ends with it, also when the next one follows at once. */
    session,
    /** The open session's changes (0 when nothing changed yet, and when the layout is the saved one again). */
    pendingChanges: changes?.length ?? 0,
    /** Those that are not of the shown layout: what is left when its text is the saved one again. */
    changesBeside: left.length,
    startEditing,
    save,
    saveWith,
    cancel,
    changeLayout,
    layoutText,
    /** The same layout as it is saved, without the session's edits: what a changed text is compared with. */
    savedLayoutText,
    readLayout,
    readMeaning,
    changeWhole,
    removeCellById,
    wrapCell,
    resetLayout,
    ownLayoutCells,
    editingCell,
    selectCell,
    clearCell,
    saveWidget,
    setCellView,
    templateChoice,
  };
}
