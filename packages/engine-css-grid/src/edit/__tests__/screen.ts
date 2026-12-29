/**
 * A window for jsdom, which lays nothing out: every column 100 px wide, every row 40 px high, 10 px between them, the tray
 * below — and a pointer on it. The page can be scrolled under it, both ways, and a row can grow.
 */
import { fireEvent } from "@testing-library/react";
import { vi } from "vitest";

const HEAD = 24;
const GAP = 10;
const COLUMN = 100;
const ROW = 40;

/** Where the page is: `top` and `left` of the grid in the window, and how much higher each row is than the others. */
export const place = { top: 100, left: 0, taller: new Map<number, number>() };

const rowTop = (row: number): number =>
  [...Array(row).keys()].reduce((y, above) => y + ROW + GAP + (place.taller.get(above) ?? 0), place.top + HEAD + GAP);
const columnLeft = (column: number): number => place.left + HEAD + GAP + column * (COLUMN + GAP);

const boxOf = (element: Element): [left: number, top: number, width: number, height: number] => {
  const { head, index } = element instanceof HTMLElement ? element.dataset : {};
  const at = Number(index);
  if (head === "column") return [columnLeft(at), place.top, COLUMN, HEAD];
  if (head === "row") return [place.left, rowTop(at), HEAD, ROW + (place.taller.get(at) ?? 0)];
  const grid = document.querySelector("[data-testid=css-grid]");
  const count = (axis: string) => grid?.querySelectorAll(`[data-head=${axis}]`).length ?? 0;
  const bottom = rowTop(count("row"));
  if (element === grid) {
    return [place.left, place.top, columnLeft(count("column")) - GAP - place.left, bottom - GAP - place.top];
  }
  if (element.matches("[data-testid=css-grid-tray]")) return [0, bottom, 600, ROW];
  return [0, place.top, 0, 0];
};

/** Lays the page out, as wide as a window on a desk unless a test says otherwise, until the test is over. */
export function laidOut(width = 1000): void {
  vi.restoreAllMocks();
  Object.assign(place, { top: 100, left: 0, taller: new Map() });
  vi.spyOn(Element.prototype, "clientWidth", "get").mockReturnValue(width);
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) {
    const [left, top, width, height] = boxOf(this);
    return DOMRect.fromRect({ x: left, y: top, width, height });
  });
}

export interface Point {
  clientX: number;
  clientY: number;
}

/** The middle of a slot, counted from 1 as a person does. */
export const slot = (row: number, column: number): Point => ({
  clientX: columnLeft(column - 1) + COLUMN / 2,
  clientY: rowTop(row - 1) + (ROW + (place.taller.get(row - 1) ?? 0)) / 2,
});
/** The line between two rows: 0 is above the first. */
export const line = (row: number, column: number): Point => ({
  clientX: columnLeft(column - 1) + COLUMN / 2,
  clientY: rowTop(row) - GAP / 2,
});
export const tray = (): Point => ({
  clientX: 50,
  clientY: rowTop(document.querySelectorAll("[data-head=row]").length) + 20,
});
export const outside: Point = { clientX: 300, clientY: 5000 };

/** A pointer that takes hold of something: it is the element's own until it is let go. */
export function hold(element: Element, from: Point, { finger = false, id = 1 } = {}) {
  const held = { pointerId: id, pointerType: finger ? "touch" : "mouse", isPrimary: id === 1, button: 0, buttons: 1 };
  let at = from;
  fireEvent.pointerDown(element, { ...held, ...from });
  return {
    to: (point: Point, how: Partial<typeof held> = {}) => {
      at = point;
      fireEvent.pointerMove(element, { ...held, button: -1, ...how, ...point });
    },
    letGo: (point: Point = at) => {
      fireEvent.pointerUp(element, { ...held, buttons: 0, ...point });
      fireEvent.click(element, { detail: 1, ...point });
    },
  };
}
