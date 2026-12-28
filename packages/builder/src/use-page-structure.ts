/**
 * ALL logic of the page's structure as text lives here (guidelines: render-only components): "Customize" opens the
 * edit session on the shown layout's JSON (doc/ADR/0033-page-structure-as-text.md), a text to read, to copy and to
 * change; going back shows the page itself, with what was changed in the text among the session's changes.
 *
 * The text belongs to the SESSION of `usePageEditing`, which stays the one place edits are kept: a text changed is
 * one unsaved change more, Save commits it with the others, and the end of the session — however it ends — is the
 * end of the text. Until somebody changes it, it follows the page; one that says the saved layout again is no change,
 * nor is what was done to the layout before it (session-changes.ts). A text the page cannot take has a `problem`:
 * then nothing is saved, and it is dropped only by who was asked — or by who pressed Undo, and Redo brings it back.
 *
 * A widget's form that stands open on the page stays open under the text, unseen, with what is typed in it.
 *
 * The text is the shown LAYOUT or, where the session offers it (`wholePage`), the WHOLE PAGE with every widget's details
 * (page-text.ts). They are two texts of one edit: what is typed in either is a change of the session as soon as the
 * other is shown, so nothing is lost on the way and both add up. The rules are the same for both.
 */
import { useCallback, useId, useMemo, useRef, useState } from "react";
import { cellBaseSchema } from "@wirework/schema";
import type { FilePath } from "@wirework/engine";
import type { StructureChange, StructureReading } from "./page-structure";
import type { PageTextReading } from "./page-text";
import type { PagePlace, SaveOutcome, usePageEditing, WidgetInHand } from "./use-page-editing";

/** The edit session the text is of: what `usePageEditing` returns. */
export type StructureSession = Pick<
  ReturnType<typeof usePageEditing>,
  | "editing"
  | "session"
  | "layoutPage"
  | "place"
  | "pendingChanges"
  | "changesBeside"
  | "settingsBeside"
  | "startEditing"
  | "save"
  | "editingCell"
  | "unfinished"
  | "wouldSave"
  | "layoutText"
  | "savedLayoutText"
  | "readLayout"
  | "readMeaning"
  | "changeWhole"
  | "saveWith"
  | "undo"
  | "redo"
  | "canUndo"
  | "canRedo"
  | "revision"
  | "forgetUndone"
  | "takeTyped"
  | "wholePage"
  | "wholePageLock"
  | "loadWholePage"
  | "withPageText"
  | "reaches"
  | "widgetInHand"
  | "takeInHand"
>;

/** What Save did: the session's outcome — `invalid` also where the text has a problem. */
export type StructureSaveOutcome = SaveOutcome;

/** What the text is of: the shown layout, or the page with every widget's details. */
export type StructureView = "layout" | "page";

/** A text somebody changed: in which session, which text, of which layout, and what the page's own was when they began. */
interface Draft {
  session: number;
  view: StructureView;
  /** The one shown when it was begun: the text of the whole page is the same in every one of them. */
  layout: string;
  text: string;
  from: string | undefined;
}

/** The widget at a place of a text: the innermost cell the place is in. */
function widgetAt(text: string, path: FilePath): WidgetInHand | undefined {
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    return undefined;
  }
  let found: WidgetInHand | undefined;
  for (const step of [undefined, ...path]) {
    if (step !== undefined) value = (value as Record<string | number, unknown> | null | undefined)?.[step];
    const cell = cellBaseSchema.safeParse(value);
    if (cell.success) found = { id: cell.data.id, model: cell.data.model };
  }
  return found;
}

export function usePageStructure({
  editing,
  session,
  layoutPage,
  place,
  pendingChanges,
  changesBeside,
  settingsBeside,
  startEditing,
  save: saveSession,
  editingCell,
  unfinished,
  wouldSave,
  layoutText,
  savedLayoutText,
  readLayout,
  readMeaning,
  changeWhole,
  saveWith,
  undo: undoChange,
  redo: redoChange,
  canUndo,
  canRedo,
  revision,
  forgetUndone,
  takeTyped,
  wholePage,
  wholePageLock,
  loadWholePage,
  withPageText,
  reaches,
  widgetInHand,
  takeInHand,
}: StructureSession) {
  /** Whether the open session shows the text; the page itself otherwise. */
  const [wanted, setWanted] = useState(false);
  /** Which of the two texts it is; the whole page's only where the session offers it. */
  const [wantedView, setView] = useState<StructureView>("layout");
  const view: StructureView = wholePage === undefined ? "layout" : wantedView;
  /** The widget that the whole page's text opens at: the one somebody had in hand when they asked for it. */
  const [opening, setOpening] = useState<WidgetInHand | undefined>(undefined);
  /** Where the caret was put in the text that is shown. */
  const caret = useRef<FilePath | undefined>(undefined);
  /** The line the editor says the text's problem at. */
  const [line, problemInLine] = useState<number | undefined>(undefined);
  /** The text as changed; undefined while it is the page's own. */
  const [changed, setDraft] = useState<Draft | undefined>(undefined);
  /** The text Undo took back, and how far the session was then: Redo brings it while nothing else was done. */
  const [undone, setUndone] = useState<{ draft: Draft; revision: number } | undefined>(undefined);
  /** Whether the text is shown side by side with the saved one, over itself. */
  const [compared, setCompared] = useState(false);
  // The session ended — saved, discarded, or because another view was chosen: the text went with it.
  if (!editing && (wanted || wantedView !== "layout" || changed !== undefined || undone !== undefined)) {
    setWanted(false);
    setView("layout");
    setDraft(undefined);
    setUndone(undefined);
  }
  // … and another that followed at once has a text of its own, as another layout of the page has.
  const mine = useCallback(
    (one: Draft | undefined) =>
      one?.session === session && (one.view === "page" || one.layout === layoutPage) ? one : undefined,
    [session, layoutPage],
  );
  const draft = changed?.view === view ? mine(changed) : undefined;
  /** The page's own text, and the same as it is saved. */
  const [pageText, savedPageText] =
    view === "page" ? [wholePage?.text, wholePage?.savedText] : [layoutText, savedLayoutText];

  const problemId = useId();
  const open = editing && wanted && layoutText !== undefined;
  // Without the text there is nothing to compare — and when it is back, nobody has asked for it again.
  if (!open && compared) setCompared(false);
  const meaning = useMemo(
    () => (draft === undefined || draft.view === "page" ? undefined : readMeaning(draft.text)),
    [draft, readMeaning],
  );
  // The saved layout again, in whatever spacing — every change undone: whatever this edit did to the layout, nothing is left of it.
  const restored = meaning !== undefined && meaning.text === savedLayoutText;
  const reading = useMemo<StructureReading | PageTextReading | undefined>(() => {
    if (!open || draft === undefined || restored) return undefined;
    // The whole layout is replaced: over a page that is not the one the text was begun on, it would undo what came since.
    if (draft.from !== pageText) return { problem: { kind: "page-changed" } };
    return draft.view === "page" ? wholePage?.read(draft.text) : readLayout(draft.text);
  }, [open, draft, restored, pageText, readLayout, wholePage]);
  const problem = reading?.problem;
  /** What the text changes about the page; undefined while it says what the page is — or cannot be taken. */
  const last = useMemo<StructureChange | undefined>(() => {
    const parted = meaning?.parted ?? [];
    if (restored) return layoutText === savedLayoutText ? undefined : { op: undefined, parted };
    if (reading === undefined || reading.problem !== undefined) return undefined;
    if ("op" in reading) return reading.same ? undefined : { op: reading.op, parted };
    return changeOf(reading);
  }, [meaning, restored, layoutText, savedLayoutText, reading]);
  /** Whether a text takes away the widget whose form stands open and is not finished: what is typed there goes with it. */
  const losesForm = useCallback(
    (parted: readonly string[]) => unfinished && editingCell !== undefined && parted.includes(editingCell.key),
    [unfinished, editingCell],
  );
  const formLost = losesForm(last?.parted ?? []);

  /** The caret's widget is the one in hand from here on: the text it is in goes. */
  const leaveCaret = useCallback(() => {
    const at = caret.current === undefined ? undefined : widgetAt(draft?.text ?? pageText ?? "", caret.current);
    if (at !== undefined) takeInHand(at);
    caret.current = undefined;
  }, [draft, pageText, takeInHand]);
  const caretAt = useCallback((path: FilePath) => {
    caret.current = path;
  }, []);

  /** "Customize": the session opens on the text of the layout. */
  const edit = useCallback(() => {
    startEditing();
    setView("layout");
    setWanted(true);
  }, [startEditing]);
  /**
   * From the page back to its text, within the session. What is typed in a widget's form is a change from here on: it
   * was made before the text's, and Undo and Redo go by that; and what names the widget beside the text says it.
   */
  const show = useCallback(() => {
    takeTyped();
    setOpening(widgetInHand());
    setWanted(true);
  }, [takeTyped, widgetInHand]);
  const change = useCallback(
    (typed: string) => {
      const from = draft === undefined ? pageText : draft.from;
      // Typing is the newest change: what was taken back before it is let go, as any new change lets it go — and a form
      // that a host shows beside the text was filled in before it.
      setUndone(undefined);
      takeTyped();
      forgetUndone();
      const text = view === "page" ? (wholePage?.settle(typed, draft?.text ?? pageText ?? "") ?? typed) : typed;
      // The saved text to the letter, whatever this edit did to the page: the page is that one at once, for whatever
      // stands beside the text. Only what would be lost with it waits to be asked about.
      const backTo = (): StructureChange | undefined => {
        if (text !== savedPageText || text === pageText) return undefined;
        if (view === "layout") return { op: undefined, parted: readMeaning(text)?.parted ?? [] };
        const again = wholePage?.read(text);
        return again === undefined || again.problem !== undefined ? undefined : changeOf(again);
      };
      const back = backTo();
      const atOnce = back !== undefined && !losesForm(back.parted);
      if (atOnce) changeWhole(back);
      setDraft(
        atOnce || text === from || text === pageText ? undefined : { session, view, layout: layoutPage, text, from },
      );
    },
    [
      draft,
      session,
      view,
      layoutPage,
      wholePage,
      pageText,
      savedPageText,
      readMeaning,
      losesForm,
      changeWhole,
      takeTyped,
      forgetUndone,
    ],
  );
  /**
   * To the page itself: what the text changed is a change of the session. A text with a problem is dropped, and so is
   * an unfinished form of a widget that is gone (`formLost`) — ask first.
   */
  const goBack = useCallback(() => {
    if (last !== undefined) changeWhole(last);
    leaveCaret();
    setDraft(undefined);
    setWanted(false);
  }, [last, changeWhole, leaveCaret]);
  /** To the other text of the same edit. What is typed in this one goes the same way as to the page: ask first where `goBack` does. */
  const showView = useCallback(
    (next: StructureView) => {
      takeTyped();
      if (last !== undefined) changeWhole(last);
      leaveCaret();
      setOpening(widgetInHand());
      setDraft(undefined);
      setCompared(false);
      // Asked for before its code is there, it does not take the place of the layout in the middle of what is typed.
      setView(wholePage === undefined ? "layout" : next);
      setWanted(true);
    },
    [takeTyped, last, changeWhole, leaveCaret, widgetInHand, wholePage],
  );
  const compare = useCallback(() => setCompared(true), []);
  const stopComparing = useCallback(() => setCompared(false), []);
  const save = useCallback((): StructureSaveOutcome => {
    if (problem !== undefined) return saveWith("invalid");
    const outcome = last === undefined ? saveSession() : saveWith(last);
    // It waits for a form that is not finished: that one stands on the page, and says there what it still needs.
    if (outcome === "invalid" && open) goBack();
    return outcome;
  }, [problem, last, saveSession, saveWith, open, goBack]);

  /**
   * The last change taken back. The text somebody typed is the newest one there is — also a text the page cannot
   * take: it goes first, whole, and the page's own is there again. Redo brings it last, after the older ones.
   */
  const undo = useCallback(() => {
    if (draft === undefined) return undoChange();
    setUndone({ draft, revision });
    setDraft(undefined);
  }, [draft, revision, undoChange]);
  const textOf = (one: StructureView) => (one === "page" ? wholePage?.text : layoutText);
  const undoneHere = mine(undone?.draft);
  const textUndone =
    undoneHere !== undefined && undone?.revision === revision && undoneHere.from === textOf(undoneHere.view)
      ? undoneHere
      : undefined;
  const redo = useCallback(() => {
    if (draft !== undefined) return;
    if (canRedo) return redoChange();
    if (textUndone === undefined) return;
    setDraft(textUndone);
    setView(textUndone.view);
    setUndone(undefined);
    show();
  }, [draft, canRedo, redoChange, textUndone, show]);

  /** What the edit is with the changed text of the whole page in it: that one may undo what was changed before. */
  const withText = useMemo(() => (last === undefined ? undefined : withPageText(last)), [last, withPageText]);
  // The text's change is one of the layout it is of — the whole page's is the page's. One that is of a layout which is
  // not there any more went with it.
  const textChanges = !restored && (last !== undefined || problem !== undefined);
  const textLost = changed?.session === session && changed.view === "layout" && changed.layout !== layoutPage;
  const here = view === "page" ? place.levels[0] : place.levels.at(-1);
  const wholePlace = useMemo<PagePlace>(() => {
    if (withText !== undefined) return withText.place;
    const { changedIn, lost } = place;
    const listed = !textChanges || here === undefined || changedIn.some((level) => level.at === here.at);
    const withHere = listed ? changedIn : here.at === undefined ? [here, ...changedIn] : [...changedIn, here];
    return { ...place, changedIn: withHere, lost: lost + (textLost ? 1 : 0) };
  }, [withText, place, here, textChanges, textLost]);

  const text = draft?.text ?? pageText ?? "";
  const savedText = savedPageText ?? "";
  /** The trees with the text's change in them. */
  const shownTrees = useMemo(() => withText?.trees ?? wouldSave(last), [withText, last, wouldSave]);
  return {
    /** The text is what the open session shows, in the page's place. */
    open,
    /** Which of the two texts it is, and the way to the other: `showView`. */
    view,
    showView,
    /** Whether the whole page is offered — `undefined`: to nobody here —, or why it is not in this edit. */
    wholePage: wholePageLock ?? (wholePage === undefined ? undefined : ("offered" as const)),
    /** Asks for it again after it has "failed" to load. */
    loadWholePage,
    /** In the whole page's text: where the version stands that is changed, and the widget to open it at. */
    version: view === "page" ? wholePage?.version : undefined,
    opensAt: useMemo(
      () => (view === "page" && opening !== undefined ? wholePage?.placeOf(opening) : undefined),
      [view, opening, wholePage],
    ),
    /** To be told where the caret is put in the text. */
    caretAt,
    text,
    /** The layout as it is saved, without anything this edit changed — in the text or on the page: what `text` is compared with. */
    savedText,
    /** There is something to compare. */
    differs: text !== savedText,
    /** The two stand side by side, until somebody closes that. */
    comparing: compared,
    compare,
    stopComparing,
    /** Somebody changed the text and has not taken it to the page: until then other edits would be of another page than it. */
    changed: draft !== undefined,
    /** Why the page cannot take the text as it is. */
    problem,
    /** The line it is said at in the text of the whole page; undefined where it has none. The editor tells it: `problemInLine`. */
    problemLine: view === "page" && problem !== undefined ? line : undefined,
    problemInLine,
    formLost: formLost ? editingCell?.key : undefined,
    /** The id of the element that says it: the bar's words, the editor's description. */
    problemId,
    /** The session's unsaved changes, the text's among them: none of the layout's once the text is the saved one again. */
    pendingChanges: restored ? changesBeside : (withText?.pendingChanges ?? pendingChanges + (textChanges ? 1 : 0)),
    /** Where one is on the page, and where the edit changed something, the text's change among it. */
    place: wholePlace,
    /** What is unsaved beside the text are the settings of widgets, and nothing else. */
    settingsBeside,
    /** The trees with the text's change in them: what a copy of the shown view is made of (usePageViews' `shownTrees`). */
    shownTrees,
    /** Whom Save would reach beside those the edit is for (page-reach.ts). */
    reach: useMemo(() => reaches(shownTrees), [reaches, shownTrees]),
    edit,
    show,
    change,
    goBack,
    save,
    undo,
    redo,
    canUndo: draft !== undefined || canUndo,
    canRedo: draft === undefined && (canRedo || textUndone !== undefined),
  };
}

/** What a text of the whole page changes, as the session takes it. */
function changeOf({ change }: Extract<PageTextReading, { problem?: undefined }>): StructureChange | undefined {
  if (change === undefined) return undefined;
  const { op, parted, ...whole } = change;
  return { op, parted, whole: { ...whole, whole: true } };
}

export type PageStructureState = ReturnType<typeof usePageStructure>;
