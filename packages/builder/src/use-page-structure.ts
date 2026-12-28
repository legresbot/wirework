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
 */
import { useCallback, useId, useMemo, useState } from "react";
import type { StructureChange, StructureReading } from "./page-structure";
import type { PagePlace, SaveOutcome, usePageEditing } from "./use-page-editing";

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
>;

/** What Save did: the session's outcome — `invalid` also where the text has a problem. */
export type StructureSaveOutcome = SaveOutcome;

/** A text somebody changed: in which session, of which layout, and what the page's own text was when they began. */
interface Draft {
  session: number;
  layout: string;
  text: string;
  from: string | undefined;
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
}: StructureSession) {
  /** Whether the open session shows the text; the page itself otherwise. */
  const [wanted, setWanted] = useState(false);
  /** The text as changed; undefined while it is the page's own. */
  const [changed, setDraft] = useState<Draft | undefined>(undefined);
  /** The text Undo took back, and how far the session was then: Redo brings it while nothing else was done. */
  const [undone, setUndone] = useState<{ draft: Draft; revision: number } | undefined>(undefined);
  /** Whether the text is shown side by side with the saved one, over itself. */
  const [compared, setCompared] = useState(false);
  // The session ended — saved, discarded, or because another view was chosen: the text went with it.
  if (!editing && (wanted || changed !== undefined || undone !== undefined)) {
    setWanted(false);
    setDraft(undefined);
    setUndone(undefined);
  }
  // … and another that followed at once has a text of its own, as another layout of the page has.
  const mine = useCallback(
    (one: Draft | undefined) => (one?.session === session && one.layout === layoutPage ? one : undefined),
    [session, layoutPage],
  );
  const draft = mine(changed);

  const problemId = useId();
  const open = editing && wanted && layoutText !== undefined;
  // Without the text there is nothing to compare — and when it is back, nobody has asked for it again.
  if (!open && compared) setCompared(false);
  const meaning = useMemo(() => (draft === undefined ? undefined : readMeaning(draft.text)), [draft, readMeaning]);
  // The saved layout again, in whatever spacing — every change undone: whatever this edit did to the layout, nothing is left of it.
  const restored = meaning !== undefined && meaning.text === savedLayoutText;
  const reading = useMemo<StructureReading | undefined>(() => {
    if (!open || draft === undefined || restored) return undefined;
    // The whole layout is replaced: over a page that is not the one the text was begun on, it would undo what came since.
    return draft.from === layoutText ? readLayout(draft.text) : { problem: { kind: "page-changed" } };
  }, [open, draft, restored, layoutText, readLayout]);
  const problem = reading?.problem;
  /** What the text changes about the page; undefined while it says what the page is — or cannot be taken. */
  const last = useMemo<StructureChange | undefined>(() => {
    const parted = meaning?.parted ?? [];
    if (restored) return layoutText === savedLayoutText ? undefined : { op: undefined, parted };
    return reading === undefined || reading.problem !== undefined || reading.same
      ? undefined
      : { op: reading.op, parted };
  }, [meaning, restored, layoutText, savedLayoutText, reading]);
  /** Whether a text takes away the widget whose form stands open and is not finished: what is typed there goes with it. */
  const losesForm = useCallback(
    (parted: readonly string[]) => unfinished && editingCell !== undefined && parted.includes(editingCell.key),
    [unfinished, editingCell],
  );
  const formLost = losesForm(last?.parted ?? []);

  /** "Customize": the session opens on the text. */
  const edit = useCallback(() => {
    startEditing();
    setWanted(true);
  }, [startEditing]);
  /**
   * From the page back to its text, within the session. What is typed in a widget's form is a change from here on: it
   * was made before the text's, and Undo and Redo go by that; and what names the widget beside the text says it.
   */
  const show = useCallback(() => {
    takeTyped();
    setWanted(true);
  }, [takeTyped]);
  const change = useCallback(
    (text: string) => {
      const from = draft === undefined ? layoutText : draft.from;
      // Typing is the newest change: what was taken back before it is let go, as any new change lets it go — and a form
      // that a host shows beside the text was filled in before it.
      setUndone(undefined);
      takeTyped();
      forgetUndone();
      // The saved layout to the letter, whatever this edit did to the page: the page is that one at once, for whatever
      // stands beside the text. Only what would be lost with it waits to be asked about.
      const parted = text === savedLayoutText && text !== layoutText ? (readMeaning(text)?.parted ?? []) : undefined;
      const back = parted !== undefined && !losesForm(parted);
      if (back) changeWhole({ op: undefined, parted });
      setDraft(back || text === from || text === layoutText ? undefined : { session, layout: layoutPage, text, from });
    },
    [
      draft,
      session,
      layoutPage,
      layoutText,
      savedLayoutText,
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
    setDraft(undefined);
    setWanted(false);
  }, [last, changeWhole]);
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
  const undoneHere = mine(undone?.draft);
  const textUndone = undone?.revision === revision && undoneHere?.from === layoutText ? undoneHere : undefined;
  const redo = useCallback(() => {
    if (draft !== undefined) return;
    if (canRedo) return redoChange();
    if (textUndone === undefined) return;
    setDraft(textUndone);
    setUndone(undefined);
    show();
  }, [draft, canRedo, redoChange, textUndone, show]);

  // The text's change is one of the layout it is of. One that is of a layout which is not there any more went with it.
  const textChanges = !restored && (last !== undefined || problem !== undefined);
  const textLost = changed?.session === session && changed.layout !== layoutPage;
  const here = place.levels.at(-1);
  const wholePlace = useMemo<PagePlace>(() => {
    const listed = place.changedIn.some((level) => level.at === here?.at);
    return {
      ...place,
      changedIn: textChanges && !listed && here !== undefined ? [...place.changedIn, here] : place.changedIn,
      lost: place.lost + (textLost ? 1 : 0),
    };
  }, [place, here, textChanges, textLost]);

  const text = draft?.text ?? layoutText ?? "";
  const savedText = savedLayoutText ?? "";
  return {
    /** The text is what the open session shows, in the page's place. */
    open,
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
    formLost: formLost ? editingCell?.key : undefined,
    /** The id of the element that says it: the bar's words, the editor's description. */
    problemId,
    /** The session's unsaved changes, the text's among them: none of the layout's once the text is the saved one again. */
    pendingChanges: restored ? changesBeside : pendingChanges + (textChanges ? 1 : 0),
    /** Where one is on the page, and where the edit changed something, the text's change among it. */
    place: wholePlace,
    /** What is unsaved beside the text are the settings of widgets, and nothing else. */
    settingsBeside,
    /** The trees with the text's change in them: what a copy of the shown view is made of (usePageViews' `shownTrees`). */
    shownTrees: useMemo(() => wouldSave(last), [last, wouldSave]),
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

export type PageStructureState = ReturnType<typeof usePageStructure>;
