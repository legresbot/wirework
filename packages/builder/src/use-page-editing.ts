/**
 * The edit SESSION (guidelines: render-only components, logic in hooks):
 * ONE per page, engine-agnostic. "Customize" opens it; every move/resize
 * (the engine's change payload), widget edit and cell removal becomes a
 * pure op (page-edits.ts); the page renders the store's CURRENT trees with
 * the ops replayed on top (so an inspector edit made meanwhile shows
 * through — live rebase); Save commits that replayed result, Cancel drops
 * the ops, Undo the last one (use-edit-history.ts). Nothing is written
 * until Save — a widget that is added (page-cells.ts) no more than a moved
 * one.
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
import { useCallback, useMemo, useRef, useState } from "react";
import type { PageViewModel, WidgetBindings } from "@wirework/schema";
import {
  pageTemplates,
  resolveCells,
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
  chooseViewOp,
  holdsOwnLayout,
  isEveryones,
  layersOf,
  plannedInput,
  removeCellOp,
  replaceLayoutOp,
  resetLayoutOp,
  roleOf,
  saveWidgetOp,
  setCellViewOp,
  wrapCellOp,
  writtenBy,
  type EditContext,
  type EditLocation,
  type EditTarget,
  type Op,
} from "./page-edits";
import { hiddenCells, lastingCells, layoutIn, newWidget, placeOf, placeWidgetOp, restoreCellOp } from "./page-cells";
import { asEdited, asSaved, idAsSaved, placedIds, takenMeanwhile } from "./page-ids";
import { readStructure, structureText, type StructureReading } from "./page-structure";
import { sameContent } from "./same-content";
import type { BuilderNaming, PlacedWidget } from "./use-builder";
import type { Commit, EditableTrees } from "./use-commit";
import { useEditHistory, type ChangeNote } from "./use-edit-history";
import { useOpenEditor } from "./use-open-editor";
import type { EditableCell, FinishedWidget } from "./use-widget-editor";
import type { WidgetSettings } from "./form-drafts";

/** The widget templates a cell may use, the one it shows, and the choice — the overlay's `view` for the cell. */
export interface TemplateChoice {
  names: readonly string[];
  chosen: string;
  choose: (name: string) => void;
}

/**
 * What Save did: the session's changes were COMMITTED (and handed to the
 * host), there was nothing to commit (no session, or one whose changes come
 * to nothing), the permission — or the write path — REFUSED it, or what is
 * typed is INVALID: a widget's form that is not finished, a text with a
 * problem. After the last two the session stays open with everything in it,
 * and Cancel is the way out. The host decides what to say and whether to
 * reload.
 */
export type SaveOutcome = "committed" | "unchanged" | "refused" | "invalid";

/** The trees before the session's first change and after each: the last is what the page shows. */
const statesOf = (trees: EditableTrees, steps: readonly { op: Op }[]): EditableTrees[] =>
  steps.reduce<EditableTrees[]>((states, { op }) => [...states, op(states.at(-1) ?? trees)], [trees]);

/** Whom a page is shown and edited for. */
interface Audience {
  /** Where edits go — and whether the user overlay is on: it is, exactly for the user's target. */
  target: EditTarget;
  /**
   * The roles the page is shown AS (doc/ADR/0012-roles.md): the viewer's, in
   * the session's order — or, editing for a role, the application's roles
   * up to it. Their entries are read between the base and the user's overlay.
   */
  roles?: readonly string[] | undefined;
}

export interface PageEditingInput extends Audience {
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
   * Whether the widget editor may save WIRING from a ROLE's session — an
   * administrator's: the ports, reactions and condition go into the shared
   * template, for everyone; the settings stay the role's. Absent, and
   * always in an edit for oneself: settings only, and the editor locks the
   * wiring (`editingCell.wiring`).
   */
  rewires?: boolean | undefined;
}

export function usePageEditing({
  commit,
  canEdit,
  registry,
  layoutEngines,
  actions,
  predicates,
  appearances,
  migrations,
  page,
  at,
  trees,
  naming,
  rewires = false,
  ...asked
}: PageEditingInput) {
  /** The session's changes, as a person counts them; `steps` is null in view mode, [] while nothing is changed yet. */
  const history = useEditHistory();
  const { steps, begin, end, push: record, report, undo: takeBack, redo: bringBack, forgetUndone } = history;
  /** The cell the last change BROUGHT — a widget added, one shown again —, for a host to lead the eye to; a new object each time. */
  const [arrived, setArrived] = useState<{ cellId: string } | undefined>(undefined);
  /** Which session is open, counted: one that follows another at once — an engine chosen, a widget added — is a new one. */
  const [session, setSession] = useState(0);
  /**
   * Whom the open session is for: as it was asked for when it began, until it ends. Who is signed in, or what they
   * hold, may change meanwhile — what was changed for one is never saved for another. (Taken in the render that
   * follows: a host that picks an audience and begins its edit in one press has both by then.)
   */
  const [begun, setBegun] = useState<Audience & { session: number }>();
  if (steps !== null && begun?.session !== session) {
    setBegun({ session, target: asked.target, roles: asked.roles });
  }
  const { target, roles } = steps !== null && begun?.session === session ? begun : asked;
  /** A widget is set up in the host's form for new ones and not on the page yet: it goes with the session, so it is asked about. */
  const [unplaced, setUnplaced] = useState(false);

  const where = useMemo<EditLocation>(
    () => ({ layoutEngines, page, at, target, roles }),
    [layoutEngines, page, at, target, roles],
  );
  /**
   * The store's current trees with the session's ops replayed — live rebase. An id the session gave a widget it added
   * may be somebody else's in the store by now: theirs goes by another one here, and has its own in what is saved.
   */
  const takenIds = useMemo(() => {
    const added = (steps ?? []).flatMap((step) => step.added ?? []);
    if (added.length === 0) return [];
    const onPage = layoutIn(where, trees)?.cells.map((cell) => cell.id) ?? [];
    return takenMeanwhile(naming, added, [...placedIds(naming, trees), ...onPage]);
  }, [steps, naming, trees, where]);
  const base = useMemo(() => asEdited(trees, takenIds), [trees, takenIds]);
  const states = useMemo(() => statesOf(base, steps ?? []), [steps, base]);
  const shown = states.at(-1) ?? base;
  const savedId = useCallback((cellId: string) => idAsSaved(cellId, takenIds), [takenIds]);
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

  /** An overlay takes settings alone: wiring is written on the shared page — and by a ROLE's edit that `rewires`, for everyone. */
  const writesWiring = target === "base" || (rewires && target !== "user");
  const editable = useCallback(
    (cellId: string): EditableCell | undefined => {
      const cell = cells.find((candidate) => candidate.key === cellId);
      if (!cell?.definition) return undefined;
      const found = { ...cell, definition: cell.definition };
      if (!writesWiring) return { ...found, wiring: "locked" };
      const everyones = cell.template !== undefined && isEveryones(ctx, base, cell.model, cell.template);
      return everyones ? { ...found, wiring: "everyones" } : found;
    },
    [cells, writesWiring, ctx, base],
  );

  /**
   * Every edit is gated the same way, whatever control triggered it: there
   * must be an open session, and this user must be allowed to edit. `push`
   * repeats the session check so that no op can ever land outside one.
   */
  const inSession = steps !== null;
  const mayEdit = inSession && canEdit;
  const push = useCallback(
    (op: Op | undefined, { brings, ...note }: ChangeNote & { brings?: string } = {}) => {
      if (op === undefined) return;
      record(op, note);
      setArrived(brings === undefined ? undefined : { cellId: brings });
    },
    [record],
  );

  /** What a widget's form comes to. Told that the wiring was left alone (`rewired`), it writes none. */
  const widgetChange = useCallback(
    (cell: EditableCell, { bindings, settings, rewired }: FinishedWidget) => {
      const { model, template } = cell;
      if (template === undefined) return undefined;
      const wires = rewires && rewired;
      return {
        op: saveWidgetOp(ctx, { ...cell, template }, bindings, settings, wires),
        note: wires ? { wires: { model, template } } : {},
      };
    },
    [ctx, rewires],
  );
  const editor = useOpenEditor({ at, revision: history.revision, editable, changeOf: widgetChange, push });
  const {
    editingCell,
    typed,
    since,
    waiting,
    unfinished,
    point,
    take: takeTyped,
    settle: settleTyped,
    leave: leaveCell,
    close: clearCell,
  } = editor;
  const pending = (steps?.length ?? 0) + (typed ? 1 : 0) + (inSession && unplaced ? 1 : 0);

  /** The shown trees with what is typed in the open editor: what is saved, and what is said of it, goes by these. */
  const withTyped = useMemo(() => (waiting === undefined ? shown : waiting.op(shown)), [waiting, shown]);
  /** The trees as Save would write them now — with one edit more, when there is one that is not the session's yet. */
  const wouldSave = useCallback(
    (last?: Op) => asSaved(last === undefined ? withTyped : last(withTyped), takenIds),
    [withTyped, takenIds],
  );

  /** Whether a role's session changed what a widget reads or does where that is everyone's (`rewires`): Save then reaches them. */
  const reachesEveryone = useMemo(
    () =>
      [...(steps ?? []), waiting?.note ?? {}].some(({ wires }: ChangeNote) => {
        if (wires === undefined || !isEveryones(ctx, base, wires.model, wires.template)) return false;
        const [before, now] = [base, withTyped].map(
          (source) => widgetTemplates(source.viewModels, wires.model)?.[wires.template],
        );
        return !sameContent(before, now);
      }),
    [steps, waiting, ctx, base, withTyped],
  );

  /* ---- session ---- */

  /** Whether the session is open NOW: one press may end it and go on to what saves first, before the next render. */
  const open = useRef(false);
  const startEditing = useCallback(() => {
    if (!canEdit) return;
    clearCell();
    setArrived(undefined);
    open.current = true;
    begin();
    setSession((count) => count + 1);
  }, [canEdit, clearCell, begin]);
  const cancel = useCallback(() => {
    open.current = false;
    end();
    clearCell();
  }, [end, clearCell]);
  /** Save, with one last edit that is not among the session's yet: the layout changed as text — or a text it cannot take. */
  const finish = useCallback(
    (last: Op | "invalid" | undefined): SaveOutcome => {
      if (!open.current) return "unchanged";
      // Not finished, what is typed is nowhere but in its form: the session waits for it.
      if (last === "invalid" || unfinished) {
        point();
        return "invalid";
      }
      // Gated here too: a session opened before the permission changed must
      // not be able to write after it. And only a session that CHANGED
      // something commits — an untouched one has nothing to ask the host to
      // persist (`steps` is `[]`, not null, while a session is open; and its
      // changes may come to nothing: a widget moved there and back).
      // "Saved" is said of what was written, and of nothing else.
      const next = writtenBy(target, wouldSave(last));
      const changed = pending > 0 || last !== undefined;
      let outcome: SaveOutcome;
      if (changed && !canEdit) outcome = "refused";
      else if (!changed || sameContent(next, writtenBy(target, trees))) outcome = "unchanged";
      else outcome = commit(next) === false ? "refused" : "committed";
      // Refused, the changes are nowhere but here: the session keeps them.
      if (outcome !== "refused") cancel();
      return outcome;
    },
    [pending, unfinished, point, canEdit, wouldSave, trees, target, commit, cancel],
  );
  // Takes nothing: a host may give it to a button as it is, and a press is no edit.
  const save = useCallback(() => finish(undefined), [finish]);
  const saveWith = useCallback((last: Op | "invalid") => finish(last), [finish]);

  /**
   * The last change taken back, the others stay — and brought again. An editor open on a cell closes: the cell may be
   * gone. Only a form that is not finished, and was begun before the change in question, stays with what is in it.
   */
  const { lastDone = 0, lastUndone = 0 } = history;
  const undo = useCallback(() => {
    setArrived(undefined);
    if (unfinished && lastDone > since) return takeBack();
    // What is typed is the newest change: taken along first, so that Redo brings it. Not finished, it is just let go.
    takeTyped();
    clearCell();
    if (!unfinished) takeBack();
  }, [unfinished, lastDone, since, takeTyped, clearCell, takeBack]);
  /** What is typed was typed since: a new change, which lets go what was taken back before it. */
  const canRedo = history.canRedo && (!typed || lastUndone > since);
  const redo = useCallback(() => {
    if (!canRedo) return;
    if (!typed) clearCell();
    setArrived(undefined);
    bringBack();
  }, [canRedo, typed, clearCell, bringBack]);

  /* ---- edits: gate, then the op (page-edits.ts) ---- */

  const changeLayout = useCallback(
    (change: unknown) => {
      if (!mayEdit) return;
      // The engine's own validator first: a payload that does not fit (a
      // renderer's bug, a host's) throws at the moment it is made and never
      // becomes an op — a session must not count a change that changes nothing.
      const plugin = engine === undefined ? undefined : layoutEngines.get(engine);
      if (plugin === undefined) return;
      const op = changeLayoutOp(ctx, plugin.change.parse(change));
      takeTyped();
      // Reported by the layout, not pressed: the answer to a change of the same press belongs to it (use-edit-history.ts).
      report(op);
    },
    [mayEdit, engine, layoutEngines, ctx, takeTyped, report],
  );

  /**
   * The view a ROLE sees, chosen: the first change of an edit that begins with it, or one more of the open edit
   * (`usePageViews`' `chooseForRole`).
   */
  const chooseView = useCallback(
    (name: string) => {
      if (!canEdit || roleOf(target) === undefined) return;
      if (!inSession) startEditing();
      else if (!leaveCell()) return;
      push(chooseViewOp(ctx, name));
    },
    [canEdit, target, inSession, startEditing, leaveCell, push, ctx],
  );
  /** The view as it is STORED that the open edit is of: the one it began on, or the last one chosen in it. */
  const beganWith = useMemo(() => {
    if (!inSession) return undefined;
    const kept = pageTemplates(trees.viewModels, layersOf(where, trees), page) ?? {};
    return [...states]
      .reverse()
      .map((state) => shownView(state.viewModels, layersOf(where, state), page))
      .find((name) => name !== undefined && Object.hasOwn(kept, name));
  }, [inSession, trees, where, page, states]);

  /* The shown layout as TEXT (doc/ADR/0033-page-structure-as-text.md): what it says, what a changed one would do, the change. */
  const layoutText = useMemo(() => (plan.problem === undefined ? structureText(plan.template) : undefined), [plan]);
  const readLayout = useCallback(
    (text: string): StructureReading =>
      readStructure(text, { ctx, shown, plan, checks: { actions, predicates, appearances, migrations } }),
    [ctx, shown, plan, actions, predicates, appearances, migrations],
  );
  const changeWhole = useCallback(
    (op: Op) => {
      if (!mayEdit) return;
      clearCell();
      push(op);
    },
    [mayEdit, clearCell, push],
  );

  const removeCellById = useCallback(
    (cellId: string) => {
      if (!mayEdit) return;
      // Typed in the widget itself, it says so when it is shown again. Not finished, that goes with the widget.
      takeTyped();
      if (editingCell?.key === cellId) clearCell();
      push(removeCellOp(ctx, cellId));
    },
    [mayEdit, editingCell, takeTyped, clearCell, ctx, push],
  );

  /**
   * What the page has for the target and the shown layout leaves out: hidden, and shown again where it was. Each says
   * what it said on the page — its settings as the page read them last, every layer's and the widget's own defaults.
   */
  const hidden = useMemo(() => {
    if (!inSession) return [];
    const rules = { registry, layoutEngines, actions, predicates, appearances };
    return hiddenCells(where, states).map(({ seen, ...cell }) => ({
      ...cell,
      viewModel: resolveCells([cell], { ...plannedInput(where, seen), ...rules })[0]?.viewModel,
    }));
  }, [inSession, where, states, registry, layoutEngines, actions, predicates, appearances]);
  const lasting = useMemo(() => lastingCells(where, shown), [where, shown]);
  const goesForGood = useCallback((cellId: string) => !lasting.has(cellId), [lasting]);
  const restoreCell = useCallback(
    (cellId: string) => {
      const cell = hidden.find((candidate) => candidate.id === cellId);
      if (!mayEdit || cell === undefined) return;
      takeTyped();
      push(restoreCellOp(ctx, cell, placeOf(where, states, cell)), { brings: cellId });
    },
    [hidden, mayEdit, ctx, where, states, takeTyped, push],
  );

  /** The ids a widget that is added cannot have. */
  const taken = useMemo(() => [...placedIds(naming, shown), ...cells.map((cell) => cell.key)], [naming, shown, cells]);
  /**
   * A NEW widget as a change of the session, like any other: nobody has it before Save, and Undo and Discard drop it.
   * Its template is everyone's, so a user's own view takes none. Undefined when nothing was placed.
   */
  const placeWidget = useCallback(
    (widget: string, bindings: WidgetBindings, settings: WidgetSettings): PlacedWidget | undefined => {
      const plugin = engine === undefined ? undefined : layoutEngines.get(engine);
      if (!mayEdit || plugin === undefined || target === "user") return undefined;
      const placed = newWidget(ctx, plugin, taken, widget, bindings, settings);
      // An editor whose form is not finished stays open beside it.
      if (!unfinished) leaveCell();
      push(placeWidgetOp(ctx, placed), { brings: placed.cell.id, added: placed.cell.id });
      return { id: placed.cell.id, widget, layouts: placed.layouts };
    },
    [mayEdit, engine, layoutEngines, target, taken, ctx, unfinished, leaveCell, push],
  );

  /** The engine of a layout that is still EMPTY, chosen in the session: a change like any other, saved with them. */
  const chooseEngine = useCallback(
    (name: string) => {
      const plugin = layoutEngines.get(name);
      if (mayEdit && plugin !== undefined && engine !== undefined && cells.length === 0) {
        push(replaceLayoutOp(ctx, plugin.empty() as PageViewModel));
      }
    },
    [mayEdit, layoutEngines, engine, cells, ctx, push],
  );

  const wrapCell = useCallback(
    (cellId: string, widget: string) => {
      if (!mayEdit) return;
      const id = naming.cellId(taken);
      const op = wrapCellOp(ctx, cellId, widget, id);
      if (op === undefined || !leaveCell()) return;
      push(op, { added: id });
    },
    [mayEdit, ctx, naming, taken, leaveCell, push],
  );

  /** "Reset to original": the target's own layouts inside a container cell go; it shows the layers' below again. */
  const resetLayout = useCallback(
    (cellId: string) => {
      const widget = cells.find((cell) => cell.key === cellId)?.widget;
      if (!mayEdit || widget === undefined) return;
      takeTyped();
      push(resetLayoutOp(ctx, cellId, widget));
    },
    [mayEdit, cells, ctx, takeTyped, push],
  );
  /** The container cells of the shown layout that hold a layout of the target's own — the ones Reset has something to do for. */
  const ownLayoutCells = useMemo(
    () => cells.filter((cell) => holdsOwnLayout(ctx, shown, cell.key, cell.widget)).map((cell) => cell.key),
    [cells, ctx, shown],
  );

  /** The widget editor's form taken into the session (`widgetChange`). */
  const saveWidget = useCallback(
    (cell: EditableCell, bindings: WidgetBindings, settings: WidgetSettings, rewired = true) => {
      const change = mayEdit ? widgetChange(cell, { bindings, settings, rewired }) : undefined;
      if (change === undefined) return;
      push(change.op, change.note);
      clearCell();
    },
    [mayEdit, widgetChange, push, clearCell],
  );

  const setCellView = useCallback(
    (cellId: string, view: string | undefined) => {
      // The open form is another template's then: what is typed in it stays with the one it was typed for.
      if (mayEdit && settleTyped()) push(setCellViewOp(ctx, cellId, view));
    },
    [mayEdit, settleTyped, ctx, push],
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

  const { select } = editor;
  const selectCell = useCallback(
    (cellId: string) => {
      if (mayEdit) select(cellId);
    },
    [mayEdit, select],
  );

  return {
    plan,
    /**
     * What every op is made from — for a host whose builder places widgets for the same target (useBuilder's `context`).
     * Its `target` and `roles` are whom the page is shown and edited for: the input's, or, while an edit is open, the
     * ones it was begun for. The host's toolbar and views go by them. (Said here and not beside the rest: a host may
     * spread what this returns next to a `target` and `roles` of its own.)
     */
    context: ctx,
    /** The name the shown layout renders under: the page's, or the nested one of a layout inside a container. */
    layoutPage: chained(page, at),
    shownViewModels: shown.viewModels,
    shownUserViewModels: target === "user" ? shown.userViewModels : undefined,
    /** Both trees as Save would write them — what a copy of the shown view is made of (usePageViews' `shownTrees`); and the same with one edit more. */
    shownTrees: useMemo(() => wouldSave(), [wouldSave]),
    wouldSave,
    /** The id a cell of the shown page has once it is saved: its own, but for a widget whose id somebody else took meanwhile. */
    savedId,
    activeView,
    pageView,
    engine,
    cells,
    editing: inSession,
    /** The open session's number: what belongs to a session — its text — ends with it, also when the next one follows at once. */
    session,
    /**
     * Changes made in the open session, as a person counts them: one press is one, and what is typed in a widget's
     * form, or a widget set up and not on the page yet, one more (0 when nothing changed yet).
     */
    pendingChanges: pending,
    /** A widget is set up in the form for new ones and not on the page: Save would leave it out. The form says so (`setUnplaced`). */
    unplaced: inSession && unplaced,
    setUnplaced,
    reachesEveryone,
    startEditing,
    save,
    saveWith,
    cancel,
    undo,
    redo,
    canUndo: typed || history.canUndo,
    canRedo,
    /** Grows with every new change, never with Undo or Redo. */
    revision: history.revision,
    forgetUndone,
    hiddenCells: hidden,
    /**
     * Whether a widget taken out cannot be shown again once that is saved: the page has it nowhere but in the layout
     * that is edited — always so on the shared page. Its button says "Remove" then, and not "Hide".
     */
    goesForGood,
    restoreCell,
    placeWidget,
    chooseEngine,
    chooseView,
    beganWith,
    arrived,
    changeLayout,
    layoutText,
    readLayout,
    changeWhole,
    removeCellById,
    wrapCell,
    resetLayout,
    ownLayoutCells,
    editingCell,
    selectCell,
    /** Close the editor with what is typed in it — its own Cancel. */
    clearCell,
    /** Close it for something else: what is typed becomes a change. `false`: it is not finished, and the editor stays. */
    leaveCell,
    saveWidget,
    setCellView,
    templateChoice,
  };
}
