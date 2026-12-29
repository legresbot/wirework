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
 * and hands each op the context it is made from.
 *
 * ONE edit is of the page and of every layout inside its widgets
 * (doc/ADR/0009-containers.md): every op remembers where it was made, so
 * the session goes along when `at` moves (use-layout-navigation.ts), and
 * one Save writes it all. Given `onAt`, the edit leads there itself: Undo
 * shows the layout a change was made in, a layout that is no more leads up
 * to the nearest one there is, and the end of the edit shows the page.
 */
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { CellBase, NewCellPlace, PageViewModel, Pieces, WidgetBindings } from "@wirework/schema";
import {
  chainSteps,
  pageTemplates,
  resolveCells,
  shownView,
  widgetTemplates,
  type ActionRegistry,
  type AppearanceRegistry,
  type LayoutEngineRegistry,
  type Migrations,
  type PageVersion,
  type PredicateRegistry,
  type ResolvedCell,
  type WidgetRegistry,
} from "@wirework/engine";
import { usePagePlan, type ArrivedCell } from "@wirework/react";
import {
  chained,
  changeLayoutOp,
  chooseViewOp,
  holdsOwnLayout,
  isEveryones,
  layersOf,
  personalDocumentLock,
  plannedInput,
  removeCellOp,
  replaceLayoutOp,
  resetLayoutOp,
  roleOf,
  saveWidgetOp,
  setCellViewOp,
  statesOf,
  wrapCellOp,
  writtenBy,
  type EditContext,
  type EditLocation,
  type EditTarget,
  type Op,
} from "./page-edits";
import { hiddenCells, lastingCells, layoutIn, newWidget, placeOf, placeWidgetOp, restoreCellOp } from "./page-cells";
import { changesLayouts, takesLayouts } from "./page-copy";
import { asEdited, asSaved, idAsSaved, placedIds, takenMeanwhile } from "./page-ids";
import { levelsTo, sameForAll, wholePage as pageWithin, type LayoutLevel } from "./page-levels";
import {
  readStructure,
  structureIn,
  structureMeaning,
  structureText,
  type StructureChange,
  type StructureMeaning,
  type StructureReading,
} from "./page-structure";
import { NOBODY_ELSE, reachOf, type Reach } from "./page-reach";
import { sameContent } from "./same-content";
import { besideLayout, sessionChanges, settingsLast, type EditedLayout, type Outcome } from "./session-changes";
import { modelNamespaceOf } from "./naming";
import type { BuilderNaming, PlacedWidget } from "./use-builder";
import type { Commit, EditableTrees } from "./use-commit";
import { useEditHistory, type ChangeNote, type Step } from "./use-edit-history";
import { useOpenEditor } from "./use-open-editor";
import { useWholePageCode } from "./use-whole-page-code";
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

const NOT_THERE: EditedLayout = { saved: undefined, texts: [] };

/** Where on the page one is, and where the open edit changed something: what a host's bar says of it. */
export interface PagePlace {
  /** The page, then a level for each container down to the layout shown — as far as they are there. */
  levels: readonly LayoutLevel[];
  /** The layouts with changes that wait for Save, the page first. */
  changedIn: readonly LayoutLevel[];
  /** How many changes have nowhere to go: they were made inside a widget that somebody else took off the page. Save leaves them out. */
  lost: number;
  /** The layout one was in that is not there any more; a new object each time. */
  gone: { level: LayoutLevel } | undefined;
  /** Why what an edit for EVERYONE changed is no new version's alone (`EveryVersion`); undefined when it can be. */
  everyVersion: EveryVersion | undefined;
}

/**
 * What is inside a widget is the same in every version of the shared page (doc/ADR/0009-containers.md), so the version
 * an edit began with would change with the new one: one is INSIDE a widget now (`here`), a layout inside one was changed
 * (`inside`), or a widget's form took one away with what is in it (`taken`) — a tab. A widget that this edit added is in
 * no other version, and so is what is in it.
 */
export type EveryVersion = "here" | "inside" | "taken";

/** Up from `from` to `to`: the container on the way that `to` shows. Undefined where that is no way up. */
function cameUp(from: string | undefined, to: string | undefined): ArrivedCell | undefined {
  if (from === undefined || from === to) return undefined;
  const chain = chainSteps(from);
  const depth = to === undefined ? 0 : chain.findIndex((step) => step.at === to) + 1;
  const left = to !== undefined && depth === 0 ? undefined : chain[depth];
  return left === undefined ? undefined : { cellId: left.cell, layoutPath: left.layoutPath };
}

/** A widget by its cell: found again wherever the page has it. */
export type WidgetInHand = Pick<CellBase, "id" | "model">;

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
  /**
   * Show another layout: the host's state setter of `at`. With it the edit
   * leads there itself — Undo and Redo to the layout a change was made in,
   * a layout that is not there any more to the nearest one that is, and its
   * end, however it ends, back to the page: the inside of a widget is shown
   * while it is changed.
   */
  onAt?: ((at: string | undefined) => void) | undefined;
  /** The inside of a widget is shown with no edit open, too, on a page that takes new widgets there: the end of an edit stays where it is. */
  staysInside?: boolean | undefined;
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
  /**
   * Whether the text of the page may be the WHOLE page, every widget with what it reads and does
   * (doc/ADR/0033-page-structure-as-text.md) — an administrator's, as Export and Import of a page are. It is offered in
   * an edit for everyone, and in one for a role that `rewires`; never in one for oneself.
   */
  wholePage?: boolean | undefined;
  /** Every role the application has, as Import is told them: in that text, another name is a mistake. */
  knownRoles?: readonly string[] | undefined;
  /** The application's pieces (`collectPieces`): in that text, what another page made for itself is a mistake. */
  pieces?: Pieces | undefined;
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
  onAt,
  staysInside = false,
  trees,
  naming,
  rewires = false,
  wholePage: administers = false,
  knownRoles,
  pieces,
  ...asked
}: PageEditingInput) {
  /** The session's changes, as a person counts them; `steps` is null in view mode, [] while nothing is changed yet. */
  const history = useEditHistory();
  const {
    steps,
    begin,
    end,
    push: record,
    savedAs,
    pressedCells,
    report,
    undo: takeBack,
    redo: bringBack,
    forgetUndone,
  } = history;
  /**
   * The cell to lead the eye to, a new object each time: the one the last change BROUGHT — a widget added, one shown
   * again —, or the one whose content was just left.
   */
  const [arrived, setArrived] = useState<ArrivedCell | undefined>(undefined);
  /** Which session is open, counted: one that follows another at once — an engine chosen, a widget added — is a new one. */
  const [session, setSession] = useState(0);
  /**
   * Whom the open session is for: the audience and the roles it was asked for when it began, until it ends, whatever is
   * asked for meanwhile. It does NOT know the person: Save writes into the document the trees hold then, so a host in
   * which somebody else signs in mounts the page anew, or ends the edit. (Taken in the render that follows: a host
   * that picks an audience and begins its edit in one press has both by then.)
   */
  const [begun, setBegun] = useState<Audience & { session: number }>();
  if (steps !== null && begun?.session !== session) {
    setBegun({ session, target: asked.target, roles: asked.roles });
  }
  const { target, roles } = steps !== null && begun?.session === session ? begun : asked;
  /** The user's own document takes no edit while the page refuses it: it would be saved and never shown. */
  const canEdit =
    permitted && (target !== "user" || personalDocumentLock(trees.userViewModels, migrations) === undefined);
  /** A widget is set up in the host's form for new ones and not on the page yet: it goes with the session, so it is asked about. */
  const [unplaced, setUnplaced] = useState(false);

  const where = useMemo<EditLocation>(
    () => ({ layoutEngines, page, at, target, roles, migrations }),
    [layoutEngines, page, at, target, roles, migrations],
  );
  const rules = useMemo(
    () => ({ registry, actions, predicates, appearances, migrations }),
    [registry, actions, predicates, appearances, migrations],
  );
  /** The ids in use in trees: of a builder's widgets, wherever they are, and of every cell of the page and inside it. */
  const idsIn = useCallback(
    (source: EditableTrees) => [...placedIds(naming, source), ...pageWithin(where, source, rules).cells],
    [naming, where, rules],
  );
  /** The ids of the widgets this edit added, also of one it took away again. */
  const added = useMemo(() => (steps ?? []).flatMap((step) => step.added ?? []), [steps]);
  /**
   * The store's current trees with the session's ops replayed — live rebase. An id the session gave a widget it added
   * may be somebody else's in the store by now: theirs goes by another one here, and has its own in what is saved.
   */
  const takenIds = useMemo(
    () => (added.length === 0 ? [] : takenMeanwhile(naming, added, idsIn(trees))),
    [added, naming, idsIn, trees],
  );
  const base = useMemo(() => asEdited(trees, takenIds), [trees, takenIds]);
  /** The trees before the session's first change and after each: the last is what the page shows. */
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

  /* ---- the shown layout as text, and as it is saved (doc/ADR/0033-page-structure-as-text.md) ---- */

  /** The view as it is STORED that the open edit is of: the one it began on, or the last one chosen in it. */
  const beganWith = useMemo(() => {
    if (steps === null) return undefined;
    const kept = pageTemplates(trees.viewModels, layersOf(where, trees), page) ?? {};
    return [...states]
      .reverse()
      .map((state) => shownView(state.viewModels, layersOf(where, state), page))
      .find((name) => name !== undefined && Object.hasOwn(kept, name));
  }, [steps, trees, where, page, states]);
  const chosenView = beganWith !== undefined && steps?.some((step) => step.chose === true) ? beganWith : undefined;
  /** The stored trees with the view shown that the edit is of: what its layouts are held against. */
  const asChosen = useCallback(
    (stored: EditableTrees) => (chosenView === undefined ? stored : chooseViewOp(where, chosenView)(stored)),
    [where, chosenView],
  );
  const layoutText = useMemo(() => (plan.problem === undefined ? structureText(plan.template) : undefined), [plan]);
  /**
   * The layouts of the edit — the shown one, and each that a change was made in —, as they are saved: read from the
   * trees the edits are kept on top of; and as each change left them.
   */
  const layoutsIn = useCallback(
    (all: readonly Step[], after: readonly EditableTrees[]) => {
      const layouts = new Map<string | undefined, EditedLayout>();
      if (all.length === 0) return layouts;
      const source = asChosen(base);
      for (const place of new Set([at, ...all.map((step) => step.at)])) {
        const there = { ...where, at: place };
        const past = after.map((state) => layoutIn(there, state));
        layouts.set(place, {
          saved: structureIn(source, there, registry, rules),
          texts: past.map((layout) => (layout === undefined ? undefined : structureText(layout.template))),
        });
      }
      return layouts;
    },
    [asChosen, base, where, at, registry, rules],
  );
  const editedLayouts = useMemo(() => layoutsIn(steps ?? [], states), [layoutsIn, steps, states]);
  /** The shown one as it is saved. With no edit it is the shown one itself. */
  const savedLayout = editedLayouts.get(at)?.saved;
  const savedLayoutText = steps === null || steps.length === 0 ? layoutText : savedLayout?.text;
  useEffect(() => savedAs(savedLayoutText), [savedAs, savedLayoutText]);
  /** The trees with what was changed beside the layout alone: what a text that puts a widget back is written over. */
  const withoutLayout = useMemo(() => statesOf(base, besideLayout(steps ?? [], at)).at(-1) ?? base, [base, steps, at]);
  /**
   * The shown layout put back to the saved one, as a change: the one that is stored when the changes are replayed, which
   * somebody else may have changed since. Undefined for one that is not saved.
   */
  const back = useMemo<Op | undefined>(() => {
    if (savedLayout === undefined) return undefined;
    return (source, past = [source]) => {
      const stored = past[0] === undefined ? undefined : layoutIn(where, asChosen(past[0]));
      return replaceLayoutOp(ctx, stored?.template ?? savedLayout.template, withoutLayout)(source, past);
    };
  }, [savedLayout, where, asChosen, ctx, withoutLayout]);
  /** What changes come to against what is saved (session-changes.ts). */
  const comeTo = useCallback(
    (all: readonly Step[], layouts: ReadonlyMap<string | undefined, EditedLayout>, putBack: Op | undefined) => {
      const page = {
        at,
        layoutAt: (place: string | undefined) => layouts.get(place) ?? NOT_THERE,
        replay: (some: readonly { op: Op }[]) => {
          const past = statesOf(base, some);
          return { states: past, trees: past.at(-1) ?? base };
        },
        pageOf: (source: EditableTrees) => pageWithin(where, source, rules),
        // The text of the whole page changes what other versions show, too.
        sameForOthers: (one: EditableTrees, other: EditableTrees) =>
          !all.some((step) => step.whole === true) || sameForAll(where, [one, other], rules),
      };
      return sessionChanges(all, page, putBack);
    },
    [at, base, where, rules],
  );
  const changes = useMemo(() => {
    if (steps === null || steps.length === 0) {
      const nothing = { counted: [], trees: base, states: [base] };
      return { lost: [], now: nothing, putBack: nothing };
    }
    return comeTo(steps, editedLayouts, back);
  }, [steps, editedLayouts, base, comeTo, back]);
  /** What there is to save; and what there is once the shown layout is the saved one again. */
  const { now, putBack = now } = changes;
  /**
   * Of the changes, those that came to nothing while they still had a place, by their revision: when somebody else takes
   * that place away, nothing is lost with them.
   */
  const [idle, setIdle] = useState<readonly number[]>([]);
  const idleNow = useMemo(() => {
    const [counted, lost] = [now.counted, changes.lost].map((some) => new Set(some.map((step) => step.revision)));
    const all = (steps ?? []).map((step) => step.revision);
    return all.filter((revision) => (lost?.has(revision) === true ? idle.includes(revision) : !counted?.has(revision)));
  }, [steps, now, changes, idle]);
  if (!sameContent(idle, idleNow)) setIdle(idleNow);
  const lost = changes.lost.filter((step) => !idle.includes(step.revision)).length;

  /* ---- the whole page as text (doc/ADR/0033-page-structure-as-text.md) ---- */

  /** Never for oneself: what a widget reads and does is everybody's. */
  const offersWhole = administers && (target === "base" || (rewires && target !== "user"));
  /** The version the edit began with, and whose it is: it stands first in the text, changed as it is and as it is saved. */
  const firstVersion = useMemo<PageVersion | undefined>(() => {
    const view = beganWith ?? pageView;
    if (view === undefined) return undefined;
    const holder = [...(roles ?? [])]
      .reverse()
      .find((role) => Object.hasOwn(base.viewModels.roles?.[role]?.pages?.[page]?.templates ?? {}, view));
    return holder === undefined ? { view } : { view, role: holder };
  }, [beganWith, pageView, roles, base, page]);
  const asksForText = offersWhole && firstVersion !== undefined && steps !== null;
  const { module: pageText, failed: textFailed, loadAgain: loadWholePage } = useWholePageCode(asksForText);
  /** Why it is not there: it is somebody's own page, its code is on the way, or did not arrive. */
  const wholePageLock: "own" | "failed" | "loading" | undefined =
    target === "user" ? "own" : !asksForText || pageText ? undefined : textFailed ? "failed" : "loading";
  const wholePage = useMemo(
    () =>
      offersWhole && firstVersion !== undefined && pageText !== undefined
        ? pageText.pageAsText({
            ctx,
            shown: now.trees,
            past: now.states,
            saved: base,
            first: firstVersion,
            checks: { actions, predicates, appearances, migrations, knownRoles, pieces },
          })
        : undefined,
    [
      offersWhole,
      firstVersion,
      pageText,
      ctx,
      now,
      base,
      actions,
      predicates,
      appearances,
      migrations,
      knownRoles,
      pieces,
    ],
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
      record(op, { at, ...note });
      setArrived(brings === undefined ? undefined : { cellId: brings });
    },
    [record, at],
  );

  /** What a widget's form comes to. Told that the wiring was left alone (`rewired`), it writes none. */
  const widgetChange = useCallback(
    (cell: EditableCell, { bindings, settings, rewired }: FinishedWidget) => {
      const { model, template } = cell;
      if (template === undefined) return undefined;
      const wires = rewires && rewired;
      return {
        op: saveWidgetOp(ctx, { ...cell, template }, bindings, settings, wires),
        note: { cell: cell.key, ...(wires ? { wires: { model, template } } : {}) },
      };
    },
    [ctx, rewires],
  );
  const { revision, forget } = history;
  const editor = useOpenEditor({ at, revision, editable, changeOf: widgetChange, push, forget });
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
  const setUp = inSession && unplaced ? 1 : 0;
  const pending = now.counted.length + (typed ? 1 : 0) + setUp;
  /** What is typed is a change still with the layout put back — but for a card that this edit made. */
  const typedBeside = typed && editingCell !== undefined && settingsLast(steps ?? [], savedLayout, editingCell.key);
  const changesBeside = putBack.counted.length + (typedBeside ? 1 : 0) + setUp;

  /** The trees with what is typed in the open editor: what is saved, and what is said of it, goes by these. */
  const withTyped = useMemo(() => (waiting === undefined ? now.trees : waiting.op(now.trees)), [waiting, now]);
  /**
   * What the edit comes to with the text of the whole page in it, which is no change of the session yet: as if it were
   * one — what it leaves of the others is asked of all of them.
   */
  const withWhole = useCallback(
    (op: Op, note: ChangeNote): Outcome => {
      const own = { press: 0, revision: 0 };
      const form = waiting === undefined ? [] : [{ ...own, ...waiting.note, at, op: waiting.op, own: waiting.op }];
      const all: Step[] = [...(steps ?? []), ...form, { ...own, ...note, at: undefined, op, own: op }];
      return comeTo(all, layoutsIn(all, statesOf(base, all)), undefined).now;
    },
    [waiting, at, steps, comeTo, layoutsIn, base],
  );
  /** The trees as Save would write them now — with the text's change, when there is one that is not the session's yet. */
  const wouldSave = useCallback(
    (last?: StructureChange) => {
      const typedIn = (source: EditableTrees) => (waiting === undefined ? source : waiting.op(source));
      if (last === undefined) return asSaved(withTyped, takenIds);
      if (last.op !== undefined && last.whole !== undefined)
        return asSaved(withWhole(last.op, last.whole).trees, takenIds);
      if (last.op !== undefined) return asSaved(last.op(typedIn(now.trees), now.states), takenIds);
      return asSaved(typedBeside ? typedIn(putBack.trees) : putBack.trees, takenIds);
    },
    [waiting, withTyped, withWhole, now, putBack, typedBeside, takenIds],
  );

  /** Whom it reaches beside those it is for: Save then says so (page-reach.ts). `saves` are the trees as `wouldSave` gives them. */
  const reaches = useCallback((saves: EditableTrees): Reach => reachOf(ctx, trees, saves), [ctx, trees]);
  const reach = useMemo(() => (steps === null ? NOBODY_ELSE : reaches(wouldSave())), [steps, reaches, wouldSave]);

  /**
   * The widget somebody worked on last in the open edit — moved, added, shown again, its settings opened, the caret put
   * into it in a text —: where the text of the whole page opens.
   */
  const inHand = useRef<WidgetInHand | undefined>(undefined);
  const takeInHand = useCallback((cell: WidgetInHand | undefined) => {
    inHand.current = cell;
  }, []);
  const widgetInHand = useCallback(() => inHand.current, []);

  /* ---- session ---- */

  /** Whether the session is open NOW: one press may end it and go on to what saves first, before the next render. */
  const open = useRef(false);
  const startEditing = useCallback(() => {
    if (!canEdit) return;
    clearCell();
    setArrived(undefined);
    takeInHand(undefined);
    open.current = true;
    begin();
    setSession((count) => count + 1);
  }, [canEdit, clearCell, takeInHand, begin]);
  const cancel = useCallback(() => {
    open.current = false;
    end();
    clearCell();
    if (!staysInside) onAt?.(undefined);
  }, [end, clearCell, staysInside, onAt]);
  /** Whether a text takes away the widget whose form is open: with it goes what cannot be a change, because it is not finished. */
  const parts = useCallback(
    (change: StructureChange | undefined) =>
      editingCell !== undefined && change?.parted.includes(editingCell.key) === true,
    [editingCell],
  );
  /** Save, with one last edit that is not among the session's yet: the layout changed as text — or a text it cannot take. */
  const finish = useCallback(
    (last: StructureChange | "invalid" | undefined): SaveOutcome => {
      if (!open.current) return "unchanged";
      if (last === "invalid") return "invalid";
      // Not finished, what is typed is nowhere but in its form: the session waits for it.
      if (unfinished && !parts(last)) {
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
      const changed = last === undefined ? pending > 0 : last.op !== undefined || changesBeside > 0;
      let outcome: SaveOutcome;
      if (changed && !canEdit) outcome = "refused";
      else if (!changed || sameContent(next, writtenBy(target, trees))) outcome = "unchanged";
      else outcome = commit(next) === false ? "refused" : "committed";
      // Refused, the changes are nowhere but here: the session keeps them.
      if (outcome !== "refused") cancel();
      // One who stays inside a widget this edit added stays in it: also under the id it is saved with.
      if (outcome === "committed" && staysInside && at !== undefined) onAt?.(savedId(at));
      return outcome;
    },
    [
      pending,
      changesBeside,
      unfinished,
      parts,
      point,
      canEdit,
      wouldSave,
      trees,
      target,
      commit,
      cancel,
      staysInside,
      at,
      onAt,
      savedId,
    ],
  );
  // Takes nothing: a host may give it to a button as it is, and a press is no edit.
  const save = useCallback(() => finish(undefined), [finish]);
  const saveWith = useCallback((last: StructureChange | "invalid") => finish(last), [finish]);

  /* ---- where one is (page-levels.ts) ---- */

  const levelsIn = useCallback(
    (place: string | undefined, state: EditableTrees) => levelsTo({ ...where, at: place }, state, rules),
    [where, rules],
  );
  const levels = useMemo(() => levelsIn(at, shown), [levelsIn, at, shown]);
  /** The nearest layout there is on the way to where one is: that one, but for a widget that is gone. */
  const nearest = levels.at(-1)?.at;
  const [gone, setGone] = useState<PagePlace["gone"]>(undefined);
  const stood = useRef({ level: levels.at(-1), led: false });
  useLayoutEffect(() => {
    if (nearest !== at) {
      // Taken off the page while somebody was inside: up to what is left. The next run says so.
      stood.current.led = true;
      onAt?.(nearest);
      return;
    }
    const { level: before, led } = stood.current;
    stood.current = { level: levels.at(-1), led: false };
    if (before?.at === at) return;
    if (before?.at !== undefined && (inSession || led) && levelsIn(before.at, shown).at(-1)?.at !== before.at) {
      setGone({ level: before });
    }
    const came = inSession ? cameUp(before?.at, at) : undefined;
    setArrived(came !== undefined && cells.some((cell) => cell.key === came.cellId) ? came : undefined);
  }, [nearest, at, onAt, levels, levelsIn, shown, cells, inSession]);

  /** Where on the page changes are that wait, each layout as the page showed it last; and what of them every version has. */
  const pagePlace = useCallback(
    (counted: readonly Step[], saves: EditableTrees, beside: boolean): PagePlace => {
      const places = new Set([...counted.map((step) => step.at), ...(beside ? [at] : [])]);
      const inside = [...places].filter((where) => where !== undefined);
      const lastSeen = [...states].reverse();
      const changedIn = [...(places.has(undefined) ? [undefined] : []), ...inside].map((place): LayoutLevel => {
        const known = lastSeen.map((state) => levelsIn(place, state).at(-1)).find((level) => level?.at === place);
        return known ?? { at: place };
      });
      /** The layout of a widget that was there before this edit. */
      const everyones = (place: string | undefined) =>
        place !== undefined && !added.includes(chainSteps(place).at(-1)?.cell ?? "");
      const everyVersion = (): EveryVersion | undefined => {
        if (!inSession || target === "user") return undefined;
        if (target === "base" && everyones(at)) return "here";
        if (target === "base" && changedIn.some((level) => everyones(level.at))) return "inside";
        // A text of the whole page changes what is inside the widgets from the page itself, and also in a role's edit.
        if (counted.some((step) => step.whole === true) && changesLayouts(ctx, base, saves)) return "inside";
        return target === "base" && takesLayouts(ctx, base, saves) ? "taken" : undefined;
      };
      return { levels, changedIn, lost, gone, everyVersion: everyVersion() };
    },
    [at, states, levelsIn, added, inSession, target, ctx, base, levels, lost, gone],
  );
  const place = useMemo(
    () => pagePlace(now.counted, withTyped, typed || setUp > 0),
    [pagePlace, now, withTyped, typed, setUp],
  );
  /** What the edit is with the text of the whole page in it, as it is with the session's own changes. */
  const withPageText = useCallback(
    ({ op, whole }: StructureChange) => {
      if (op === undefined || whole === undefined) return undefined;
      const { counted, trees: saves } = withWhole(op, whole);
      // What no text holds: a form that is not finished, a widget that is set up and not on the page.
      const beside = (unfinished ? 1 : 0) + setUp;
      return {
        trees: asSaved(saves, takenIds),
        pendingChanges: counted.length + beside,
        place: pagePlace(counted, saves, beside > 0),
      };
    },
    [withWhole, unfinished, setUp, takenIds, pagePlace],
  );
  /** To the layout a change was made in, before it is taken back or brought again. */
  const goWhere = useCallback(
    (made: string | undefined) => {
      if (made !== at) onAt?.(levelsIn(made, shown).at(-1)?.at);
    },
    [at, onAt, levelsIn, shown],
  );

  /**
   * The last change taken back, the others stay — and brought again, each in the layout it was made in. An editor open
   * on a cell closes: the cell may be gone. Only a form that is not finished, and was begun before the change in
   * question, stays with what is in it.
   */
  const { lastDone = 0, lastUndone = 0, undoAt, redoAt } = history;
  const undo = useCallback(() => {
    setArrived(undefined);
    // Typed here, it is the newest change, or the form lets it go: nothing was done elsewhere since.
    if (!typed) goWhere(undoAt);
    if (unfinished && lastDone > since) return takeBack();
    // What is typed is the newest change: taken along first, so that Redo brings it. Not finished, it is just let go.
    takeTyped();
    clearCell();
    if (!unfinished) takeBack();
  }, [typed, goWhere, undoAt, unfinished, lastDone, since, takeTyped, clearCell, takeBack]);
  /** What is typed was typed since: a new change, which lets go what was taken back before it. */
  const canRedo = history.canRedo && (!typed || lastUndone > since);
  const redo = useCallback(() => {
    if (!canRedo) return;
    if (!typed) clearCell();
    setArrived(undefined);
    goWhere(redoAt);
    bringBack();
  }, [canRedo, typed, clearCell, goWhere, redoAt, bringBack]);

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
      const moved = pressedCells().flatMap((id) => cells.find((cell) => cell.key === id) ?? [])[0];
      if (moved !== undefined) takeInHand({ id: moved.key, model: moved.model });
      // Reported by the layout, not pressed: the answer to a change of the same press belongs to it (use-edit-history.ts).
      report(op, { at, over: savedLayoutText });
    },
    [mayEdit, engine, layoutEngines, ctx, takeTyped, pressedCells, cells, takeInHand, report, at, savedLayoutText],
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
      push(chooseViewOp(ctx, name), { chose: true });
    },
    [canEdit, target, inSession, startEditing, leaveCell, push, ctx],
  );

  /* The shown layout changed as text: what a changed one would do, what it says, the change. */
  const readLayout = useCallback(
    (text: string): StructureReading => {
      const checks = { actions, predicates, appearances, migrations };
      return readStructure(text, { ctx, shown, past: states, saved: withoutLayout, plan, checks });
    },
    [ctx, shown, states, withoutLayout, plan, actions, predicates, appearances, migrations],
  );
  const readMeaning = useCallback(
    (text: string): StructureMeaning | undefined => structureMeaning(text, layoutEngines, plan),
    [layoutEngines, plan],
  );
  const changeWhole = useCallback(
    (change: StructureChange) => {
      if (!mayEdit) return;
      // Typed in a widget's form before the text was changed: a change of its own, and the first of the two.
      takeTyped();
      if (parts(change)) clearCell();
      if (change.whole !== undefined) return push(change.op, { ...change.whole, at: undefined });
      push(change.op ?? back);
    },
    [mayEdit, takeTyped, parts, clearCell, back, push],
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
    const rules = { registry, layoutEngines, actions, predicates, appearances, migrations };
    return hiddenCells(ctx, states).map(({ seen, ...cell }) => ({
      ...cell,
      viewModel: resolveCells([cell], { ...plannedInput(where, seen), ...rules })[0]?.viewModel,
    }));
  }, [inSession, ctx, where, states, registry, layoutEngines, actions, predicates, appearances, migrations]);
  const lasting = useMemo(() => lastingCells(ctx, shown), [ctx, shown]);
  const goesForGood = useCallback((cellId: string) => !lasting.has(cellId), [lasting]);
  const restoreCell = useCallback(
    (cellId: string) => {
      const cell = hidden.find((candidate) => candidate.id === cellId);
      if (!mayEdit || cell === undefined) return;
      takeTyped();
      takeInHand(cell);
      push(restoreCellOp(ctx, cell, placeOf(where, states, cell)), { brings: cellId });
    },
    [hidden, mayEdit, ctx, where, states, takeTyped, takeInHand, push],
  );

  /**
   * The id of a widget that is added: one that nothing on the page has, nor anything that this edit took off it — what is
   * saved would be taken for somebody else's then, and come back (page-ids.ts).
   */
  const freeId = useCallback(
    () => naming.cellId([...idsIn(trees), ...idsIn(shown), ...added]),
    [naming, idsIn, trees, shown, added],
  );
  /**
   * A NEW widget as a change of the session, like any other: nobody has it before Save, and Undo and Discard drop it.
   * Its template is everyone's, so a user's own view takes none. `at`: where in the layout, as its engine's renderer
   * said it (`PageView`'s `onNewWidget`). Undefined when nothing was placed.
   */
  const placeWidget = useCallback(
    (
      widget: string,
      bindings: WidgetBindings,
      settings: WidgetSettings,
      at?: NewCellPlace,
    ): PlacedWidget | undefined => {
      const plugin = engine === undefined ? undefined : layoutEngines.get(engine);
      if (!mayEdit || plugin === undefined || target === "user") return undefined;
      const placed = newWidget(ctx, plugin, freeId(), widget, bindings, settings);
      // An editor whose form is not finished stays open beside it.
      if (!unfinished) leaveCell();
      takeInHand(placed.cell);
      push(placeWidgetOp(ctx, placed, at), { brings: placed.cell.id, added: [placed.cell.id] });
      return { id: placed.cell.id, widget, layouts: placed.layouts };
    },
    [mayEdit, engine, layoutEngines, target, freeId, ctx, unfinished, leaveCell, takeInHand, push],
  );

  /** What the shown layout calls the spot a new widget would go to; undefined where it has no name for it: at the end. */
  const spotFor = useCallback(
    (at?: NewCellPlace): string | undefined =>
      plan.problem === undefined ? layoutEngines.get(plan.engine)?.spotFor?.(plan.template, at) : undefined,
    [plan, layoutEngines],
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
      const id = freeId();
      const op = wrapCellOp(ctx, cellId, widget, id);
      if (op === undefined || !leaveCell()) return;
      takeInHand({ id, model: `${modelNamespaceOf(naming)}.${id}` });
      push(op, { added: [id] });
    },
    [mayEdit, ctx, naming, freeId, leaveCell, takeInHand, push],
  );

  /** "Reset to original": the target's own layouts inside a container cell go; it shows the layers' below again. */
  const resetLayout = useCallback(
    (cellId: string) => {
      const widget = cells.find((cell) => cell.key === cellId)?.widget;
      if (!mayEdit || widget === undefined) return;
      takeTyped();
      push(resetLayoutOp(ctx, cellId, widget), { cell: cellId });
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
      // Another change took it along already, or nothing was typed: it is no second one, which Undo would take back unseen.
      if (!sameContent(change.op(shown), shown)) push(change.op, change.note);
      clearCell();
    },
    [mayEdit, widgetChange, shown, push, clearCell],
  );

  const setCellView = useCallback(
    (cellId: string, view: string | undefined) => {
      // The open form is another template's then: what is typed in it stays with the one it was typed for.
      if (mayEdit && settleTyped()) push(setCellViewOp(ctx, cellId, view), { cell: cellId });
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
      if (!mayEdit) return;
      const cell = cells.find(({ key }) => key === cellId);
      if (cell !== undefined) takeInHand({ id: cellId, model: cell.model });
      select(cellId);
    },
    [mayEdit, cells, takeInHand, select],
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
     * form, or a widget set up and not on the page yet, one more (0 when nothing changed yet, and when what was changed
     * is undone by hand: the layout is the saved one again).
     */
    pendingChanges: pending,
    /**
     * Those that are not of the shown layout: what is left when its text is the saved one again. `settingsBeside`:
     * they are the settings of widgets, and nothing else is among them.
     */
    changesBeside,
    settingsBeside: setUp === 0 && putBack.counted.every((step) => step.cell !== undefined),
    /** Where one is on the page, and where the edit changed something. */
    place,
    /** A widget is set up in the form for new ones and not on the page: Save would leave it out. The form says so (`setUnplaced`). */
    unplaced: inSession && unplaced,
    setUnplaced,
    reach,
    reaches,
    /** A role's edit changed what a widget reads or does where that is everyone's. */
    reachesEveryone: reach.everyone,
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
    /** What is typed in the open widget's form becomes a change, for one that comes after it; the form stays. Not finished, it stays typed. */
    takeTyped,
    hiddenCells: hidden,
    /**
     * Whether a widget taken out cannot be shown again once that is saved: the page has it nowhere but in the layout
     * that is edited — always so on the shared page. Its button says "Remove" then, and not "Hide". One that is out
     * already is not gone while another version of the page has it, which can be chosen.
     */
    goesForGood,
    restoreCell,
    placeWidget,
    spotFor,
    chooseEngine,
    chooseView,
    beganWith,
    arrived,
    changeLayout,
    layoutText,
    /** The same layout as it is saved, without the session's changes: what a changed text is compared with. */
    savedLayoutText,
    readLayout,
    readMeaning,
    /** The whole page as text; undefined where it is not offered — and `wholePageLock` why, to who could have it otherwise. */
    wholePage,
    wholePageLock: administers ? wholePageLock : undefined,
    /** Asks for its code again after that has "failed". */
    loadWholePage,
    withPageText,
    widgetInHand,
    takeInHand,
    changeWhole,
    removeCellById,
    wrapCell,
    resetLayout,
    ownLayoutCells,
    editingCell,
    /** What is typed in the open editor cannot be a change yet: the form is not finished. */
    unfinished,
    selectCell,
    /** The editor's own Cancel: it closes, and what was typed in it since it was opened goes. */
    clearCell: editor.cancel,
    /** Close it for something else: what is typed becomes a change. `false`: it is not finished, and the editor stays. */
    leaveCell,
    saveWidget,
    setCellView,
    templateChoice,
  };
}
