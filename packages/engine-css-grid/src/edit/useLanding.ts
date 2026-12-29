/**
 * What happens AFTER a gesture: the change is reported, and once the page has it the widget keeps the keyboard's focus, is
 * framed for a moment and stays in sight, the grid stays where it was on the screen, and what was done is read out.
 */
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import type { CssGridChange, CssGridPage } from "../schema";
import { pictureChange, type Board } from "./board";
import { scrollerOf, type Places } from "./measure";
import type { Outcome } from "./outcomes";
import type { Redrawn } from "./redraw";

const FRAMED_FOR = 1000;

/** The bar of a widget or an empty area, or the widget's name in the tray. */
export const barOf = ({ over, below }: Places, cell: string): HTMLElement | undefined =>
  [over, below]
    .flatMap((place) => [...place.querySelectorAll<HTMLElement>(".ww-css-grid-handle")])
    .find((bar) => bar.dataset["cell"] === cell);

/** What of it takes the focus. */
export const nameIn = (places: Places, cell: string): HTMLElement | null =>
  barOf(places, cell)?.querySelector<HTMLElement>(".ww-css-grid-name") ?? null;

/** An empty slot, for the focus after a change. */
export const slotAt = (row: number, column: number): string =>
  `.ww-css-grid-slot[data-row="${row}"][data-column="${column}"]`;

export function useLanding(
  places: Places,
  template: CssGridPage,
  board: Board,
  onChange: ((change: CssGridChange) => void) | undefined,
) {
  const [framed, setFramed] = useState<string | undefined>(undefined);
  /** The same words twice are said twice: `nth` makes them new. */
  const [said, setSaid] = useState({ text: "", nth: 0 });
  const landed = useRef<{ cell: string; top: number } | undefined>(undefined);
  /** What takes the focus where the change takes away what had it: a menu, an empty area. */
  const nextFocus = useRef<string | undefined>(undefined);

  const say = useCallback((text: string) => setSaid(({ nth }) => ({ text, nth: nth + 1 })), []);
  const report = (next: Redrawn, done: string, focus?: string) => {
    nextFocus.current = focus;
    say(done);
    onChange?.(pictureChange(template, board, next));
  };
  const land = (cell: string, { next, done }: Pick<Outcome, "next" | "done">) => {
    if (next === undefined) return;
    landed.current = { cell, top: places.root.getBoundingClientRect().top };
    setFramed(cell);
    report(next, done);
  };

  useLayoutEffect(() => {
    const [drop, focus] = [landed.current, nextFocus.current];
    landed.current = undefined;
    nextFocus.current = undefined;
    if (focus !== undefined) places.root.querySelector<HTMLElement>(focus)?.focus();
    if (drop === undefined) return;
    // Something above the grid came or went with the change — the page's warning about a widget off the grid.
    const moved = places.root.getBoundingClientRect().top - drop.top;
    if (moved !== 0) scrollerOf(places.root).scrollBy({ top: moved, behavior: "instant" });
    nameIn(places, drop.cell)?.focus({ preventScroll: true });
    // Its bar alone: a widget higher than the window would throw the page about, and the bar says where it is.
    if (!places.below.contains(barOf(places, drop.cell) ?? null))
      barOf(places, drop.cell)?.scrollIntoView({ block: "nearest" });
  }, [places, template]);
  useEffect(() => {
    if (framed === undefined) return;
    const timer = setTimeout(() => setFramed(undefined), FRAMED_FOR);
    return () => clearTimeout(timer);
  }, [framed]);

  return { framed, said, say, report, land };
}
