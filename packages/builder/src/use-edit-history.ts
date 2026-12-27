/**
 * The changes of the open edit session, as a PERSON counts them: one press is one change, one Undo takes one back,
 * one Redo brings it again. `usePageEditing` keeps its ops here and nowhere else; what an op does is page-edits.ts.
 *
 * A layout library answers a change with one of its own: a cell is hidden, the grid closes the gap and reports where
 * the others went. That is the same press, so it joins the change it came from (`report`) — and what the library
 * reports after an Undo or a Redo is its echo of the page it was just given, and no change at all. Which press
 * something came from is known by counting them on the window; where none was seen (a script, a test that calls the
 * hook) every report is a change of its own.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import type { Op } from "./page-edits";

/** What a change says of itself beside what it does. */
export interface ChangeNote {
  /** The widget template whose wiring it writes: the model's path and the template's name. */
  wires?: { model: string; template: string };
  /** The id of the widget it added: chosen then, and perhaps somebody else's by the time it is saved (page-ids.ts). */
  added?: string;
  /** It was made before the press that records it — words typed, then a widget dragged: what the layout reports is no answer to it. */
  earlier?: true;
}

/** One change: what it does, the press it came from, and which one of the session it is. */
interface Step extends ChangeNote {
  op: Op;
  /** 0: none that was seen. */
  press: number;
  revision: number;
}

interface History {
  done: readonly Step[];
  /** What Undo took back, the last one last. A new change lets it go. */
  undone: readonly Step[];
  /** Grows with every new change, never with Undo or Redo: what is kept beside the history asks it whether it is still of today. */
  revision: number;
}

const STARTED: History = { done: [], undone: [], revision: 0 };

const joined = (first: Step, op: Op): Step => ({ ...first, op: (trees) => op(first.op(trees)) });

/** The person's presses — a pointer put down, a key —, counted before anything on the page hears of them. */
function usePresses() {
  const presses = useRef(0);
  useEffect(() => {
    const next = () => {
      presses.current += 1;
    };
    window.addEventListener("pointerdown", next, true);
    window.addEventListener("keydown", next, true);
    return () => {
      window.removeEventListener("pointerdown", next, true);
      window.removeEventListener("keydown", next, true);
    };
  }, []);
  return presses;
}

export function useEditHistory() {
  /** null = no open session. */
  const [history, setHistory] = useState<History | null>(null);
  const presses = usePresses();
  /** The press that was an Undo or a Redo. */
  const steppedAt = useRef<number | undefined>(undefined);

  const begin = useCallback(() => setHistory(STARTED), []);
  const end = useCallback(() => setHistory(null), []);

  /** A change the person made. Outside a session it goes nowhere. */
  const push = useCallback(
    (op: Op, note: ChangeNote = {}) => {
      const press = note.earlier === true ? 0 : presses.current;
      setHistory((current) => {
        if (current === null) return null;
        const revision = current.revision + 1;
        return { done: [...current.done, { ...note, op, press, revision }], undone: [], revision };
      });
    },
    [presses],
  );

  /** A change the LAYOUT reports: a drag, a resize — or its answer to the change the same press has made already. */
  const report = useCallback(
    (op: Op) => {
      const press = presses.current;
      if (press !== 0 && press === steppedAt.current) return;
      setHistory((current) => {
        if (current === null) return null;
        const last = current.done.at(-1);
        const revision = current.revision + 1;
        const done =
          press !== 0 && last?.press === press
            ? [...current.done.slice(0, -1), joined(last, op)]
            : [...current.done, { op, press, revision }];
        return { done, undone: [], revision };
      });
    },
    [presses],
  );

  const undo = useCallback(() => {
    steppedAt.current = presses.current;
    setHistory((current) => {
      const last = current?.done.at(-1);
      return current === null || last === undefined
        ? current
        : { ...current, done: current.done.slice(0, -1), undone: [...current.undone, last] };
    });
  }, [presses]);
  const redo = useCallback(() => {
    steppedAt.current = presses.current;
    setHistory((current) => {
      const next = current?.undone.at(-1);
      return current === null || next === undefined
        ? current
        : { ...current, done: [...current.done, next], undone: current.undone.slice(0, -1) };
    });
  }, [presses]);
  /** What was taken back is let go, as a new change lets it go: something else was begun meanwhile (the text). */
  const forgetUndone = useCallback(
    () =>
      setHistory((current) => (current === null || current.undone.length === 0 ? current : { ...current, undone: [] })),
    [],
  );

  return {
    /** The open session's changes in order; null without a session. */
    steps: history?.done ?? null,
    revision: history?.revision ?? 0,
    /** The revision that the change came with which Undo would take back, and the one that Redo would bring. */
    lastDone: history?.done.at(-1)?.revision,
    lastUndone: history?.undone.at(-1)?.revision,
    canUndo: (history?.done.length ?? 0) > 0,
    canRedo: (history?.undone.length ?? 0) > 0,
    begin,
    end,
    push,
    report,
    undo,
    redo,
    forgetUndone,
  };
}
