import type { Page } from "@playwright/test";

/**
 * The buttons that customize the page, as far as they are on screen: the bar's and the strip's, the list's beside the
 * text, and each widget's own. What a widget shows inside itself is the widget's.
 */
const BUTTONS = [
  '[data-testid="layout-toolbar"] button',
  '[data-testid="page-structure-list"] button',
  '[data-testid="page"] .ww-cell-action',
].join(", ");

/**
 * The names of the buttons a person cannot see whole: past the window's side, or cut by something around them. What
 * is only further down a box that scrolls is not cut off, what is past its side is.
 */
export const cutOffButtons = (page: Page): Promise<string[]> =>
  page.evaluate((buttons) => {
    const names: string[] = [];
    for (const button of document.querySelectorAll<HTMLElement>(buttons)) {
      const box = button.getBoundingClientRect();
      // Not on the screen: the page is under its text, kept as wide as it was.
      if (box.width === 0 || getComputedStyle(button).visibility !== "visible") continue;
      let cut = box.left < -1 || box.right > document.documentElement.clientWidth + 1;
      for (let around = button.parentElement; around !== null; around = around.parentElement) {
        const { overflowX, overflowY } = getComputedStyle(around);
        const edge = around.getBoundingClientRect();
        if (overflowX !== "visible") cut ||= box.left < edge.left - 1 || box.right > edge.right + 1;
        if (overflowY === "hidden" || overflowY === "clip")
          cut ||= box.top < edge.top - 1 || box.bottom > edge.bottom + 1;
      }
      if (cut) names.push(button.getAttribute("aria-label") ?? button.textContent);
    }
    return names;
  }, BUTTONS);
