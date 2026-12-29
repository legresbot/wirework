/** The css-grid page in edit mode (doc/ADR/0013-css-grid.md): where its slots and lines are, and the hands that lay it out. */
import type { Locator, Page } from "@playwright/test";
import { settledBox } from "./grid";
import { live } from "./page";

/** The page's OWN grid (a card on css-grid has one of its own); DOM rows and columns count from 0, scenarios from 1. */
export const ownGrid = (page: Page) =>
  live(page).locator('xpath=.//*[@data-testid="css-grid" and not(ancestor::*[@data-testid="layout"])]');

/** A widget as it is read, and what lies over it in edit mode: the bar it is dragged by — in the tray it is its name alone. */
export const gridCell = (page: Page, id: string) =>
  live(page).locator(`[data-testid="css-grid-item"][data-cell="${id}"]`);
export const bar = (page: Page, id: string) =>
  live(page).locator(`:is([data-testid="css-grid-handle"], [data-testid="css-grid-tag"])[data-cell="${id}"]`);
export const barName = (page: Page, id: string) => bar(page, id).getByTestId("css-grid-handle-label");
/** The button of a bar that has the keyboard's focus. */
export const barButton = (page: Page, id: string) => bar(page, id).getByRole("button").first();
/** An area nothing is in yet, by its number: "Empty area 1". */
export const emptyArea = (page: Page, number: number) =>
  live(page).locator(`[data-testid="css-grid-area"][data-cell="empty-${number}"]`);
export const emptySlot = (page: Page, row: number, column: number) =>
  ownGrid(page).locator(`[data-testid="css-grid-ghost"][data-row="${row - 1}"][data-column="${column - 1}"]`);
export const grip = (page: Page, id: string, edge: string) =>
  live(page).locator(`[data-testid="css-grid-resize"][data-cell="${id}"][data-edge="${edge}"]`);
export const tray = (page: Page) => live(page).getByTestId("css-grid-tray");
export const list = (page: Page) => live(page).getByTestId("css-grid-list");

export type Axis = "row" | "column";
/** The button with a row's or a column's number, whose menu has its size. */
export const head = (page: Page, axis: Axis, number: number) =>
  ownGrid(page).locator(`[data-testid="css-grid-head-${axis}"][data-index="${number - 1}"]`);
export const headMenu = (page: Page) => live(page).getByTestId("css-grid-head-menu");
/** "+" on a line: line 0 is before the first row or column. */
export const plus = (page: Page, axis: Axis, line: number) =>
  ownGrid(page).locator(`[data-testid="css-grid-add-${axis}"][data-line="${line}"]`);

export interface Point {
  x: number;
  y: number;
}

export const middleOf = async (locator: Locator): Promise<Point> => {
  const { x, y, width, height } = await settledBox(locator);
  return { x: x + width / 2, y: y + height / 2 };
};

/** A part of a slot, whether something is in it or not: where its column's and its row's heads cross. */
export async function pointInSlot(page: Page, row: number, column: number, across = 0.5, down = 0.5): Promise<Point> {
  const [top, left] = [await settledBox(head(page, "row", row)), await settledBox(head(page, "column", column))];
  return { x: left.x + left.width * across, y: top.y + top.height * down };
}

/** On the line between two rows, in the middle of a column: line 0 is above the first row. */
export async function pointOnLine(page: Page, line: number, column: number): Promise<Point> {
  const { x, width } = await settledBox(head(page, "column", column));
  if (line === 0) return { x: x + width / 2, y: (await settledBox(head(page, "row", 1))).y - 2 };
  const above = await settledBox(head(page, "row", line));
  return { x: x + width / 2, y: above.y + above.height + 2 };
}

/** The mouse takes hold of something and goes to a point — measured once it is held: nothing is let go yet. */
export async function holdOver(page: Page, from: Locator, to: () => Promise<Point>): Promise<void> {
  // The middle of the window: near its edges the page scrolls under a hand that rests.
  await from.evaluate((element) => element.scrollIntoView({ block: "center" }));
  const start = await middleOf(from);
  const end = await to();
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  await page.mouse.move(end.x, end.y, { steps: 12 });
}

export async function dragTo(page: Page, from: Locator, to: () => Promise<Point>): Promise<void> {
  await holdOver(page, from, to);
  await page.mouse.up();
}

/* ---- a finger ---- */

/**
 * The window becomes a phone's: as wide as one, and what points at it is a finger — for the stylesheet too
 * (`pointer: coarse`). It lasts as long as the page: the session that says so is never closed.
 */
export async function becomePhone(page: Page): Promise<void> {
  await page.setViewportSize({ width: 390, height: 800 });
  const client = await page.context().newCDPSession(page);
  await client.send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 5 });
}

/** One finger, put down at the first point, led along the others and lifted; a tap where there is one point alone. */
export async function touch(page: Page, points: readonly Point[]): Promise<void> {
  const client = await page.context().newCDPSession(page);
  const [first, ...others] = points;
  if (first === undefined) throw new Error("A finger has to touch something");
  const at = (point: Point) => ({ touchPoints: [{ ...point, radiusX: 8, radiusY: 8 }] });
  await client.send("Input.dispatchTouchEvent", { type: "touchStart", ...at(first) });
  let last = first;
  for (const point of others) {
    for (let step = 1; step <= 8; step += 1) {
      const between = (a: number, b: number) => a + ((b - a) * step) / 8;
      await client.send("Input.dispatchTouchEvent", {
        type: "touchMove",
        ...at({ x: between(last.x, point.x), y: between(last.y, point.y) }),
      });
    }
    last = point;
  }
  await client.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await client.detach();
}

/** A tap on something, brought into sight first. */
export async function tap(page: Page, locator: Locator): Promise<void> {
  await locator.scrollIntoViewIfNeeded();
  await touch(page, [await middleOf(locator)]);
}
