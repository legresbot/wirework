/**
 * The tools come over a page somebody is reading: heads and bars make room for themselves, and what stands at the top of
 * the window stays where it is all the same.
 */
import { useLayoutEffect, useRef } from "react";
import { boxOf, scrollerOf, shownBy, type Places } from "./measure";

/** A widget's content; where a look shows only its name, the place it has. */
const topOf = (content: Element): number => {
  const { top, bottom } = boxOf(content);
  return bottom > top ? top : boxOf(content.parentElement ?? content).top;
};

export function useArrival(places: Places, /** Whether the grid has made room for them. */ isShaped: boolean): void {
  const seen = useRef<{ content: Element; top: number } | undefined>(undefined);
  useLayoutEffect(() => {
    const { root, grid } = places;
    const scroller = scrollerOf(root);
    if (isShaped) {
      const { current } = seen;
      seen.current = undefined;
      if (current !== undefined) scroller.scrollBy({ top: topOf(current.content) - current.top, behavior: "instant" });
      return;
    }
    const { start } = shownBy(scroller, places);
    // The page's top is in sight: one sees the tools come, and there is nothing to keep.
    if (boxOf(grid).top >= start) return;
    const content = [...grid.querySelectorAll(":scope > .ww-css-grid-item > *")].find(
      (one) => boxOf(one).bottom > start,
    );
    seen.current = content === undefined ? undefined : { content, top: topOf(content) };
  }, [places, isShaped]);
}
