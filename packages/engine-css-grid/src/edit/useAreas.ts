/**
 * Everything one does to a widget and to an empty area, and to the slots nothing is in: moved, pulled, taken off, drawn and
 * filled — by the pointer as a gesture, by a finger's tap or a key as a press. What each of them means is gestures.ts's
 * and outcomes.ts's.
 */
import type { KeyboardEvent, MouseEvent, PointerEvent } from "react";
import type { NewCellPlace } from "@wirework/schema";
import type { NewWidgetAsked } from "@wirework/react";
import { cleared, spanOf } from "../areas";
import type { Span } from "../schema";
import { areaPlace, slotsPlace } from "../spots";
import type { Board } from "./board";
import { drawing, moving, pulling } from "./gestures";
import { drawOutcome, inSentences, moveOutcome, resizeOutcome, type Grid, type Outcome } from "./outcomes";
import { nextEmptyArea, redrawn, type ResizeEdge, type Slot } from "./redraw";
import { isKey, type IsFinger } from "./press";
import { arrowOf, drawnBy } from "./steps";
import type { useGesture } from "./useGesture";
import { slotAt, type useLanding } from "./useLanding";
import type { useOpened } from "./useOpened";
import type { usePlacing } from "./usePlacing";
import * as words from "./words";

export function useAreas(
  board: Board,
  grid: Grid,
  { begin }: Pick<ReturnType<typeof useGesture>, "begin">,
  { say, report, land }: ReturnType<typeof useLanding>,
  { opened, open, close }: ReturnType<typeof useOpened>,
  placing: ReturnType<typeof usePlacing>,
  isFinger: IsFinger,
  over: HTMLElement,
  onNewWidget: ((asked: NewWidgetAsked) => void) | undefined,
) {
  const { tokens, cellIds } = board;

  /** A finger moves a widget by its grip only: everywhere else it scrolls. */
  const startMove = (id: string, event: PointerEvent<HTMLElement>) => {
    const isGrip = event.target instanceof Element && event.target.closest(".ww-css-grid-grip") !== null;
    if (event.pointerType === "touch" && !isGrip) return;
    const press = grid.isEmptyArea(id)
      ? () => open({ kind: "area", area: id }, false)
      : spanOf(tokens, id) === undefined
        ? () => placing.start(id, "move")
        : undefined;
    begin(
      event,
      moving(grid, id, (result) => land(id, result), press),
    );
  };
  /** A press that is no gesture: a key's, or a finger's. */
  const tap = (id: string, event: MouseEvent<HTMLElement>) => {
    if (isFinger(event) && grid.isEmptyArea(id)) open({ kind: "area", area: id }, false);
    else if (isFinger(event) || isKey(event)) placing.start(id, "move");
  };
  const startPull = (id: string, edge: ResizeEdge, event: PointerEvent<HTMLElement>) =>
    begin(
      event,
      pulling(grid, id, edge, (result) => land(id, result)),
    );
  const takeOff = (id: string) => {
    close();
    land(id, moveOutcome(grid, id, { kind: "tray" }));
  };
  /** An empty area is gone, and the focus on the first of the slots it leaves. */
  const takeAway = (area: string) => {
    const span = spanOf(tokens, area);
    close();
    report(
      redrawn(cleared(tokens, area), tokens),
      words.isGone(words.emptyArea(area)),
      span === undefined ? undefined : slotAt(span.r1, span.c1),
    );
  };

  /** The slots a list is open for, or this one alone. */
  const askedFrom = ({ row, column }: Slot): Span =>
    opened?.kind === "slots" ? opened.span : { r1: row, c1: column, r2: row, c2: column };
  /** From an empty slot on: an area, whose list opens; a press alone asks what goes into the slot. */
  const startDraw = ({ row, column }: Slot, event: PointerEvent<HTMLElement>) => {
    const draw = (id: string, result: Outcome) => {
      land(id, result);
      open({ kind: "area", area: id }, false);
    };
    const ask = () => open({ kind: "slots", span: { r1: row, c1: column, r2: row, c2: column } }, false);
    begin(event, drawing(grid, cellIds, { row, column }, draw, ask));
  };
  const tapSlot = (slot: Slot, event: MouseEvent<HTMLElement>) => {
    if (isFinger(event) || isKey(event)) open({ kind: "slots", span: askedFrom(slot) }, isKey(event));
  };
  /** Shift with an arrow draws from the slot on, a slot at a time; Enter then goes into the list. */
  const onSlotKey = (slot: Slot, event: KeyboardEvent<HTMLElement>) => {
    const arrow = arrowOf(event.key);
    if (!event.shiftKey || arrow === undefined) return;
    event.preventDefault();
    const span = drawnBy(tokens, askedFrom(slot), arrow);
    if (span === undefined) return say(words.NO_FURTHER);
    open({ kind: "slots", span }, false);
    const { others } = drawOutcome(grid, nextEmptyArea(tokens, cellIds), span);
    say(inSentences(`${words.NEW_AREA}: ${words.placeWords(span)}.`, others));
  };
  const fillArea = (area: string, id: string) => {
    const span = spanOf(tokens, area);
    close();
    if (span !== undefined) land(id, moveOutcome(grid, id, { kind: "slot", row: span.r1, column: span.c1 }));
  };
  const fillSlots = (span: Span, id: string) => {
    close();
    land(id, resizeOutcome(grid, id, span));
  };
  const keepSlots = (span: Span) => {
    const id = nextEmptyArea(tokens, cellIds);
    close();
    land(id, drawOutcome(grid, id, span));
  };

  /**
   * A new widget is asked for where the list is open. The list goes, and what opened it gets the keyboard back when the
   * host's own form is left.
   */
  const askNew =
    onNewWidget &&
    ((place: NewCellPlace) => {
      const opener = over.querySelector<HTMLElement>('[aria-expanded="true"]');
      const beside = (over.querySelector("[data-opened]") ?? over).getBoundingClientRect();
      close();
      onNewWidget({ place, beside, ...(opener === null ? {} : { opener }) });
    });

  return {
    askNewInto: askNew && ((area: string) => askNew(areaPlace(area))),
    askNewAt: askNew && ((slots: Span) => askNew(slotsPlace(tokens, slots))),
    startMove,
    tap,
    startPull,
    takeOff,
    takeAway,
    startDraw,
    tapSlot,
    onSlotKey,
    fillArea,
    fillSlots,
    keepSlots,
  };
}
