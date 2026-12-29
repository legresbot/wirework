/**
 * What the POINTER means, pure: the grid as it is on the screen right now, and a point on it read as a slot, the line
 * between two rows, the tray, or nothing. The rule is the same for every gesture: the target is what lies under the
 * pointer, so whoever measures does it anew for every move and every scroll.
 */
import type { Tokens } from "../areas";
import { isRowLine, type Extent } from "./redraw";

export interface Point {
  x: number;
  y: number;
}

export interface Box {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

/** The grid on the screen: every row's and column's extent, the tray, and the window that shows them. */
export interface Measured {
  columns: readonly Extent[];
  rows: readonly Extent[];
  /** The grid itself: heads, slots and gaps. */
  grid: Box;
  tray: Box | undefined;
  window: Box;
}

/** A line counts from 0, above the first row, to the number of rows. */
export type Target =
  | { kind: "slot"; row: number; column: number }
  | { kind: "row-line"; line: number; column: number }
  | { kind: "tray" }
  | { kind: "nowhere" };

/** How far outside the grid a pointer still means its nearest slot. */
const OUTSIDE = 24;

/**
 * How much of the row above a line and of the one below it belongs to the line, and how much more once it is aimed at.
 * Below it stands the next widget's bar, where one lets go to swap: a mouse leaves that to the widget.
 */
const LINE = {
  mouse: { above: 8, below: 3, held: { above: 4, below: 2 } },
  finger: { above: 12, below: 12, held: { above: 4, below: 4 } },
} as const;

const within = ({ start, end }: Extent, at: number, reach = 0): boolean => at >= start - reach && at < end + reach;

export const inside = (box: Box, { x, y }: Point): boolean =>
  within({ start: box.left, end: box.right }, x) && within({ start: box.top, end: box.bottom }, y);

/** The track a coordinate is in, or the nearest one: a pointer in a gap or past the edge still means a slot. */
export function nearest(tracks: readonly Extent[], at: number): number {
  let best = 0;
  let distance = Infinity;
  tracks.forEach(({ start, end }, index) => {
    const away = at < start ? start - at : at >= end ? at - end : 0;
    if (away < distance) {
      best = index;
      distance = away;
    }
  });
  return best;
}

export const slotAt = ({ rows, columns }: Measured, { x, y }: Point): { row: number; column: number } => ({
  row: nearest(rows, y),
  column: nearest(columns, x),
});

/** From the first track's start to the last one's end. */
const extentOf = (tracks: readonly Extent[]): Extent => ({
  start: tracks[0]?.start ?? 0,
  end: tracks.at(-1)?.end ?? 0,
});

/** Whether the point is on the grid, or so close that it still means it. */
const onGrid = ({ rows, columns }: Measured, { x, y }: Point): boolean =>
  within(extentOf(columns), x, OUTSIDE) && within(extentOf(rows), y, OUTSIDE);

/** The line between two rows the coordinate is on; undefined where it means a row itself. */
function rowLineAt(
  rows: readonly Extent[],
  at: number,
  { above, below, held }: (typeof LINE)[keyof typeof LINE],
  aimedAt: number | undefined,
): number | undefined {
  // Outside the grid the line has the whole border to itself; inside never more than a quarter of the neighbour.
  const reach = (row: Extent | undefined, own: number, more: number) =>
    row === undefined ? OUTSIDE : Math.min(own, (row.end - row.start) / 4) + more;
  for (let line = 0; line <= rows.length; line += 1) {
    const before = rows[line - 1];
    const after = rows[line];
    const from = before?.end ?? after?.start ?? 0;
    const to = after?.start ?? before?.end ?? 0;
    const isHeld = line === aimedAt;
    const start = from - reach(before, above, isHeld ? held.above : 0);
    const end = to + reach(after, below, isHeld ? held.below : 0);
    if (at >= start && at < end) return line;
  }
  return undefined;
}

/**
 * What a widget moved to this point is aimed at. `aimed` is what it was aimed at just before: a line holds for a little
 * longer than it catches, so that nothing flickers at its border. The line between two COLUMNS is no target: it lies right
 * beside every widget's grip and was hit by accident, and "+" makes a column on purpose.
 */
export function targetAt(
  measured: Measured,
  point: Point,
  { tokens, finger, aimed }: { tokens: Tokens; finger: boolean; aimed: Target | undefined },
): Target {
  if (!inside(measured.window, point)) return { kind: "nowhere" };
  if (measured.tray !== undefined && inside(measured.tray, point)) return { kind: "tray" };
  if (!onGrid(measured, point)) return { kind: "nowhere" };
  const { row, column } = slotAt(measured, point);
  const aimedAt = aimed?.kind === "row-line" ? aimed.line : undefined;
  const line = rowLineAt(measured.rows, point.y, finger ? LINE.finger : LINE.mouse, aimedAt);
  return line !== undefined && isRowLine(tokens, line, column)
    ? { kind: "row-line", line, column }
    : { kind: "slot", row, column };
}

/** How fast the page scrolls by itself, in pixels per second: 0 but in a strip at the top and the bottom of what shows it. */
const STRIP = 48;
const SLOWEST = 240;
const FASTEST = 1400;

export function scrollSpeed(shown: Extent, at: number): number {
  const deep = (into: number) => SLOWEST + (FASTEST - SLOWEST) * Math.min(1, into / STRIP);
  if (at < shown.start + STRIP) return -deep(shown.start + STRIP - at);
  if (at >= shown.end - STRIP) return deep(at - (shown.end - STRIP));
  return 0;
}
