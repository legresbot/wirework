/**
 * The two LOOKS of edit mode: the whole page in its real sizes, or only the names, every row the same — and on a grid too
 * narrow for its columns every column, too. A look changes what is shown, never what is saved. It is reported to the
 * reader's part, which has the grid (`onShape`).
 */
import { useEffect, useLayoutEffect, useMemo, useState, type CSSProperties } from "react";
import type { Look, Shape } from "../useCssGridView";
import type { Board } from "./board";
import { HEADS, sizesOnPage, type Places } from "./measure";
import { kindOf } from "./tracks";

/** Narrower than this a grid shows only the names to begin with, and its columns alike. */
const NARROW = 600;
const NAME_ROW = "var(--ww-css-grid-name-row, 2.75rem)";
const NAME_COLUMN = "minmax(4.5rem, 1fr)";

/** A size nobody knows without the content: `auto`, `minmax(…)`. */
const isByContent = (size: string): boolean => !["flexible", "fixed"].includes(kindOf(size));

/** The grid's style in a look; `real` are the pixels of the columns whose content says how wide they are. */
export function styleIn(
  { columns, rows }: Pick<Board, "columns" | "rows">,
  { look, narrow }: { look: Look; narrow: boolean },
  real: readonly number[],
  gap: string | undefined,
): CSSProperties {
  const names = look === "names";
  const width = (size: string, index: number) => {
    if (!names) return size;
    const pixels = real[index];
    return narrow ? NAME_COLUMN : isByContent(size) && pixels !== undefined ? `${pixels}px` : size;
  };
  return {
    gridTemplateColumns: [HEADS, ...columns.map(width)].join(" "),
    gridTemplateRows: [HEADS, ...rows.map((size) => (names ? NAME_ROW : size))].join(" "),
    // The stylesheet puts lines, edges and grips into the gap by this name; React's style type knows no custom property.
    ...(gap === undefined ? {} : ({ gap, "--ww-css-grid-gap": gap } as CSSProperties)),
  };
}

export function useLook(
  places: Places,
  board: Board,
  gap: string | undefined,
  onShape: (shape: Shape | undefined) => void,
) {
  /** The choice holds until this edit ends. */
  const [chosen, setLook] = useState<Look | undefined>(undefined);
  // Read at once: the grid gets the right shape in one step.
  const [narrow, setNarrow] = useState(() => places.root.clientWidth < NARROW);
  const [real, setReal] = useState<readonly number[]>([]);
  const look: Look = chosen ?? (narrow ? "names" : "page");

  useLayoutEffect(() => {
    const asksContent = look === "names" && board.columns.some(isByContent);
    const read = () => {
      setNarrow(places.root.clientWidth < NARROW);
      const now = asksContent ? sizesOnPage(places, board).columns.map(Math.round) : [];
      setReal((before) => (before.join(" ") === now.join(" ") ? before : now));
    };
    read();
    const watched = new ResizeObserver(read);
    watched.observe(places.root);
    return () => watched.disconnect();
  }, [places, board, look]);

  const style = useMemo(() => styleIn(board, { look, narrow }, real, gap), [board, look, narrow, real, gap]);
  useLayoutEffect(() => onShape({ look, narrow, style }), [onShape, look, narrow, style]);
  // When the edit ends the grid is the reader's again.
  useEffect(() => () => onShape(undefined), [onShape]);

  /** Whether the page shows the rows or the columns in their real sizes now, or all of them the same. */
  const isReal = { row: look === "page", column: look === "page" || !narrow };
  return { look, setLook, narrow, isReal };
}
