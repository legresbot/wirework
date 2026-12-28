/**
 * The BAR across the window and the BREADCRUMBS in it (doc/ADR/0035-breadcrumbs.md) as the suite finds them: a crumb
 * by its key or its words, a choice by its name. A page may hold breadcrumbs of its own, as any widget.
 */
import { expect, type Locator, type Page } from "@playwright/test";
import { live } from "./page";

export const bar = (page: Page): Locator => page.getByTestId("bar");

/** Which breadcrumbs a step is about: the application's, in the bar, or the ones a page holds. */
export type WhichBreadcrumbs = "breadcrumbs" | "page's breadcrumbs";

export const breadcrumbsOf = (page: Page, which: WhichBreadcrumbs = "breadcrumbs"): Locator =>
  (which === "breadcrumbs" ? bar(page) : live(page)).getByTestId("antd-breadcrumbs");

/** The words of the crumbs that are SEEN, in order: a folded one is in the page and not in sight. */
export const crumbWords = (page: Page, which: WhichBreadcrumbs = "breadcrumbs"): Locator =>
  breadcrumbsOf(page, which).getByTestId("breadcrumb").filter({ visible: true }).locator("[data-crumb-text]");

export const choice = (page: Page, name: string, which: WhichBreadcrumbs = "breadcrumbs"): Locator =>
  breadcrumbsOf(page, which).getByRole("combobox", { name, exact: true });

/** The open list of a choice: it hangs in the page's body, outside the line. */
export const choices = (page: Page): Locator => page.getByTestId("breadcrumb-choices").filter({ visible: true });

export const choiceOption = (page: Page, label: string): Locator =>
  choices(page).getByRole("option", { name: label, exact: true });

/** Opened by a press on the crumb; the list is there when its options are. */
export async function openChoice(page: Page, name: string, which: WhichBreadcrumbs = "breadcrumbs"): Promise<void> {
  await choice(page, name, which).click();
  await expect(choices(page)).toBeVisible();
}

/** Where the bar ends, px from the window's top. */
export async function barBottom(page: Page): Promise<number> {
  const box = await bar(page).boundingBox();
  if (box === null) throw new Error("There is no bar on the page");
  return box.y + box.height;
}

/**
 * What a person meets where the bar is: the bar itself, or whatever lies over it — looked up all along the bar, as a
 * pointer would find it. Empty: nothing covers it.
 */
export const overTheBar = (page: Page): Promise<string[]> =>
  bar(page).evaluate((own) => {
    const { left, right, top, bottom } = own.getBoundingClientRect();
    const found = new Set<string>();
    for (let x = left + 2; x < right; x += 20) {
      for (let y = top + 2; y < bottom; y += 6) {
        const met = document.elementFromPoint(x, y);
        if (met === null) found.add("nothing: the bar is out of the window");
        else if (!own.contains(met)) found.add(met.className === "" ? met.tagName : String(met.className));
      }
    }
    return [...found];
  });
