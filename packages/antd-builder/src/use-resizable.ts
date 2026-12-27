/**
 * ALL logic of a dialog that is resized by its edges lives here (guidelines: render-only components): the edge or
 * corner that is pulled follows the pointer, the opposite one stays, and the dialog never leaves the window nor gets
 * smaller than is of use. Until somebody pulls, its size is its own.
 *
 * What a pointer does a keyboard does too: the corner is a button, and the arrow keys pull it.
 */
import { useCallback, useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";

/** The edges, by where they are on a map; a corner is two of them. */
export const EDGES = ["n", "e", "s", "w", "ne", "nw", "se", "sw"] as const;
export type Edge = (typeof EDGES)[number];

export interface Box {
  left: number;
  top: number;
  width: number;
  height: number;
}
export type Room = Pick<Box, "width" | "height">;

/** The smallest the dialog gets — less only in a window that has not the room. */
const LEAST: Room = { width: 480, height: 320 };
/** What stays free between the dialog and the window's edge. */
const MARGIN = 8;
/** How far one press of an arrow key pulls. */
const STEP = 32;

const between = (low: number, value: number, high: number): number => Math.max(low, Math.min(value, high));

/** One direction of it: where the dialog begins and how long it is, its low or its high end pulled by `by`. */
function pulledEnd(
  end: "low" | "high" | undefined,
  start: number,
  size: number,
  by: number,
  least: number,
  room: number,
) {
  const smallest = Math.min(least, room - 2 * MARGIN);
  if (end === "low") {
    const next = between(MARGIN, start + by, start + size - smallest);
    return [next, start + size - next] as const;
  }
  return [start, end === "high" ? between(smallest, size + by, room - MARGIN - start) : size] as const;
}

/** The dialog with one edge or corner pulled by so much, in a window of that size. */
export function pulled({ left, top, width, height }: Box, edge: Edge, by: { x: number; y: number }, room: Room): Box {
  const across = edge.includes("w") ? "low" : edge.includes("e") ? "high" : undefined;
  const down = edge.includes("n") ? "low" : edge.includes("s") ? "high" : undefined;
  const [nextLeft, nextWidth] = pulledEnd(across, left, width, by.x, LEAST.width, room.width);
  const [nextTop, nextHeight] = pulledEnd(down, top, height, by.y, LEAST.height, room.height);
  return { left: nextLeft, top: nextTop, width: nextWidth, height: nextHeight };
}

/** The dialog inside a window that has become smaller: moved first, and shorter only when that is not enough. */
export function within({ left, top, width, height }: Box, room: Room): Box {
  const fitting = {
    width: Math.min(width, room.width - 2 * MARGIN),
    height: Math.min(height, room.height - 2 * MARGIN),
  };
  return {
    left: between(MARGIN, left, room.width - MARGIN - fitting.width),
    top: between(MARGIN, top, room.height - MARGIN - fitting.height),
    ...fitting,
  };
}

const windowRoom = (): Room => ({ width: window.innerWidth, height: window.innerHeight });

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
  /** Where the dialog is and how large, since somebody pulled it. */
  const [box, setBox] = useState<Box | undefined>(undefined);
  /** The pull that is going on: from where, and what the dialog was then. */
  const pull = useRef<{ edge: Edge; x: number; y: number; from: Box } | undefined>(undefined);

  const moved = box !== undefined;
  useEffect(() => {
    if (!moved) return undefined;
    const fit = () => setBox((current) => (current === undefined ? undefined : within(current, windowRoom())));
    window.addEventListener("resize", fit);
    return () => window.removeEventListener("resize", fit);
  }, [moved]);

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
        setBox(pulled(current.from, current.edge, by, windowRoom()));
      },
      onLostPointerCapture: () => {
        pull.current = undefined;
      },
      onKeyDown: (event: KeyboardEvent<HTMLElement>) => {
        const by = PULLS[event.key];
        const from = boxAround(event.currentTarget);
        if (by === undefined || from === undefined) return;
        event.preventDefault();
        setBox(pulled(from, edge, by, windowRoom()));
      },
    }),
    [],
  );

  /**
   * A window can show a part of its page only — a phone, of a page wider than it — and what stands in the middle of the
   * page is then cut off. The part that is shown is moved to it.
   */
  const element = useRef<HTMLDivElement>(null);
  const bringIntoSight = useCallback(() => element.current?.scrollIntoView({ block: "nearest", inline: "center" }), []);
  return { box, grip, element, bringIntoSight };
}
