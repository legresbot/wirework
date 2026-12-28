/**
 * Everything one does to rows and columns: one more at any line, one gone, a size from a head's menu, by pulling its line
 * or, both in one, a widget's corner.
 */
import { useState, type PointerEvent } from "react";
import type { CssGridChange } from "../schema";
import { sizesChange, type Board } from "./board";
import { pullingCorner, pullingLine } from "./gestures";
import { gapOf, remPixels, sizesOnPage, type Places } from "./measure";
import type { Grid, Outcome } from "./outcomes";
import { onlyIn, withColumnAt, withRowAt, withoutTrack, type Axis } from "./redraw";
import { canPullColumns, inUnit, kindOf, short } from "./tracks";
import type { useGesture } from "./useGesture";
import type { useLanding } from "./useLanding";
import type { useLook } from "./useLook";
import type { useOpened } from "./useOpened";
import * as words from "./words";

const headAt = (axis: Axis, index: number) => `[data-testid="css-grid-head-${axis}"][data-index="${index}"]`;

export function useTracks(
  places: Places,
  board: Board,
  grid: Grid,
  onChange: ((change: CssGridChange) => void) | undefined,
  { begin }: Pick<ReturnType<typeof useGesture>, "begin">,
  { say, report }: ReturnType<typeof useLanding>,
  { opened, close }: ReturnType<typeof useOpened>,
  { isReal }: ReturnType<typeof useLook>,
) {
  const { tokens, emptyAreas } = board;
  /** The "+" under the pointer or the focus: its line is shown before the press. */
  const [pointed, setPointed] = useState<{ axis: Axis; line: number } | undefined>(undefined);
  const sizesOf = (axis: Axis) => (axis === "row" ? board.rows : board.columns);

  const add = (axis: Axis, line: number) => {
    // From a head's menu the focus goes on to the new head; a "+" keeps it, and the last one is the last one still.
    const isEnd = line === sizesOf(axis).length;
    const plus = `[data-testid="css-grid-add-${axis}"][data-line="${isEnd ? line + 1 : line}"]`;
    const focus = opened?.kind === "head" ? headAt(axis, line) : plus;
    setPointed(undefined);
    close();
    report(axis === "row" ? withRowAt(tokens, line) : withColumnAt(tokens, line), words.trackAdded(axis, line), focus);
  };
  const without = (axis: Axis, index: number) => withoutTrack(tokens, axis, index, emptyAreas);
  const remove = (axis: Axis, index: number) => {
    const next = without(axis, index);
    if (next === undefined) return;
    close();
    report(next, words.trackRemoved(axis, index), headAt(axis, Math.max(0, index - 1)));
  };
  /** Who keeps a row or a column on the page; undefined where it can go. */
  const onlyHere = (axis: Axis, index: number) =>
    without(axis, index) !== undefined
      ? undefined
      : onlyIn(tokens, axis, index)
          .filter((id) => !grid.isEmptyArea(id))
          .map(grid.nameOf);

  const setSize = (axis: Axis, index: number, size: string) => {
    say(words.trackSized(axis, index, size));
    const sizes = sizesOf(axis).map((was, at) => (at === index ? size : was));
    onChange?.(sizesChange({ [axis]: { sizes } }));
  };
  const canPull = (axis: Axis, index: number) =>
    isReal[axis] &&
    (axis === "row"
      ? kindOf(board.rows[index] ?? "") !== "written"
      : index < board.width - 1 && canPullColumns(board.columns, index + 1));
  const drop = ({ sized, done }: Outcome) => {
    if (sized === undefined) return;
    say(done);
    onChange?.(sizesChange(sized));
  };
  const startLine = (axis: Axis, index: number, event: PointerEvent<HTMLElement>) =>
    begin(event, pullingLine(places, board, axis, index, drop));
  /** A widget's corner sets sizes, so it is there only where the page shows the real ones. */
  const canPullCorner = isReal.row && isReal.column;
  const startCorner = (id: string, event: PointerEvent<HTMLElement>) =>
    begin(event, pullingCorner(places, board, grid, id, drop));
  /** All columns or rows as large as a reader has them, whatever is shown; asked in an event, not while drawing. */
  const measured = (axis: Axis) => {
    const onPage = sizesOnPage(places, board, "read");
    const { width } = places.grid.getBoundingClientRect();
    return { pixels: axis === "row" ? onPage.rows : onPage.columns, whole: width };
  };

  return {
    pointed,
    setPointed,
    sizesOf,
    add,
    remove,
    onlyHere,
    setSize,
    canPull,
    startLine,
    canPullCorner,
    startCorner,
    measured,
    setGap: (value: number, unit: string) => onChange?.({ kind: "tracks", gap: `${short(value)}${unit}` }),
    /** The same gap in another unit. */
    setGapUnit: (unit: string) =>
      onChange?.({
        kind: "tracks",
        gap: inUnit(gapOf(places), unit, { rem: remPixels(), whole: places.grid.getBoundingClientRect().width }),
      }),
  };
}
