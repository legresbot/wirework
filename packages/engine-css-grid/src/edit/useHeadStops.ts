/**
 * The heads of one axis are ONE stop of the Tab key: inside it the arrow keys go from "+" to head to "+". A head counts
 * as an odd stop, the "+" at a line as an even one, so they stand in the order one sees them in.
 */
import { useState, type FocusEvent, type KeyboardEvent } from "react";
import type { Places } from "./measure";
import type { Axis } from "./redraw";

const FIRST_HEAD = 1;

export const headStop = (index: number): number => 2 * index + 1;
export const lineStop = (line: number): number => 2 * line;

const BACK = { column: "ArrowLeft", row: "ArrowUp" } as const;
const ON = { column: "ArrowRight", row: "ArrowDown" } as const;

export function useHeadStops({ over }: Places) {
  const [stops, setStops] = useState<Record<Axis, number>>({ column: FIRST_HEAD, row: FIRST_HEAD });
  /** The attributes and handlers of one stop among `tracks` columns or rows. */
  return (axis: Axis, stop: number, tracks: number) => ({
    "data-stop": stop,
    tabIndex: stop === Math.min(stops[axis], lineStop(tracks)) ? 0 : -1,
    onFocus: (_: FocusEvent<HTMLElement>) => setStops((now) => ({ ...now, [axis]: stop })),
    onKeyDown: (event: KeyboardEvent<HTMLElement>) => {
      const last = lineStop(tracks);
      const next =
        event.key === BACK[axis]
          ? stop - 1
          : event.key === ON[axis]
            ? stop + 1
            : event.key === "Home"
              ? 0
              : event.key === "End"
                ? last
                : undefined;
      if (next === undefined) return;
      event.preventDefault();
      over.querySelector<HTMLElement>(`:scope > [data-head="${axis}"] > [data-stop="${next}"]`)?.focus();
    },
  });
}

export type HeadStop = ReturnType<ReturnType<typeof useHeadStops>>;
