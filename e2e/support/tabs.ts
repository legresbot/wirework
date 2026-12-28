/** A link opened with the key that opens it in ANOTHER tab: the browser's own business, the page stays as it is. */
import type { Page } from "@playwright/test";

const otherTabs = new WeakMap<Page, Page>();

/**
 * The press is given the key to hold, and the tab it opens is waited for — so what follows is asserted after the
 * press was dealt with, not before — and kept for the scenario to ask about.
 */
export async function openInAnotherTab(
  page: Page,
  press: (how: { modifiers: ["ControlOrMeta"] }) => Promise<void>,
): Promise<void> {
  const [tab] = await Promise.all([page.context().waitForEvent("page"), press({ modifiers: ["ControlOrMeta"] })]);
  otherTabs.set(page, tab);
}

export function otherTab(page: Page): Page {
  const tab = otherTabs.get(page);
  if (tab === undefined) throw new Error("No other tab was opened in this scenario");
  return tab;
}
