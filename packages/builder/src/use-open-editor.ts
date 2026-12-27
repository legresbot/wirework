/**
 * The widget editor's place in the edit session: the cell it is open on, and what is typed in it that is no change of
 * the session yet. Nothing typed goes without a word (doc/ADR/0026-customization-ux.md): the editor tells what its form
 * holds (`EditableCell.typed`), and whatever closes it — Save, another widget, the page's text — takes that along as one
 * change more. While the form cannot be taken as it is, nothing of the kind closes it: it is pointed at (`asked`) and
 * says what it still needs. Its own Cancel, Undo and Discard let it go.
 */
import { useCallback, useMemo, useState } from "react";
import type { Op } from "./page-edits";
import { sameContent } from "./same-content";
import type { ChangeNote } from "./use-edit-history";
import type { EditableCell, TypedWidget } from "./use-widget-editor";

/** The cell the editor is open on, with where it was opened: another location closes it. */
interface Selected {
  cellId: string;
  at: string | undefined;
  typed?: TypedWidget | undefined;
  asked?: object;
}

/** What the widget's form comes to, as a change of the session. */
export interface WidgetChange {
  op: Op;
  note: ChangeNote;
}

export interface OpenEditorInput {
  at: string | undefined;
  /** The cell as the editor takes it; undefined when the shown layout has no such widget. */
  editable: (cellId: string) => EditableCell | undefined;
  /** What a form comes to; undefined for a cell nothing can be saved in. */
  changeOf: (cell: EditableCell, typed: Exclude<TypedWidget, "unfinished">) => WidgetChange | undefined;
  /** A change made, into the session. */
  push: (op: Op, note: ChangeNote) => void;
}

export function useOpenEditor({ at, editable, changeOf, push }: OpenEditorInput) {
  const [selected, setSelected] = useState<Selected | null>(null);
  const here = selected?.at === at ? selected : null;
  const { cellId, asked } = here ?? {};
  // An editor that asks for the same again — its form drawn once more — is no news.
  const tell = useCallback((typed: TypedWidget | undefined) => {
    setSelected((current) => (current === null || sameContent(current.typed, typed) ? current : { ...current, typed }));
  }, []);
  const editingCell = useMemo<EditableCell | undefined>(() => {
    const cell = cellId === undefined ? undefined : editable(cellId);
    return cell === undefined ? undefined : { ...cell, typed: tell, ...(asked === undefined ? {} : { asked }) };
  }, [cellId, asked, editable, tell]);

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
  /** Before something else closes the editor: what is typed becomes a change. False while it cannot — then nothing closes. */
  const take = useCallback((): boolean => {
    if (unfinished) {
      point();
      return false;
    }
    if (waiting !== undefined) {
      push(waiting.op, waiting.note);
      setSelected((current) => current && { ...current, typed: undefined });
    }
    return true;
  }, [unfinished, waiting, point, push]);
  /** Close the editor for something else; false when it stays, because of what is typed. */
  const leave = useCallback((): boolean => {
    const taken = take();
    if (taken) close();
    return taken;
  }, [take, close]);
  const select = useCallback(
    (next: string) => {
      if (here?.cellId !== next && take()) setSelected({ cellId: next, at });
    },
    [here, at, take],
  );

  return {
    editingCell,
    /** Something is typed that is no change of the session yet. */
    typed: typed !== undefined,
    waiting,
    unfinished,
    select,
    point,
    take,
    leave,
    close,
  };
}
