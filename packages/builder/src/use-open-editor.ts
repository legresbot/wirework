/**
 * The widget editor's place in the edit session: the cell it is open on, and what is typed in it that is no change of
 * the session yet. Nothing typed goes without a word (doc/ADR/0026-customization-ux.md): the editor tells what its form
 * holds (`EditableCell.typed`), and whatever closes it — Save, another widget, the page's text — takes that along as one
 * change more. So does another change made while it is open, for that one was made AFTER it: the form stays, and goes on
 * from what was taken (`EditableCell.taken`). While the form cannot be taken as it is, nothing closes it: it is pointed
 * at (`asked`) and says what it still needs. Undo and Discard let it go, and so does its own Cancel (`cancel`), with what
 * was taken from the form since it was opened.
 */
import { useCallback, useMemo, useRef, useState } from "react";
import type { Op } from "./page-edits";
import { sameContent } from "./same-content";
import type { ChangeNote } from "./use-edit-history";
import type { EditableCell, FinishedWidget, TypedWidget } from "./use-widget-editor";

/** The cell the editor is open on, with where it was opened: another location closes it. */
interface Selected {
  cellId: string;
  at: string | undefined;
  /** This opening of the form, as the changes typed in it name it (`ChangeNote.form`); another template's form is another one. */
  form: object;
  typed?: TypedWidget | undefined;
  /** The session's revision when it was typed: which changes came after it. */
  since?: number | undefined;
  taken?: FinishedWidget | undefined;
  asked?: object;
}

/** What the widget's form comes to, as a change of the session. */
export interface WidgetChange {
  op: Op;
  note: ChangeNote;
}

export interface OpenEditorInput {
  at: string | undefined;
  /** The session's, which grows with every change (use-edit-history.ts). */
  revision: number;
  /** The cell as the editor takes it; undefined when the shown layout has no such widget. */
  editable: (cellId: string) => EditableCell | undefined;
  /** What a form comes to; undefined for a cell nothing can be saved in. */
  changeOf: (cell: EditableCell, typed: FinishedWidget) => WidgetChange | undefined;
  /** A change made, into the session. */
  push: (op: Op, note: ChangeNote) => void;
  /** What was typed in a form, out of the session again. */
  forget: (form: object) => void;
}

export function useOpenEditor({ at, revision, editable, changeOf, push, forget }: OpenEditorInput) {
  const [selected, setSelected] = useState<Selected | null>(null);
  if (selected?.typed !== undefined && selected.since === undefined) setSelected({ ...selected, since: revision });
  const here = selected?.at === at ? selected : null;
  const { cellId, form, asked, taken } = here ?? {};
  // An editor that asks for the same again — its form drawn once more — is no news.
  const tell = useCallback((typed: TypedWidget | undefined) => {
    setSelected((current) =>
      current === null || sameContent(current.typed, typed) ? current : { ...current, typed, since: undefined },
    );
  }, []);
  const editingCell = useMemo<EditableCell | undefined>(() => {
    const cell = cellId === undefined ? undefined : editable(cellId);
    if (cell === undefined) return undefined;
    return {
      ...cell,
      typed: tell,
      ...(taken === undefined ? {} : { taken }),
      ...(asked === undefined ? {} : { asked }),
    };
  }, [cellId, asked, taken, editable, tell]);

  const typed = editingCell === undefined ? undefined : here?.typed;
  /** What is typed, as the change it will be; undefined while there is none, or none that could be. */
  const waiting = useMemo(
    () =>
      editingCell === undefined || typed === undefined || typed === "unfinished"
        ? undefined
        : changeOf(editingCell, typed),
    [editingCell, typed, changeOf],
  );
  const unfinished = typed !== undefined && waiting === undefined;

  const close = useCallback(() => setSelected(null), []);
  const point = useCallback(() => setSelected((current) => current && { ...current, asked: {} }), []);
  /** What was taken last: a layout may report twice before the page is drawn again. */
  const recorded = useRef<WidgetChange | undefined>(undefined);
  /** What is typed becomes a change of its own, before the one that comes now; what cannot be one stays in the form. */
  const take = useCallback(() => {
    if (waiting === undefined || form === undefined || recorded.current === waiting) return;
    recorded.current = waiting;
    push(waiting.op, { ...waiting.note, form });
    setSelected((current) =>
      current === null || current.typed === "unfinished"
        ? current
        : { ...current, typed: undefined, since: undefined, taken: current.typed },
    );
  }, [waiting, form, push]);
  /** The same before the form is another's: false while it cannot be taken — then it stays, and is pointed at. */
  const settle = useCallback((): boolean => {
    if (unfinished) {
      point();
      return false;
    }
    take();
    setSelected((current) => current && { ...current, form: {} });
    return true;
  }, [unfinished, point, take]);
  /** The form's own Cancel: what was typed in it goes, also what another change made one of its own meanwhile. */
  const cancel = useCallback(() => {
    if (form !== undefined) forget(form);
    close();
  }, [form, forget, close]);
  /** Close the editor for something else; false when it stays, because of what is typed. */
  const leave = useCallback((): boolean => {
    const settled = settle();
    if (settled) close();
    return settled;
  }, [settle, close]);
  const select = useCallback(
    (next: string) => {
      if (here?.cellId !== next && settle()) setSelected({ cellId: next, at, form: {} });
    },
    [here, at, settle],
  );

  return {
    editingCell,
    /** Something is typed that is no change of the session yet. */
    typed: typed !== undefined,
    /** The session's revision when it was typed. */
    since: here?.since ?? revision,
    waiting,
    unfinished,
    select,
    point,
    take,
    settle,
    leave,
    cancel,
    close,
  };
}
