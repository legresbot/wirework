/**
 * ALL logic of the list beside the page's structure as text (guidelines: render-only components): the widgets of the
 * layout that is edited, and those hidden from it, by the names they say on the page; what a press does; and when the
 * list has to wait, because the text itself is being changed.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import type { PageStructureState, usePageEditing } from "@wirework/builder";
import type { CellTitle } from "./widget-words";

/** What the list shows and does: what `usePageEditing` returns. */
export type StructureListSession = Pick<
  ReturnType<typeof usePageEditing>,
  "cells" | "removeCellById" | "hiddenCells" | "restoreCell" | "context"
> &
  Partial<Pick<ReturnType<typeof usePageEditing>, "goesForGood">>;

export interface StructureListInput {
  session: StructureListSession;
  structure: Pick<PageStructureState, "changed" | "problem">;
  cellTitle: CellTitle;
  /** Show a cell's place in the text. */
  onFind: (cellId: string) => void;
}

/** A widget of the page: there, or hidden by who edits it. */
export interface StructureRow {
  id: string;
  name: string;
  hidden: boolean;
  /** Taken off and saved, it cannot be shown again: its button says Remove, not Hide. */
  forGood: boolean;
}

/**
 * The place in the text that was asked for last: a cell is written with its id, in the text's own spelling. It goes
 * with the editor — a text that is shown again begins at its top.
 */
export function useFind() {
  const [find, setFind] = useState<{ text: string } | undefined>(undefined);
  const onFind = useCallback((cellId: string) => setFind({ text: `"id": ${JSON.stringify(cellId)}` }), []);
  return { find, onFind };
}

/**
 * The rows' order: the layout's, and a hidden widget after the one it follows where it stands. A row that is there
 * keeps its place, whatever becomes of its widget: the next one must not slide under the same press.
 */
function withNewRows(order: readonly string[], { cells, hiddenCells }: StructureListSession): readonly string[] {
  const shown = cells.map((cell) => cell.key).filter((id) => !order.includes(id));
  const hidden = hiddenCells.filter(({ id }) => !order.includes(id));
  if (shown.length + hidden.length === 0) return order;
  return hidden.reduce(
    (rows, { id, after }) => {
      const place = after === undefined ? 0 : rows.indexOf(after) + 1;
      return [...rows.slice(0, place), id, ...rows.slice(place)];
    },
    [...order, ...shown],
  );
}

export function useStructureList({ session, structure, cellTitle, onFind }: StructureListInput) {
  const { cells, hiddenCells, removeCellById, restoreCell, context } = session;
  const shared = context.target === "base";
  const { goesForGood = () => shared } = session;
  const listed: StructureRow[] = [
    ...cells.map((cell) => ({ id: cell.key, name: cellTitle(cell.key, cell), hidden: false })),
    ...hiddenCells.map((cell) => ({ id: cell.id, name: cellTitle(cell.id, cell), hidden: true })),
  ].map((row) => ({ ...row, forGood: goesForGood(row.id) }));
  const [before, setOrder] = useState<readonly string[]>([]);
  const order = withNewRows(before, session);
  if (order !== before) setOrder(order);
  const rows = [...listed].sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id));

  /** The row whose widget was just taken off: removed from the shared page it is gone, and its button with it. */
  const listRef = useRef<HTMLElement>(null);
  const left = useRef<{ id: string; index: number } | undefined>(undefined);
  useEffect(() => {
    if (left.current === undefined) return;
    const { id, index } = left.current;
    left.current = undefined;
    const list = listRef.current;
    if (list === null || rows.some((row) => row.id === id)) return;
    const buttons = list.querySelectorAll<HTMLElement>("li > button:last-child");
    (buttons[Math.min(index, buttons.length - 1)] ?? list).focus();
  });
  const takeOff = useCallback(
    (id: string, index: number) => {
      left.current = { id, index };
      removeCellById(id);
    },
    [removeCellById],
  );
  const showAgain = useCallback(
    (id: string) => {
      restoreCell(id);
      onFind(id);
    },
    [restoreCell, onFind],
  );

  return {
    rows,
    listRef,
    takeOff,
    showAgain,
    /** Why nothing can be hidden or shown now: the text is changed and not yet the page's, or cannot be taken at all. */
    waits: structure.problem !== undefined ? ("broken" as const) : structure.changed ? ("changed" as const) : undefined,
    /** On the shared page a widget is removed, for everybody; anywhere else hidden, but for one that goes for good. */
    shared,
    someForGood: rows.some(({ forGood, hidden }) => forGood && !hidden),
    /** The layout edited is one inside a widget, not the page's own. */
    inside: context.at !== undefined,
  };
}
