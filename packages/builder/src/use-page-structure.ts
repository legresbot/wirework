/**
 * ALL logic of the page's structure as text lives here (guidelines: render-only components): "Edit layout" opens the
 * edit session on the shown layout's JSON (doc/ADR/0033-page-structure-as-text.md), a text to read, to copy and to
 * change; going back shows the page itself, with what was changed in the text among the session's changes.
 *
 * The text belongs to the SESSION of `usePageEditing`, which stays the one place edits are kept: a text changed is
 * one unsaved change more, Save commits it with the others, and the end of the session — however it ends — is the
 * end of the text. Until somebody changes it, it follows the page. A text the page cannot take has a `problem`:
 * then nothing is saved, and it is dropped only by who was asked — or by who pressed Undo, and Redo brings it back.
 */
import { useCallback, useId, useMemo, useState } from "react";
import type { StructureReading } from "./page-structure";
import type { SaveOutcome, usePageEditing } from "./use-page-editing";

/** The edit session the text is of: what `usePageEditing` returns. */
export type StructureSession = Pick<
  ReturnType<typeof usePageEditing>,
  | "editing"
  | "session"
  | "pendingChanges"
  | "startEditing"
  | "save"
  | "clearCell"
  | "shownTrees"
  | "layoutText"
  | "readLayout"
  | "changeWhole"
  | "saveWith"
  | "undo"
  | "redo"
  | "canUndo"
  | "canRedo"
  | "revision"
  | "forgetUndone"
>;

/** What Save did — or `invalid`: the text has a problem, nothing was written and the session is still open. */
export type StructureSaveOutcome = SaveOutcome | "invalid";

/** A text somebody changed: in which session, and what the page's own text was when they began. */
interface Draft {
  session: number;
  text: string;
  from: string | undefined;
}

export function usePageStructure({
  editing,
  session,
  pendingChanges,
  startEditing,
  save: saveSession,
  clearCell,
  shownTrees,
  layoutText,
  readLayout,
  changeWhole,
  saveWith,
  undo: undoChange,
  redo: redoChange,
  canUndo,
  canRedo,
  revision,
  forgetUndone,
}: StructureSession) {
  /** Whether the open session shows the text; the page itself otherwise. */
  const [wanted, setWanted] = useState(false);
  /** The text as changed; undefined while it is the page's own. */
  const [changed, setDraft] = useState<Draft | undefined>(undefined);
  /** The text Undo took back, and how far the session was then: Redo brings it while nothing else was done. */
  const [undone, setUndone] = useState<{ draft: Draft; revision: number } | undefined>(undefined);
  // The session ended — saved, discarded, or because another view was chosen: the text went with it.
  if (!editing && (wanted || changed !== undefined || undone !== undefined)) {
    setWanted(false);
    setDraft(undefined);
    setUndone(undefined);
  }
  // … and another that followed at once has a text of its own.
  const draft = changed?.session === session ? changed : undefined;

  const problemId = useId();
  const open = editing && wanted && layoutText !== undefined;
  const reading = useMemo<StructureReading | undefined>(() => {
    if (!open || draft === undefined) return undefined;
    // The whole layout is replaced: over a page that is not the one the text was begun on, it would undo what came since.
    return draft.from === layoutText ? readLayout(draft.text) : { problem: { kind: "page-changed" } };
  }, [open, draft, layoutText, readLayout]);
  const problem = reading?.problem;
  const op = reading === undefined || reading.problem !== undefined || reading.same ? undefined : reading.op;

  /** "Edit layout": the session opens on the text. */
  const edit = useCallback(() => {
    startEditing();
    setWanted(true);
  }, [startEditing]);
  /** From the page back to its text, within the session. */
  const show = useCallback(() => {
    clearCell();
    setWanted(true);
  }, [clearCell]);
  const change = useCallback(
    (text: string) => {
      const from = draft === undefined ? layoutText : draft.from;
      // Typing is the newest change: what was taken back before it is let go, as any new change lets it go.
      setUndone(undefined);
      forgetUndone();
      setDraft(text === from || text === layoutText ? undefined : { session, text, from });
    },
    [draft, session, layoutText, forgetUndone],
  );
  /** To the page itself: what the text changed is a change of the session. A text with a problem is dropped — ask first. */
  const goBack = useCallback(() => {
    if (op !== undefined) changeWhole(op);
    setDraft(undefined);
    setWanted(false);
  }, [op, changeWhole]);
  const save = useCallback((): StructureSaveOutcome => {
    if (problem !== undefined) return "invalid";
    return op === undefined ? saveSession() : saveWith(op);
  }, [problem, op, saveSession, saveWith]);

  /**
   * The last change taken back. The text somebody typed is the newest one there is — also a text the page cannot
   * take: it goes first, whole, and the page's own is there again. Redo brings it last, after the older ones.
   */
  const undo = useCallback(() => {
    if (draft === undefined) return undoChange();
    setUndone({ draft, revision });
    setDraft(undefined);
  }, [draft, revision, undoChange]);
  const textUndone =
    undone?.draft.session === session && undone.revision === revision && undone.draft.from === layoutText
      ? undone.draft
      : undefined;
  const redo = useCallback(() => {
    if (draft !== undefined) return;
    if (canRedo) return redoChange();
    if (textUndone === undefined) return;
    setDraft(textUndone);
    setUndone(undefined);
    setWanted(true);
  }, [draft, canRedo, redoChange, textUndone]);

  return {
    /** The text is what the open session shows, in the page's place. */
    open,
    text: draft?.text ?? layoutText ?? "",
    /** Somebody changed the text and has not taken it to the page: until then other edits would be of another page than it. */
    changed: draft !== undefined,
    /** Why the page cannot take the text as it is. */
    problem,
    /** The id of the element that says it: the bar's words, the editor's description. */
    problemId,
    /** The session's unsaved changes, the text's among them. */
    pendingChanges: pendingChanges + (op === undefined && problem === undefined ? 0 : 1),
    /** The trees with the text's change in them: what a copy of the shown view is made of (usePageViews' `shownTrees`). */
    shownTrees: useMemo(() => (op === undefined ? shownTrees : op(shownTrees)), [op, shownTrees]),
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
