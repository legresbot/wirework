/**
 * PLACING: a widget picked up without dragging it — with the keyboard, a finger's tap, or "Move…" and "Change size…" of
 * its box. A target or a size is chosen step by step, by the arrow keys, the panel's buttons or a press on the page, and
 * nothing changes before it is put down. What each step would do is asked of the same functions the pointer asks
 * (outcomes.ts); the next step is steps.ts's.
 */
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent } from "react";
import { spanOf } from "../areas";
import type { Span } from "../schema";
import { slotAt, targetAt, type Point, type Target } from "./aim";
import { measure, showChosen, type Places } from "./measure";
import { moveOutcome, outcome, resizeOutcome, type Grid, type Outcome } from "./outcomes";
import { spanBetween } from "./redraw";
import { arrowOf, sizedBy, stepped, toEnd, type Arrow } from "./steps";
import { nameIn } from "./useLanding";
import * as words from "./words";

export type PlacingKind = "move" | "size";

export interface Placing {
  cell: string;
  kind: PlacingKind;
  /** Where it would go; "nowhere" for a widget off the grid until a place is chosen. */
  target: Target;
  /** What it would cover; undefined for a widget off the grid. */
  span: Span | undefined;
  /** Whether a step was made at all. */
  isChosen: boolean;
}

const PANEL = ".ww-css-grid-panel";
const FIRST: Target = { kind: "slot", row: 0, column: 0 };

function outcomeOf(grid: Grid, { cell, kind, target, span, isChosen }: Placing): Outcome {
  if (kind === "size" && span !== undefined) return resizeOutcome(grid, cell, span);
  return isChosen ? moveOutcome(grid, cell, target) : outcome(grid.nameOf(cell), words.PLACING.where);
}

export function usePlacing(
  places: Places,
  {
    grid,
    subject,
    land,
    say,
  }: {
    grid: Grid;
    /** The page as text: when somebody else changes it, a place chosen on the old one means nothing. */
    subject: string;
    land: (cell: string, result: Outcome) => void;
    say: (text: string) => void;
  },
) {
  const { tokens } = grid;
  const [placing, setPlacing] = useState<Placing | undefined>(undefined);
  const cell = placing?.cell;
  const kind = placing?.kind;
  const result = placing === undefined ? undefined : outcomeOf(grid, placing);

  const start = (id: string, as: PlacingKind) => {
    const span = spanOf(tokens, id);
    setPlacing({
      cell: id,
      kind: span === undefined ? "move" : as,
      target: span === undefined ? { kind: "nowhere" } : { kind: "slot", row: span.r1, column: span.c1 },
      span,
      isChosen: false,
    });
  };
  const aim = (target: Target) => setPlacing((now) => (now === undefined ? now : { ...now, target, isChosen: true }));
  const cover = (span: Span) => setPlacing((now) => (now === undefined ? now : { ...now, span, isChosen: true }));
  const step = (arrow: Arrow) => {
    if (placing === undefined) return;
    if (placing.kind === "size" && placing.span !== undefined) return cover(sizedBy(tokens, placing.span, arrow));
    aim(placing.target.kind === "nowhere" ? FIRST : stepped(tokens, placing.target, arrow));
  };
  /** A press on the page: the place it means — or, for a size, the slot the widget should reach. */
  const pointAt = (point: Point, finger: boolean) => {
    if (placing === undefined) return;
    const measured = measure(places);
    if (placing.kind === "size" && placing.span !== undefined) {
      return cover(spanBetween({ row: placing.span.r1, column: placing.span.c1 }, slotAt(measured, point)));
    }
    const target = targetAt(measured, point, { tokens, finger, aimed: undefined });
    if (target.kind !== "nowhere") aim(target);
  };

  /** Put down or cancelled already: the focus that moves on because of it cancels nothing. */
  const isOver = useRef(true);
  const giveUp = useCallback(
    (why: string) => {
      if (cell === undefined) return;
      isOver.current = true;
      const name = nameIn(places, cell);
      name?.focus({ preventScroll: true });
      setPlacing(undefined);
      // Hidden or removed while it was picked up, it is gone: there is nothing to say about it.
      if (name !== null) say(why);
    },
    [places, cell, say],
  );
  const cancel = useCallback(() => giveUp(words.CANCELLED), [giveUp]);
  const end = () => {
    isOver.current = true;
    setPlacing(undefined);
  };
  const finish = () => {
    if (placing === undefined || result?.next === undefined) return cancel();
    end();
    land(placing.cell, result);
  };
  const takeOff = () => {
    if (placing === undefined) return;
    end();
    land(placing.cell, moveOutcome(grid, placing.cell, { kind: "tray" }));
  };

  // The widget has the focus as long as the panel has not: also where a finger or a line of its box began it.
  useLayoutEffect(() => {
    if (cell === undefined || kind === undefined) return;
    isOver.current = false;
    if (document.activeElement?.closest(PANEL) === null) nameIn(places, cell)?.focus({ preventScroll: true });
  }, [places, cell, kind]);
  // The widget comes into sight, and then every target does.
  const key = result?.key;
  useLayoutEffect(() => {
    if (cell === undefined) return;
    // "Put it here" goes grey where nothing would change: the arrows must not lose the focus with it.
    if (document.activeElement?.matches(":disabled") === true) nameIn(places, cell)?.focus({ preventScroll: true });
    showChosen(places);
  }, [places, cell, key]);
  useEffect(() => {
    if (cell === undefined) return;
    const listening = new AbortController();
    const options = { signal: listening.signal, capture: true };
    window.addEventListener(
      "focusin",
      ({ target }) => {
        if (isOver.current || (target instanceof Element && target.closest("[data-placing]") !== null)) return;
        isOver.current = true;
        setPlacing(undefined);
        say(words.CANCELLED);
      },
      options,
    );
    window.addEventListener(
      "keydown",
      (event) => {
        if (event.key !== "Escape") return;
        event.preventDefault();
        event.stopPropagation();
        cancel();
      },
      options,
    );
    return () => listening.abort();
  }, [cell, cancel, say]);
  // Somebody else has changed the page. Whatever puts the widget down has ended this before its own change comes.
  const latest = useRef(giveUp);
  useEffect(() => void (latest.current = giveUp));
  useEffect(
    () => () => {
      if (!isOver.current) latest.current(words.OVERTAKEN);
    },
    [subject],
  );

  /**
   * Tab goes from the widget to the panel's buttons and back, never past them: what lies between them on the page would
   * cancel, and who hears the page has no other way to the buttons.
   */
  const tabTo = (by: 1 | -1) => {
    if (cell === undefined) return;
    const own = nameIn(places, cell);
    const buttons = places.below.querySelectorAll<HTMLElement>(`${PANEL} button:not(:disabled)`);
    const stops = [...(own === null ? [] : [own]), ...buttons];
    const at = stops.findIndex((stop) => stop === document.activeElement);
    stops.at((at + by) % stops.length)?.focus({ preventScroll: true });
  };
  /** The keys that mean the same on the widget and in the panel; whether this was one of them. */
  const steer = (event: KeyboardEvent<HTMLElement>): boolean => {
    const arrow = arrowOf(event.key);
    if (event.key === "Tab") tabTo(event.shiftKey ? -1 : 1);
    else if (arrow !== undefined) step(arrow);
    else if (placing?.kind === "move" && event.key === "Home") aim(toEnd(tokens, placing.target, "first"));
    else if (placing?.kind === "move" && event.key === "End") aim(toEnd(tokens, placing.target, "last"));
    else return false;
    event.preventDefault();
    return true;
  };
  /** On a widget's name: Enter picks it up — that is its click —, Shift with an arrow takes hold of its size. */
  const onNameKey = (id: string, event: KeyboardEvent<HTMLElement>) => {
    if (cell === id) {
      if (steer(event) || (event.key !== "Enter" && event.key !== " ")) return;
      event.preventDefault();
      return finish();
    }
    const [arrow, span] = [arrowOf(event.key), spanOf(tokens, id)];
    if (!event.shiftKey || arrow === undefined || span === undefined) return;
    event.preventDefault();
    setPlacing({ cell: id, kind: "size", target: FIRST, span: sizedBy(tokens, span, arrow), isChosen: true });
  };

  return { placing, outcome: result, start, step, pointAt, finish, cancel, takeOff, onNameKey, onPanelKey: steer };
}
