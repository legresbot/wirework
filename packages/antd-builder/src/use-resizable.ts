/**
 * ALL logic of a dialog that is resized by its edges lives here (guidelines: render-only components): the edge or
 * corner that is pulled follows the pointer, the opposite one stays, and the dialog never leaves the window nor gets
 * smaller than is of use. Until somebody pulls, its size is its own.
 *
 * What a pointer does a keyboard does too: the corner is a button, and the arrow keys pull it.
 */
import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";

/** The edges, by where they are on a map; a corner is two of them. */
export const EDGES = ["n", "e", "s", "w", "ne", "nw", "se", "sw"] as const;
export type Edge = (typeof EDGES)[number];

export interface Box {
  left: number;
  top: number;
  width: number;
  height: number;
}

/** The smallest the dialog gets — less only in a window that has not the room. */
const LEAST: Pick<Box, "width" | "height"> = { width: 480, height: 320 };
/** What stays free between the dialog and the window's edge. */
const MARGIN = 8;
/** How far one press of an arrow key pulls. */
const STEP = 32;

const between = (low: number, value: number, high: number): number => Math.max(low, Math.min(value, high));

/** One direction of the room: from where to where a dialog can be. */
const across = ({ left, width }: Box) => [left + MARGIN, left + width - MARGIN] as const;
const down = ({ top, height }: Box) => [top + MARGIN, top + height - MARGIN] as const;

/** One direction of it: where the dialog begins and how long it is, its low or its high end pulled by `by`. */
function pulledEnd(
  end: "low" | "high" | undefined,
  start: number,
  size: number,
  by: number,
  least: number,
  [from, to]: readonly [number, number],
) {
  const smallest = Math.min(least, to - from);
  if (end === "low") {
    const next = between(from, start + by, start + size - smallest);
    return [next, start + size - next] as const;
  }
  return [start, end === "high" ? between(smallest, size + by, to - start) : size] as const;
}

/** The dialog with one edge or corner pulled by so much, in a window of that size. */
export function pulled({ left, top, width, height }: Box, edge: Edge, by: { x: number; y: number }, room: Box): Box {
  const side = edge.includes("w") ? "low" : edge.includes("e") ? "high" : undefined;
  const end = edge.includes("n") ? "low" : edge.includes("s") ? "high" : undefined;
  const [nextLeft, nextWidth] = pulledEnd(side, left, width, by.x, LEAST.width, across(room));
  const [nextTop, nextHeight] = pulledEnd(end, top, height, by.y, LEAST.height, down(room));
  return { left: nextLeft, top: nextTop, width: nextWidth, height: nextHeight };
}

/** The dialog inside a window that has become smaller: moved first, and shorter only when that is not enough. */
export function within({ left, top, width, height }: Box, room: Box): Box {
  const [[west, east], [north, south]] = [across(room), down(room)];
  const fitting = { width: Math.min(width, east - west), height: Math.min(height, south - north) };
  return {
    left: between(west, left, east - fitting.width),
    top: between(north, top, south - fitting.height),
    ...fitting,
  };
}

/** What is seen of the window: a phone shows a part of a page that is wider than it. */
function windowRoom(): Box {
  const seen = window.visualViewport;
  return seen
    ? { left: seen.offsetLeft, top: seen.offsetTop, width: seen.width, height: seen.height }
    : { left: 0, top: 0, width: window.innerWidth, height: window.innerHeight };
}

const PULLS: Readonly<Record<string, { x: number; y: number }>> = {
  ArrowLeft: { x: -STEP, y: 0 },
  ArrowRight: { x: STEP, y: 0 },
  ArrowUp: { x: 0, y: -STEP },
  ArrowDown: { x: 0, y: STEP },
};

/** The dialog an edge belongs to: where it is now, whatever put it there. */
function boxAround(grip: HTMLElement): Box | undefined {
  const rect = grip.closest("[data-resizable]")?.getBoundingClientRect();
  return rect === undefined ? undefined : { left: rect.left, top: rect.top, width: rect.width, height: rect.height };
}

export function useResizable() {
  /** Where somebody pulled the dialog to, and how large. */
  const [wanted, setWanted] = useState<Box | undefined>(undefined);
  /** The window it has to be in: a smaller one takes it along, and once there is room again it is as it was pulled. */
  const [room, setRoom] = useState(windowRoom);
  const box = useMemo(() => (wanted === undefined ? undefined : within(wanted, room)), [wanted, room]);
  /** The pull that is going on: from where, and what the dialog was then. */
  const pull = useRef<{ edge: Edge; x: number; y: number; from: Box } | undefined>(undefined);

  useEffect(() => {
    const measured = () => setRoom(windowRoom());
    window.addEventListener("resize", measured);
    return () => window.removeEventListener("resize", measured);
  }, []);

  const pullBy = useCallback((from: Box, edge: Edge, by: { x: number; y: number }) => {
    const seen = windowRoom();
    setRoom(seen);
    setWanted(pulled(from, edge, by, seen));
  }, []);
  const grip = useCallback(
    (edge: Edge) => ({
      onPointerDown: (event: PointerEvent<HTMLElement>) => {
        const from = boxAround(event.currentTarget);
        if (event.button !== 0 || from === undefined) return;
        // The edge hears of the pointer wherever it goes, and nothing under it is selected.
        event.preventDefault();
        event.currentTarget.setPointerCapture(event.pointerId);
        pull.current = { edge, x: event.clientX, y: event.clientY, from };
      },
      onPointerMove: ({ clientX, clientY }: PointerEvent<HTMLElement>) => {
        const current = pull.current;
        if (current === undefined) return;
        const by = { x: clientX - current.x, y: clientY - current.y };
        pullBy(current.from, current.edge, by);
      },
      onLostPointerCapture: () => {
        pull.current = undefined;
      },
      onKeyDown: (event: KeyboardEvent<HTMLElement>) => {
        const by = PULLS[event.key];
        const from = boxAround(event.currentTarget);
        if (by === undefined || from === undefined) return;
        event.preventDefault();
        pullBy(from, edge, by);
      },
    }),
    [pullBy],
  );

  /**
   * A window can show a part of its page only — a phone, of a page wider than it — and what stands in the middle of the
   * page is then cut off. The part that is shown is moved to it.
   */
  const element = useRef<HTMLDivElement>(null);
  const bringIntoSight = useCallback(() => element.current?.scrollIntoView({ block: "nearest", inline: "center" }), []);
  return { box, grip, element, bringIntoSight };
}
