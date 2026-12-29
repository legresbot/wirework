/**
 * What each GESTURE means: a widget moved, an edge pulled, an area drawn over empty slots, a line between two columns or
 * below a row pulled, or a widget's corner, which is both of these lines. Each is made at the press, from the grid as it
 * is then, and asks outcomes.ts for every point after it; the pointer itself is useGesture's.
 */
import { inside, slotAt, targetAt, type Measured, type Target } from "./aim";
import type { Board } from "./board";
import { gapOf, remPixels, sizesOnPage, type Places } from "./measure";
import {
  columnLineOutcome,
  cornerOutcome,
  drawOutcome,
  moveOutcome,
  outcome,
  resizeOutcome,
  rowLineOutcome,
  type Grid,
  type HeldSizes,
  type Laid,
  type Outcome,
} from "./outcomes";
import {
  NO_GRAB,
  nextEmptyArea,
  pulledSlot,
  resizedSpan,
  spanBetween,
  type Axis,
  type ResizeEdge,
  type Slot,
} from "./redraw";
import { spanOf } from "../areas";
import type { MakeGesture } from "./useGesture";
import * as words from "./words";

type Drop = (result: Outcome) => void;

/** Between 0 and `most`. */
const within = (value: number, most: number): number => Math.max(0, Math.min(value, most));

/** The widget itself: to a slot, a line, an empty area, the tray. */
export const moving =
  (grid: Grid, id: string, drop: Drop, press: (() => void) | undefined): MakeGesture =>
  (measured, point, finger) => {
    const span = spanOf(grid.tokens, id);
    const { row, column } = slotAt(measured, point);
    // The slot it is held by stays under the pointer.
    const grab =
      span === undefined
        ? NO_GRAB
        : { dr: within(row - span.r1, span.r2 - span.r1), dc: within(column - span.c1, span.c2 - span.c1) };
    let aimed: Target | undefined;
    return {
      cursor: "grabbing",
      cell: id,
      aim: (now, at) => {
        aimed = targetAt(now, at, { tokens: grid.tokens, finger, aimed });
        return moveOutcome(grid, id, aimed, grab);
      },
      drop,
      press,
    };
  };

const EDGE_CURSOR: Readonly<Record<ResizeEdge, string>> = {
  n: "ns-resize",
  s: "ns-resize",
  e: "ew-resize",
  w: "ew-resize",
};

/** One of its edges: the slots it has. */
export const pulling =
  (grid: Grid, id: string, edge: ResizeEdge, drop: Drop): MakeGesture =>
  (measured, point) => {
    const span = spanOf(grid.tokens, id);
    if (span === undefined) return undefined;
    const { rows, columns } = measured;
    const x = edge === "w" ? columns[span.c1]?.start : columns[span.c2]?.end;
    const y = edge === "n" ? rows[span.r1]?.start : rows[span.r2]?.end;
    // Taken hold of beside the edge, it stays that far from the pointer.
    const off = { x: (x ?? point.x) - point.x, y: (y ?? point.y) - point.y };
    return {
      cursor: EDGE_CURSOR[edge],
      cell: id,
      aim: (now, at) => {
        if (!inside(now.window, at)) return outcome(grid.nameOf(id), words.NOTHING);
        const to = pulledSlot(now, span, edge, { x: at.x + off.x, y: at.y + off.y });
        return resizeOutcome(grid, id, resizedSpan(span, edge, to));
      },
      drop,
    };
  };

/** This far on the spot is a pull all the same: one slot, on purpose. */
const PULLED = 12;

/** From an empty slot on: an area over every slot up to the pointer. A press alone is a question, `onAsk`. */
export const drawing =
  (
    grid: Grid,
    cellIds: readonly string[],
    from: Slot,
    onDraw: (id: string, result: Outcome) => void,
    onAsk: () => void,
  ): MakeGesture =>
  (_, pressed) => {
    const id = nextEmptyArea(grid.tokens, cellIds);
    let isPull = false;
    return {
      cursor: "crosshair",
      aim: (now, at) => {
        if (!inside(now.window, at)) return outcome(words.NEW_AREA, words.NOTHING);
        const to = slotAt(now, at);
        isPull ||=
          to.row !== from.row || to.column !== from.column || Math.hypot(at.x - pressed.x, at.y - pressed.y) > PULLED;
        return drawOutcome(grid, id, spanBetween(from, to));
      },
      drop: (result) => {
        if (result.next === undefined) return;
        if (isPull) onDraw(id, result);
        else onAsk();
      },
      press: onAsk,
    };
  };

/** The sizes as they are at the press. Others are laid out once each: a pull asks anew for every frame. */
function holdSizes(places: Places, { columns, rows }: Board, { grid }: Measured): HeldSizes {
  const known = new Map<string, Laid>();
  const lay: HeldSizes["lay"] = (sizes, as = "page") => {
    const key = [as, ...sizes.columns, "/", ...sizes.rows].join(" ");
    const laid = known.get(key) ?? sizesOnPage(places, sizes, as);
    known.set(key, laid);
    return laid;
  };
  return {
    columns,
    rows,
    pixels: lay({ columns, rows }),
    lay,
    units: { rem: remPixels(), whole: grid.right - grid.left },
    gap: gapOf(places),
  };
}

/** The line at the end of a column or a row: their sizes. */
export const pullingLine =
  (places: Places, board: Board, axis: Axis, index: number, drop: Drop): MakeGesture =>
  (measured, point) => {
    const held = holdSizes(places, board, measured);
    if (axis === "column") {
      // Seen from the line itself, however the page scrolls.
      const aside = (measured.columns[index]?.end ?? point.x) - point.x;
      return {
        cursor: "col-resize",
        aim: (now, { x }) => {
          const { start, end } = now.columns[index] ?? { start: 0, end: x + aside };
          return columnLineOutcome(held, index + 1, x + aside - end, start - now.grid.left);
        },
        drop,
      };
    }
    const off = (measured.rows[index]?.end ?? point.y) - point.y;
    return {
      cursor: "row-resize",
      aim: (now, { y }) => {
        const start = now.rows[index]?.start ?? 0;
        return rowLineOutcome(held, index, y + off - start, start - now.grid.top);
      },
      drop,
    };
  };

/** A widget's corner: how wide its last column is and how tall its last row. */
export const pullingCorner =
  (places: Places, board: Board, grid: Grid, id: string, drop: Drop): MakeGesture =>
  (measured, point) => {
    const span = spanOf(grid.tokens, id);
    if (span === undefined) return undefined;
    const held = holdSizes(places, board, measured);
    const cornerIn = ({ columns, rows }: Measured) => ({
      x: columns[span.c2]?.end ?? point.x,
      y: rows[span.r2]?.end ?? point.y,
    });
    const was = cornerIn(measured);
    // Taken hold of beside the corner, it stays that far from the pointer, however the page scrolls.
    const off = { x: was.x - point.x, y: was.y - point.y };
    const origin = {
      x: (measured.columns[0]?.start ?? 0) - measured.grid.left,
      y: (measured.rows[0]?.start ?? 0) - measured.grid.top,
    };
    return {
      cursor: "nwse-resize",
      cell: id,
      aim: (now, at) => {
        if (!inside(now.window, at)) return outcome(grid.nameOf(id), words.NOTHING);
        const { x, y } = cornerIn(now);
        return cornerOutcome(grid, id, held, { x: at.x + off.x - x, y: at.y + off.y - y }, origin);
      },
      drop,
    };
  };
