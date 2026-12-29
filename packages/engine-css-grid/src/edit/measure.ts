/**
 * The grid on the SCREEN: where its rows and columns are now, what scrolls it, and how large the page's own sizes make them
 * where a look shows others. The only place that reads the browser's layout.
 */
import type { Box, Measured } from "./aim";
import type { Laid, Sizes } from "./outcomes";
import type { Extent } from "./redraw";

/** The first row and column of edit mode's grid: the heads. */
export const HEADS = "1.5rem";

export const boxOf = (element: Element): Box => {
  const { left, top, right, bottom } = element.getBoundingClientRect();
  return { left, top, right, bottom };
};

/** What one rem is right now, in pixels. */
export const remPixels = (): number => parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;

/** The parts of the page the tools measure: the grid with the heads in it, and the tray below it. */
export interface Places {
  root: HTMLElement;
  grid: HTMLElement;
  /** The element the tools over the grid are drawn into; it has no box of its own. */
  over: HTMLElement;
  below: HTMLElement;
}

const TRAY = ":scope > .ww-css-grid-tray";
export const trayIn = ({ below }: Places): HTMLElement | null => below.querySelector<HTMLElement>(TRAY);

/** The heads lie in the grid's own first row and column, so they are as wide and as high as its tracks. */
export function measure(places: Places): Measured {
  const heads = (axis: "row" | "column") =>
    [...places.over.querySelectorAll(`:scope > [data-head="${axis}"]`)].map(boxOf);
  const tray = trayIn(places);
  return {
    columns: heads("column").map(({ left, right }): Extent => ({ start: left, end: right })),
    rows: heads("row").map(({ top, bottom }): Extent => ({ start: top, end: bottom })),
    grid: boxOf(places.grid),
    tray: tray === null ? undefined : boxOf(tray),
    window: { left: 0, top: coveredTop(places), right: window.innerWidth, bottom: window.innerHeight },
  };
}

/**
 * How large the columns and rows are with these sizes on the whole page, in pixels: "Only names" shows every row the same
 * and on a phone every column, too. `read` is the page without the widgets' bars, as whoever reads it has it. The grid is
 * laid out so and put back before the browser paints: nobody sees it.
 */
export function sizesOnPage(
  { root, grid, over, below }: Places,
  { columns, rows }: Sizes,
  as: "page" | "read" = "page",
): Laid {
  const scrolled = scrolledAround(root);
  const { gridTemplateColumns, gridTemplateRows } = grid.style;
  const look = root.dataset["look"];
  root.dataset["look"] = as;
  grid.style.gridTemplateColumns = [HEADS, ...columns].join(" ");
  grid.style.gridTemplateRows = [HEADS, ...rows].join(" ");
  const measured = measure({ root, grid, over, below });
  grid.style.gridTemplateColumns = gridTemplateColumns;
  grid.style.gridTemplateRows = gridTemplateRows;
  if (look === undefined) delete root.dataset["look"];
  else root.dataset["look"] = look;
  for (const { box, left, top } of scrolled) {
    if (box.scrollLeft !== left || box.scrollTop !== top) box.scrollTo({ left, top, behavior: "instant" });
  }
  const length = ({ start, end }: Extent) => end - start;
  return { columns: measured.columns.map(length), rows: measured.rows.map(length) };
}

/**
 * Whatever is scrolled around the grid and in its widgets, and how far. A page laid out smaller for a moment has less to
 * scroll, and the browser cuts what is too far: the page would move away under the pointer.
 */
function scrolledAround(root: HTMLElement) {
  const boxes: Element[] = [...root.querySelectorAll("*")];
  for (let box: Element | null = root; box !== null; box = box.parentElement) boxes.push(box);
  return boxes
    .map((box) => ({ box, left: box.scrollLeft, top: box.scrollTop }))
    .filter(({ left, top }) => left !== 0 || top !== 0);
}

/** The gap as it is on the screen, in pixels. */
export const gapOf = ({ grid }: Places): number => parseFloat(getComputedStyle(grid).columnGap) || 0;

/** What scrolls the grid: the nearest box that does, or the page. */
export function scrollerOf(element: HTMLElement): Element {
  for (let box = element.parentElement; box !== null; box = box.parentElement) {
    if (/auto|scroll/.test(getComputedStyle(box).overflowY) && box.scrollHeight > box.clientHeight) return box;
  }
  return document.scrollingElement ?? document.documentElement;
}

const COVERED = "--ww-css-grid-covered";
const UNPADDED = "--ww-css-grid-unpadded";
/** Where a sheet at the window's bottom begins, and how wide it is: as the grid, for what is beside that is the host's. */
const LEFT = "--ww-css-grid-left";
const WIDE = "--ww-css-grid-wide";
const PANEL = "--ww-css-grid-panel";
/** How far the grid is scrolled out to the left of where its sheets lie. */
const PAST = "--ww-css-grid-past";
const pixels = (length: string): number => parseFloat(length) || 0;

/** How much of the window's top is not the grid's, in pixels, as `findCovers` has found it. */
const coveredTop = ({ root }: Places): number => pixels(root.style.getPropertyValue(COVERED));

/**
 * Where the sheets of a narrow page lie: under the grid when nothing is scrolled sideways, and as wide. A grid that does
 * not fit reaches out of its own box, as far as its last column's head: then as wide as that, or as the window, and so far
 * to the left that the window has room for it.
 */
function sheetsOf(places: Places) {
  const { left, right } = boxOf(places.root);
  const { clientWidth } = document.documentElement;
  const end = Math.max(right, measure(places).columns.at(-1)?.end ?? right);
  const wide = Math.min(end - left, clientWidth);
  return { [LEFT]: Math.min(left + window.scrollX, clientWidth - wide), [WIDE]: wide };
}

/**
 * The grid comes to where its sheets lie. Only one that does not fit is not there: the window goes sideways, past what
 * the host has on its left, which would cover them. Measured now: another column changes nothing about the grid's own box.
 */
export function makeRoom(places: Places): void {
  const { root } = places;
  if (root.dataset["narrow"] === undefined) return;
  const sheets = sheetsOf(places);
  tell(root, sheets);
  const beside = boxOf(root).left - sheets[LEFT];
  if (beside > 1) window.scrollBy({ left: beside, behavior: "instant" });
}

/**
 * What stays at the window's top while the grid scrolls by under it: a bar of the host's, the line that leads out of a
 * widget. The stylesheet gets to know how far down they reach (heads.css), and how much of that is no `scroll-padding`
 * of the host's yet: the browser leaves that free by itself. And it gets to know where the sheets lie (menus.css).
 */
export function findCovers(places: Places): readonly HTMLElement[] {
  const { root } = places;
  const scroller = scrollerOf(root);
  const own = boxOf(root);
  const covers: HTMLElement[] = [];
  let covered = 0;
  for (let box: Element | null = root; box !== null && box !== scroller; box = box.parentElement) {
    for (let above = box.previousElementSibling; above !== null; above = above.previousElementSibling) {
      const { position, top } = getComputedStyle(above);
      if (!(above instanceof HTMLElement) || !/sticky|fixed/.test(position) || top === "auto") continue;
      const { left, right } = boxOf(above);
      const reach = pixels(top) + above.offsetHeight;
      // Beside the grid it covers nothing, and what fills the window is no bar.
      if (right <= own.left || left >= own.right || reach > window.innerHeight / 2) continue;
      covers.push(above);
      covered = Math.max(covered, reach);
    }
  }
  tell(root, {
    [COVERED]: covered,
    [UNPADDED]: covered - pixels(getComputedStyle(scroller).scrollPaddingTop),
    ...sheetsOf(places),
  });
  return covers;
}

/** The stylesheet gets to know these lengths; of what is nothing there is nothing written. */
function tell(root: HTMLElement, lengths: Readonly<Record<string, number>>): void {
  for (const [name, length] of Object.entries(lengths)) {
    if (length > 0) root.style.setProperty(name, `${length}px`);
    else root.style.removeProperty(name);
  }
}
export const forgetCovers = ({ root }: Places): void =>
  tell(root, { [COVERED]: 0, [UNPADDED]: 0, [LEFT]: 0, [WIDE]: 0, [PANEL]: 0, [PAST]: 0 });

/** The part of the window the scroller shows, below what stays at its top, down to the tray where that is in the way. */
export function shownBy(scroller: Element, places: Places): Extent {
  const isWindow = scroller === document.scrollingElement || scroller === document.documentElement;
  const box = isWindow ? undefined : boxOf(scroller);
  const start = Math.max(0, box?.top ?? 0) + coveredTop(places);
  const end = Math.min(window.innerHeight, box?.bottom ?? window.innerHeight);
  const tray = trayIn(places);
  const up = tray === null || tray.dataset["count"] === "0" ? undefined : boxOf(tray).top;
  return { start, end: up !== undefined && up > start ? Math.min(end, up) : end };
}

/**
 * While a widget is placed: what is chosen comes into sight, above the panel, which is as high as its words make it. Where
 * the window has to go sideways for that, the panel stays where it is.
 */
export function showChosen(places: Places): void {
  const { root, over, below } = places;
  makeRoom(places);
  const panel = below.querySelector<HTMLElement>(":scope > .ww-css-grid-panel");
  tell(root, { [PANEL]: panel?.offsetHeight ?? 0 });
  const chosen = over.querySelector('.ww-css-grid-mark[data-kind="here"], .ww-css-grid-line[data-strong]');
  (chosen ?? over.querySelector("[data-placing]"))?.scrollIntoView({ block: "nearest" });
  tell(root, { [PAST]: pixels(root.style.getPropertyValue(LEFT)) - boxOf(root).left });
}

/** Something that was opened comes into sight; where it is a sheet at the window's bottom, what it is about does, above it. */
export function showOpened(opened: HTMLElement | null): void {
  if (opened === null) return;
  const isSheet = getComputedStyle(opened).position === "fixed";
  (isSheet ? opened.closest("[data-opened]") : opened)?.scrollIntoView({ block: "nearest" });
}
