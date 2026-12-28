/**
 * The changes of the open edit session, as a PERSON counts them: one press is one change, one Undo takes one back,
 * one Redo brings it again. `usePageEditing` keeps its ops here and nowhere else; what an op does is page-edits.ts.
 *
 * A layout library answers a change with one of its own: a cell is hidden, the grid closes the gap and reports where
 * the others went. That is the same press, so it joins the change it came from (`report`) — and what the library
 * reports after an Undo or a Redo is its echo of the page it was just given, and no change at all. Nor is it one when
 * somebody else saved the page and nothing was pressed since: nobody here did a thing. Which press something came from
 * is known by counting them on the window; where none was seen (a script, a test that calls the hook) every report is a
 * change of its own.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import type { Op } from "./page-edits";

/** What a change says of itself beside what it does. */
export interface ChangeNote {
  /** The layout it was made in: the page's own when absent, else the one inside the containers chained here. */
  at?: string | undefined;
  /** The cell whose WIDGET it changes — its settings, its template —; absent when it changes the layout: what is moved, taken out, wrapped. */
  cell?: string;
  /** It chose another view of the page: the changes after it are of that one's layout. */
  chose?: true;
  /** The widget template whose wiring it writes: the model's path and the template's name. */
  wires?: { model: string; template: string };
  /** The ids of the widgets it added: chosen then, and perhaps somebody else's by the time it is saved (page-ids.ts). */
  added?: readonly string[];
  /** The page was changed as text, with all that is inside its widgets (page-text.ts). */
  whole?: true;
  /** … and what that does beside the page's own layout, when it does more than change it. */
  beside?: Op | undefined;
  /**
   * The opening of a widget's form it was typed in (use-open-editor.ts): what is typed there becomes a change when
   * another one follows. So it was made before the press that records it, and what the layout reports is no answer to it.
   */
  form?: object;
}

/** One change: what it does, the press it came from, and which one of the session it is. */
export interface Step extends ChangeNote {
  op: Op;
  /** … without what the layout answered to it. */
  own: Op;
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

const joined = (first: Step, op: Op): Step => ({ ...first, op: (trees, past) => op(first.op(trees, past), past) });

/**
 * The person's presses — a pointer put down, a key —, counted before anything on the page hears of them; and what the
 * layout was saved as when they last did something. Letting go is doing something: a widget was dragged meanwhile.
 */
function usePresses() {
  const presses = useRef(0);
  const saved = useRef<string | undefined>(undefined);
  const savedThen = useRef<string | undefined>(undefined);
  /** Where on the page the pointer was put down last. */
  const pressedOn = useRef<EventTarget | null>(null);
  useEffect(() => {
    const seen = () => {
      savedThen.current = saved.current;
    };
    const next = (event: Event) => {
      presses.current += 1;
      if (event.type === "pointerdown") pressedOn.current = event.target;
      seen();
    };
    const listened = [
      ["pointerdown", next],
      ["keydown", next],
      ["pointerup", seen],
      ["drop", seen],
    ] as const;
    for (const [name, listener] of listened) window.addEventListener(name, listener, true);
    return () => {
      for (const [name, listener] of listened) window.removeEventListener(name, listener, true);
    };
  }, []);
  /** What the shown layout is saved as by now. */
  const savedAs = useCallback((text: string | undefined) => {
    saved.current = text;
  }, []);
  /** The cells the pointer was put down in, the innermost first: a page's cell says its id (`data-cell`, @wirework/react). */
  const pressedCells = useCallback((): string[] => {
    const ids: string[] = [];
    let cell = pressedOn.current instanceof Element ? pressedOn.current.closest("[data-cell]") : null;
    while (cell !== null) {
      ids.push(cell.getAttribute("data-cell") ?? "");
      cell = cell.parentElement?.closest("[data-cell]") ?? null;
    }
    return ids;
  }, []);
  return { presses, savedThen, savedAs, pressedCells };
}

export function useEditHistory() {
  /** null = no open session. */
  const [history, setHistory] = useState<History | null>(null);
  const { presses, savedThen, savedAs, pressedCells } = usePresses();
  /** The press that was an Undo or a Redo. */
  const steppedAt = useRef<number | undefined>(undefined);

  const begin = useCallback(() => setHistory(STARTED), []);
  const end = useCallback(() => setHistory(null), []);

  /** A change the person made. Outside a session it goes nowhere. */
  const push = useCallback(
    (op: Op, note: ChangeNote = {}) => {
      const press = note.form === undefined ? presses.current : 0;
      setHistory((current) => {
        if (current === null) return null;
        const revision = current.revision + 1;
        return { done: [...current.done, { ...note, op, own: op, press, revision }], undone: [], revision };
      });
    },
    [presses],
  );

  /**
   * A change the LAYOUT reports: a drag, a resize — or its answer: to the change the same press has made already, or to
   * a layout that is `over` another saved one than the person last did something on.
   */
  const report = useCallback(
    (op: Op, { over, ...note }: ChangeNote & { over?: string | undefined } = {}) => {
      const press = presses.current;
      if (press !== 0 && (press === steppedAt.current || over !== savedThen.current)) return;
      setHistory((current) => {
        if (current === null) return null;
        const last = current.done.at(-1);
        const revision = current.revision + 1;
        const done =
          press !== 0 && last?.press === press
            ? [...current.done.slice(0, -1), joined(last, op)]
            : [...current.done, { ...note, op, own: op, press, revision }];
        return { done, undone: [], revision };
      });
    },
    [presses, savedThen],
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
  /** What was typed in this form is let go, wherever it stands among the changes: the others stay. */
  const forget = useCallback(
    (form: object) =>
      setHistory((current) =>
        current?.done.some((step) => step.form === form) === true
          ? { ...current, done: current.done.filter((step) => step.form !== form) }
          : current,
      ),
    [],
  );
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
    /** The layouts those two were made in. */
    undoAt: history?.done.at(-1)?.at,
    redoAt: history?.undone.at(-1)?.at,
    canUndo: (history?.done.length ?? 0) > 0,
    canRedo: (history?.undone.length ?? 0) > 0,
    begin,
    end,
    push,
    /** To be told what the shown layout is saved as, for `report` to know whether that is what the person had before them. */
    savedAs,
    pressedCells,
    report,
    undo,
    redo,
    forget,
    forgetUndone,
  };
}
