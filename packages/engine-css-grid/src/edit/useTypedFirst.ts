/**
 * What is TYPED counts before the next press does: the field gives up the focus the moment something else is pressed, so
 * its number is a change of its own, already made when a drag begins or a menu closes over it.
 */
import { useEffect } from "react";
import { flushSync } from "react-dom";
import type { Places } from "./measure";

export function useTypedFirst({ root }: Places): void {
  useEffect(() => {
    const listening = new AbortController();
    const commit = ({ target }: PointerEvent) => {
      const { activeElement } = document;
      if (!(activeElement instanceof HTMLElement) || activeElement === target) return;
      if (!activeElement.matches(".ww-css-grid-number") || !root.contains(activeElement)) return;
      // At once: what hears of the same press next already works on the page with the new number.
      flushSync(() => activeElement.blur());
    };
    window.addEventListener("pointerdown", commit, { signal: listening.signal, capture: true });
    return () => listening.abort();
  }, [root]);
}
