/** How long an element is right now along one side, in whole pixels: 0 until it is measured. */
import { useLayoutEffect, useState, type RefObject } from "react";

export function useLength(element: RefObject<HTMLElement | null>, side: "width" | "height"): number {
  const [length, setLength] = useState(0);
  useLayoutEffect(() => {
    const { current } = element;
    if (current === null) return;
    const measured = new ResizeObserver(() => setLength(Math.round(current.getBoundingClientRect()[side])));
    measured.observe(current);
    return () => measured.disconnect();
  }, [element, side]);
  return length;
}
