/**
 * What is OPEN over the grid, one at a time: a head's menu, a widget's box, the list of what can go into an area or into
 * slots. A press or the focus elsewhere closes it, and so does Escape, which gives the focus back to what opened it. Slots
 * are only drawn as long as their list is open: closed without a choice, that is said to be cancelled.
 */
import { useCallback, useLayoutEffect, useRef, useState } from "react";
import { spanOf } from "../areas";
import type { Span } from "../schema";
import { isEmptyArea, type Board } from "./board";
import { makeRoom, type Places } from "./measure";
import type { Axis } from "./redraw";
import * as words from "./words";

export type Opened =
  | { kind: "head"; axis: Axis; index: number }
  | { kind: "box"; cell: string }
  | { kind: "area"; area: string }
  /** The list for slots nobody drew an area in. */
  | { kind: "slots"; span: Span };

const isInside = (target: EventTarget | null) => target instanceof Element && target.closest("[data-opened]") !== null;

/** Whether the page has what it is about. */
function isThere(board: Board, what: Exclude<Opened, { kind: "head" }>): boolean {
  switch (what.kind) {
    case "box":
      return spanOf(board.tokens, what.cell) !== undefined;
    case "area":
      return isEmptyArea(board, what.area);
    case "slots":
      return what.span.r2 < board.height && what.span.c2 < board.width;
  }
}

/** Whether the page has lost it. Where a row or a column came or went, the number of a head may be another one's by now. */
function isLost(before: Board, now: Board, what: Opened): boolean {
  if (what.kind !== "head") return isThere(before, what) && !isThere(now, what);
  return what.axis === "column" ? before.width !== now.width : before.height !== now.height;
}

export function useOpened(places: Places, board: Board, say: (text: string) => void) {
  const { root, over } = places;
  const [state, setState] = useState<{ opened: Opened; byKeys: boolean } | undefined>(undefined);
  /** What somebody else's save, or an Undo, took away while it was open: it is closed for good, also if it comes again. */
  const [lost, setLost] = useState<Opened | undefined>(undefined);
  // State derived from a changed prop, set during render as React has it.
  const [seen, setSeen] = useState(board);
  if (board !== seen) {
    setSeen(board);
    if (state !== undefined && isLost(seen, board, state.opened)) {
      setState(undefined);
      setLost(state.opened);
    }
  }
  useLayoutEffect(() => {
    // The focus went with it, unless it was elsewhere.
    if (lost === undefined || (document.activeElement ?? document.body) !== document.body) return;
    const heads =
      lost.kind === "head" ? over.querySelectorAll<HTMLElement>(`[data-testid="css-grid-head-${lost.axis}"]`) : [];
    const next = lost.kind === "head" ? heads[Math.min(lost.index, heads.length - 1)] : undefined;
    (next ?? root.querySelector<HTMLElement>(".ww-css-grid-bench"))?.focus({ preventScroll: true });
  }, [root, over, lost]);
  const opened = state?.opened;
  const open = useCallback((what: Opened, byKeys: boolean) => setState({ opened: what, byKeys }), []);
  const close = useCallback(() => setState(undefined), []);

  useLayoutEffect(() => (opened === undefined ? undefined : makeRoom(places)), [places, opened]);

  /** What it was opened by takes the focus once Escape has closed it — not before: what is typed would count. */
  const opener = useRef<HTMLElement | undefined>(undefined);
  useLayoutEffect(() => {
    if (opened === undefined) opener.current?.focus();
    opener.current = undefined;
  }, [opened]);

  // Gone before the focus moves on with a choice that was made: that would be one beside it, and cancel what is done.
  useLayoutEffect(() => {
    if (opened === undefined) return;
    const dismiss = () => {
      close();
      if (opened.kind === "slots") say(words.CANCELLED);
    };
    const listening = new AbortController();
    const options = { signal: listening.signal, capture: true };
    window.addEventListener("pointerdown", ({ target }) => (isInside(target) ? undefined : dismiss()), options);
    window.addEventListener("focusin", ({ target }) => (isInside(target) ? undefined : dismiss()), options);
    window.addEventListener(
      "keydown",
      (event) => {
        if (event.key !== "Escape") return;
        event.preventDefault();
        event.stopPropagation();
        opener.current = over.querySelector<HTMLElement>('[aria-expanded="true"]') ?? undefined;
        dismiss();
      },
      options,
    );
    return () => listening.abort();
  }, [over, opened, close, say]);

  return { opened, byKeys: state?.byKeys === true, open, close };
}
