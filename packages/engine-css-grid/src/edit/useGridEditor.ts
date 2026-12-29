/**
 * ALL GridEditor logic, put together from its parts: the page as a board (board.ts), how it is shown (useLook), the one
 * gesture of the pointer (useGesture), a widget placed without it (usePlacing), what is open over the grid (useOpened),
 * what is done to widgets and areas (useAreas) and to rows and columns (useTracks), and what follows a change
 * (useLanding).
 */
import { useMemo, useState } from "react";
import { spanOf } from "../areas";
import { EMPTY, type CssGridPage, type Span } from "../schema";
import { boardOf, faultsOf, isEmptyArea, placedIn, type Board, type Fault } from "./board";
import type { GridEditorProps } from "./GridEditor";
import type { Places } from "./measure";
import { drawOutcome, type Grid, type Mark } from "./outcomes";
import { usePress } from "./press";
import { nextEmptyArea, redrawn, sizeOf, squared, withSlot, type Size } from "./redraw";
import { useAreas } from "./useAreas";
import { useArrival } from "./useArrival";
import { useCovered } from "./useCovered";
import { useGesture } from "./useGesture";
import { useHeadStops } from "./useHeadStops";
import { slotAt, useLanding } from "./useLanding";
import { useLook } from "./useLook";
import { useNotShown } from "./useNotShown";
import { useOpened } from "./useOpened";
import { usePlacing, type PlacingKind } from "./usePlacing";
import { useTracks } from "./useTracks";
import { useTypedFirst } from "./useTypedFirst";
import * as words from "./words";

/** How large each widget was when it last had a place in this edit: out of the tray it is so large again where there is room. */
function useSizes({ tokens, cellIds }: Board, template: CssGridPage): ReadonlyMap<string, Size> {
  const now = () =>
    cellIds.flatMap((id): [string, Size][] => {
      const span = spanOf(tokens, id);
      return span === undefined ? [] : [[id, sizeOf(span)]];
    });
  const [known, setKnown] = useState(() => ({ template, sizes: new Map(now()) }));
  // State derived from a changed prop, set during render as React has it.
  if (known.template !== template) setKnown({ template, sizes: new Map([...known.sizes, ...now()]) });
  return known.sizes;
}

/** The grid the tools are drawn into, and the reader's root around it. */
function usePlaces(over: HTMLElement, below: HTMLElement): Places {
  return useMemo(() => {
    const grid = over.parentElement;
    const root = grid?.parentElement;
    if (!grid || !root) throw new Error("The layout tools have no grid to be drawn into");
    return { root, grid, over, below };
  }, [over, below]);
}

export function useGridEditor({
  template,
  onChange,
  titleOf,
  onNewWidget,
  over,
  below,
  isShaped,
  onShape,
}: GridEditorProps) {
  const places = usePlaces(over, below);
  const board = useMemo(() => boardOf(template), [template]);
  /** The page as text: an equal one is the same page. */
  const subject = useMemo(() => JSON.stringify(template), [template]);
  useCovered(places, subject);
  useArrival(places, isShaped);
  const { tokens } = board;
  const sizes = useSizes(board, template);
  const nameOf = (id: string): string => (isEmptyArea(board, id) ? words.emptyArea(id) : (titleOf?.(id) ?? id));
  const grid: Grid = { tokens, nameOf, isEmptyArea: (id) => isEmptyArea(board, id), sizeOff: (id) => sizes.get(id) };

  // First of all: whatever a press begins, it begins with the page as it was typed.
  useTypedFirst(places);
  const look = useLook(places, board, template.gap, onShape);
  const landing = useLanding(places, template, board, onChange);
  const opening = useOpened(places, board, landing.say);
  const gesture = useGesture(places, subject, () => landing.say(words.OVERTAKEN));
  const placing = usePlacing(places, { grid, subject, land: landing.land, say: landing.say });
  const isFinger = usePress();
  const areas = useAreas(board, grid, gesture, landing, opening, placing, isFinger, over, onNewWidget);
  const tracks = useTracks(places, board, grid, onChange, gesture, landing, opening, look);
  const stopAt = useHeadStops(places);
  const notShown = useNotShown(places, look.look);

  const { opened, open, close } = opening;
  const { held } = gesture;
  /** The slots the open list is about, as long as nothing is dragged. */
  const asked = opened?.kind === "slots" && held === undefined ? opened.span : undefined;
  /** The slots themselves, and who would give way to them. */
  const askedFor = (span: Span): Mark[] => [
    { kind: "here", span },
    ...drawOutcome(grid, nextEmptyArea(tokens, board.cellIds), span).marks.filter(({ kind }) => kind !== "here"),
  ];
  const { pointed } = tracks;
  const pointedAt = (): Mark[] => {
    if (pointed === undefined) return [];
    const { axis, line } = pointed;
    const to = (axis === "row" ? board.width : board.height) - 1;
    return [{ kind: "line", axis, line, from: 0, to, text: words.ADD_HERE[axis] }];
  };
  const marks: readonly Mark[] =
    held?.outcome.marks ?? placing.outcome?.marks ?? (asked === undefined ? pointedAt() : askedFor(asked));

  const repair = (fault: Fault) => {
    const done = words.REPAIRED;
    if (fault.kind === "shape")
      return landing.land(fault.id, { next: redrawn(squared(tokens, fault.id), tokens), done });
    const { row, column } = fault;
    landing.report(redrawn(withSlot(tokens, row, column, undefined), tokens), done, slotAt(row, column));
  };

  /** The widgets a list offers: those off the grid, and those on it as one reads them. */
  const names = words.distinctNames([...board.offGrid, ...placedIn(board)], nameOf);
  return {
    board,
    nameOf,
    look,
    held,
    holdTag: gesture.holdTag,
    marks,
    asked,
    framed: landing.framed,
    said: landing.said,
    faults: faultsOf(board).map((fault) => ({ fault, ...words.faultWords(fault, nameOf) })),
    repair,
    offered: { offGrid: names.slice(0, board.offGrid.length), placed: names.slice(board.offGrid.length) },
    hasEmptySlot: tokens.some((row) => row.includes(EMPTY)),
    placing,
    isFinger,
    /** From the widget's box: the same as picking it up. */
    pickUp: (id: string, kind: PlacingKind) => {
      close();
      placing.start(id, kind);
    },
    /** The widget's box instead of the panel. */
    openBox: (id: string) => {
      placing.cancel();
      open({ kind: "box", cell: id }, false);
    },
    /** Faded while it is on its way somewhere else: dragged, or picked up. */
    isLeaving: (id: string) => held?.cell === id || (placing.placing?.cell === id && placing.placing.kind === "move"),
    opening,
    areas,
    tracks,
    stopAt,
    notShown,
  };
}

export type GridEditorView = ReturnType<typeof useGridEditor>;
