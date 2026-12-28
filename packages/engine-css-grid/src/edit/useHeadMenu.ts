/**
 * ALL HeadMenu logic: which kind of size a column or a row has and what another kind or unit makes of it — always about
 * the size it has on the page now, so that a choice alone never makes the page jump —, and where the keyboard's focus is:
 * on the number of the kind just chosen, or on the choice where one goes through them with the arrow keys.
 */
import { useLayoutEffect, useRef, type KeyboardEvent, type RefObject } from "react";
import { remPixels, showOpened } from "./measure";
import type { Axis } from "./redraw";
import { atLeast, inUnit, kindOf, leastOf, shareLike, shareOf, short, trackParts, type SizeKind } from "./tracks";

/** What the menu offers; a size of another kind, written in the text editor, is shown above them as it is. */
const KINDS = {
  column: ["flexible", "fixed", "content"],
  row: ["content", "least", "fixed", "flexible"],
} as const satisfies Record<Axis, readonly SizeKind[]>;

/** A row's percentage would be a part of a height that follows from the rows themselves. */
const FIXED_UNITS = { column: ["px", "rem", "%"], row: ["px", "rem"] } as const;

export interface HeadMenuInput {
  axis: Axis;
  index: number;
  /** The sizes of all columns or all rows. */
  sizes: readonly string[];
  /** How large each of them is on the page now, and the grid's whole width, in pixels. */
  measure: () => { pixels: readonly number[]; whole: number };
  /** As a sheet at the window's bottom a number would call up the keyboard over it. */
  sheet: boolean;
  /** Opened with a key: the choices come first, then Tab goes to the number. */
  openedByKeys: boolean;
  onSize: (size: string) => void;
}

export function useHeadMenu(
  { axis, index, sizes, measure, sheet, openedByKeys, onSize }: HeadMenuInput,
  menu: RefObject<HTMLDivElement | null>,
) {
  const size = sizes[index] ?? "";
  const kind = kindOf(size);
  const parts = trackParts(size);
  const byKeys = useRef(openedByKeys);

  // On opening, and whenever a press chose another kind: the number is ready to be typed over. With the keys the focus
  // is on the choice, and stays where they have taken it.
  useLayoutEffect(() => {
    const { current } = menu;
    if (current === null || (byKeys.current && current.contains(document.activeElement))) return;
    const number = current.querySelector<HTMLInputElement>("[data-chosen] .ww-css-grid-number");
    if (number !== null && !sheet && !byKeys.current) {
      number.focus({ preventScroll: true });
      number.select();
    } else current.querySelector<HTMLInputElement>("input[type=radio]:checked, input[type=radio]")?.focus();
  }, [menu, kind, sheet]);
  useLayoutEffect(() => showOpened(menu.current), [menu]);

  const now = () => measure().pixels[index] ?? 0;
  const choose = (next: SizeKind) => {
    if (next === kind) return;
    const { pixels } = measure();
    const own = Math.round(pixels[index] ?? 0);
    switch (next) {
      case "flexible":
        return onSize(shareLike(sizes, pixels, index, axis === "row" ? 1 : undefined));
      case "fixed":
        return onSize(`${own}px`);
      case "least":
        return onSize(atLeast(own));
      case "content":
        return onSize("auto");
      case "written":
        return;
    }
  };

  return {
    size,
    kind,
    kinds: KINDS[axis],
    share: shareOf(size) ?? 1,
    fixed: parts !== undefined && "unit" in parts ? { number: Number(parts.number), unit: parts.unit } : undefined,
    keyword: parts !== undefined && "keyword" in parts ? parts.keyword : undefined,
    least: leastOf(size),
    units: FIXED_UNITS[axis],
    choose,
    setShare: (value: number) => onSize(`${short(value)}fr`),
    setFixed: (value: number, unit: string) => onSize(`${short(value)}${unit}`),
    setUnit: (unit: string) => onSize(inUnit(now(), unit, { rem: remPixels(), whole: measure().whole })),
    setKeyword: onSize,
    setLeast: (value: number) => onSize(atLeast(value)),
    onKeyDownCapture: (_: KeyboardEvent) => {
      byKeys.current = true;
    },
    onPointerDownCapture: () => {
      byKeys.current = false;
    },
  };
}
