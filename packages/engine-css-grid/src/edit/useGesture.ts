/**
 * One GESTURE of the pointer, whatever it does: it begins after a few pixels, belongs to the pointer that began it — which
 * is captured, so an iframe, a drawer or the window's edge cannot take it away —, scrolls the page near the edge of what
 * shows it, and ends in a drop or, by Escape, a second pointer, another button, a context menu or a lost window, in
 * nothing at all. The grid is measured on every frame, so what is shown is always what lies under the pointer NOW. What the
 * gesture means is the caller's: a function from the measured grid and the point to an outcome (gestures.ts).
 */
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from "react";
import { inside, scrollSpeed, type Measured, type Point } from "./aim";
import { boxOf, measure, scrollerOf, shownBy, trayIn, type Places } from "./measure";
import type { Outcome } from "./outcomes";

export interface Gesture {
  /** The cursor everywhere while it lasts. */
  cursor: string;
  /** The widget it moves or pulls, shown faded or framed. */
  cell?: string | undefined;
  aim: (measured: Measured, point: Point) => Outcome;
  drop: (outcome: Outcome) => void;
  /**
   * The mouse let go where it was pressed: no gesture. A finger's press is the click that follows instead: what opened
   * under the finger before it would be pressed by it.
   */
  press?: (() => void) | undefined;
}

/** What is pressed becomes a gesture, given the grid and the point as they are at the press. */
export type MakeGesture = (measured: Measured, point: Point, finger: boolean) => Gesture | undefined;

/** The gesture as the view draws it. */
export interface Held {
  cursor: string;
  cell: string | undefined;
  outcome: Outcome;
}

/** This far a press may stray and still be a press; a finger is less steady. */
const STARTS_AT = { mouse: 4, finger: 10 };
/** The page scrolls only once the pointer has rested this long in its strip: one often just passes through. */
const SCROLL_AFTER = 150;
/** Where the sentence stands: right below a mouse, well above a finger. */
const TAG = { mouse: 12, finger: 56, edge: 8 };

const CURSOR = "--ww-css-grid-cursor";

interface At {
  point: Point;
  finger: boolean;
}

/** Puts the sentence beside the pointer, on its other side where the window ends. */
function place(tag: HTMLElement | null, at: At | undefined): void {
  if (tag === null || at === undefined) return;
  const { x, y } = at.point;
  const { offsetWidth: width, offsetHeight: height } = tag;
  const right = at.finger ? x - width / 2 : x + TAG.mouse;
  const left = right + width > window.innerWidth - TAG.edge ? window.innerWidth - TAG.edge - width : right;
  const below = at.finger ? y - TAG.finger - height : y + TAG.mouse;
  const top = below + height > window.innerHeight - TAG.edge ? y - TAG.mouse - height : below;
  tag.style.left = `${Math.max(TAG.edge, left)}px`;
  tag.style.top = `${top < TAG.edge ? y + (at.finger ? TAG.finger : TAG.mouse) : top}px`;
}

/** The pointer has this cursor all over the grid; what is returned ends it. */
function showCursor(root: HTMLElement, cursor: string): () => void {
  root.dataset["gesture"] = "true";
  root.style.setProperty(CURSOR, cursor);
  return () => {
    delete root.dataset["gesture"];
    root.style.removeProperty(CURSOR);
  };
}

export function useGesture(
  places: Places,
  /** What the gesture works on, as text: when it changes under the pointer, the gesture ends without a drop. */
  subject: string,
  onOvertaken: () => void,
) {
  const [held, setHeld] = useState<Held | undefined>(undefined);
  const tag = useRef<HTMLDivElement | null>(null);
  const at = useRef<At | undefined>(undefined);
  const stop = useRef<(() => boolean) | undefined>(undefined);
  const overtaken = useRef(onOvertaken);
  useEffect(() => void (overtaken.current = onOvertaken));

  // Somebody else has saved the page, or the edit is over: a drop would write the page as it was at the press.
  useEffect(
    () => () => {
      if (stop.current?.() === true) overtaken.current();
    },
    [subject],
  );
  // The sentence is new, so its size is: it is put in its place before the browser paints it.
  useLayoutEffect(() => place(tag.current, at.current), [held]);
  // The pointer has one cursor all over the grid, whatever it passes (marks.css).
  const cursor = held?.cursor;
  useLayoutEffect(() => {
    return cursor === undefined ? undefined : showCursor(places.root, cursor);
  }, [places, cursor]);

  const begin = useCallback(
    (event: ReactPointerEvent<HTMLElement>, make: MakeGesture) => {
      if (event.button !== 0 || !event.isPrimary || stop.current !== undefined) return;
      const element = event.currentTarget;
      const { pointerId } = event;
      const finger = event.pointerType === "touch";
      const pressed = { x: event.clientX, y: event.clientY };
      const gesture = make(measure(places), pressed, finger);
      if (gesture === undefined) return;
      const scroller = scrollerOf(places.root);
      at.current = { point: pressed, finger };
      let isStarted = false;
      let frame = 0;
      let last = 0;
      let inStripSince: number | undefined;

      const look = (): Outcome => {
        const outcome = gesture.aim(measure(places), at.current?.point ?? pressed);
        // As long as the same would happen, nothing is drawn anew: not for every pixel the pointer moves.
        setHeld((now) =>
          now?.outcome.key === outcome.key ? now : { cursor: gesture.cursor, cell: gesture.cell, outcome },
        );
        place(tag.current, at.current);
        return outcome;
      };
      const step = (time: number) => {
        const point = at.current?.point ?? pressed;
        const tray = trayIn(places);
        const isOverTray = tray !== null && inside(boxOf(tray), point);
        const speed = isOverTray ? 0 : scrollSpeed(shownBy(scroller, places), point.y);
        inStripSince = speed === 0 ? undefined : (inStripSince ?? time);
        if (inStripSince !== undefined && time - inStripSince >= SCROLL_AFTER) {
          scroller.scrollBy({ top: (speed * (time - last)) / 1000, behavior: "instant" });
        }
        last = time;
        look();
        frame = requestAnimationFrame(step);
      };

      const listening = new AbortController();
      const end = () => {
        cancelAnimationFrame(frame);
        listening.abort();
        if (element.hasPointerCapture(pointerId)) element.releasePointerCapture(pointerId);
        stop.current = undefined;
        at.current = undefined;
        setHeld(undefined);
        return isStarted;
      };
      const move = (e: PointerEvent) => {
        if (e.pointerId !== pointerId) return;
        // Another button beside the first one, or none any more: whatever it was, it is no longer this gesture.
        if (!finger && e.buttons !== 1) return void end();
        at.current = { point: { x: e.clientX, y: e.clientY }, finger };
        const strayed = Math.hypot(e.clientX - pressed.x, e.clientY - pressed.y);
        if (isStarted || strayed < (finger ? STARTS_AT.finger : STARTS_AT.mouse)) return;
        isStarted = true;
        last = performance.now();
        look();
        frame = requestAnimationFrame(step);
      };
      const up = (e: PointerEvent) => {
        if (e.pointerId !== pointerId) return;
        const outcome = isStarted ? gesture.aim(measure(places), { x: e.clientX, y: e.clientY }) : undefined;
        end();
        if (outcome !== undefined) gesture.drop(outcome);
        else if (!finger) gesture.press?.();
      };
      const { signal } = listening;
      element.addEventListener("pointermove", move, { signal });
      element.addEventListener("pointerup", up, { signal });
      element.addEventListener("pointercancel", end, { signal });
      element.addEventListener("lostpointercapture", end, { signal });
      window.addEventListener("blur", end, { signal });
      window.addEventListener("contextmenu", end, { signal });
      window.addEventListener("pointerdown", (e) => void (e.pointerId === pointerId || end()), {
        signal,
        capture: true,
      });
      // The keys are the gesture's as long as it lasts, and Escape is the only one that does something: it ends the gesture
      // and nothing else, and no other picks up a widget the pointer has already.
      const key = (e: KeyboardEvent) => {
        e.preventDefault();
        e.stopPropagation();
        if (e.type === "keydown" && e.key === "Escape") end();
      };
      window.addEventListener("keydown", key, { signal, capture: true });
      window.addEventListener("keyup", key, { signal, capture: true });
      stop.current = end;
      element.setPointerCapture(pointerId);
    },
    [places],
  );

  /** Where the sentence is drawn. */
  const holdTag = useCallback((element: HTMLDivElement | null) => void (tag.current = element), []);
  return { begin, held, holdTag };
}
