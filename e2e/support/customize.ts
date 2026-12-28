/**
 * The CUSTOMIZE BAR above a page (doc/ADR/0026-customization-ux.md) as the suite drives it: at rest what the page is
 * shown as, ONE button that begins a change and says whose page it changes — the same for somebody else behind its
 * arrow —, and a menu behind three dots: the view's actions, "See the page as", and the page's own under "Admin".
 * While the page is changed the strip has its place, with Save and Discard. One place, so a step says what a person
 * does, not where it is.
 */
import { expect, type Locator, type Page } from "@playwright/test";
import { settledBox } from "./grid";

/** A line of an open action menu, by the test id of what it says. */
const menuLine = (page: Page, testId: string): Locator =>
  page.getByRole("menuitem").filter({ has: page.getByTestId(testId) });

/**
 * Whose action: the VIEW's stand in the menu behind the three dots; the PAGE's — its file, exported and imported —
 * one level down, in that menu's "Admin" submenu.
 */
export type ActionOf = "view" | "page";

/** One try is short: what did not hold is gone to again (`settled`). */
const SOON = { timeout: 2000 };

/**
 * A SUBMENU of the menu behind the three dots opens under a RESTING pointer and closes when the pointer is no longer
 * on it. The suite's pointer does not travel: it is put on the title at once — while the menu may still be opening,
 * or the bar still settling under it — and then rests, so now and then the submenu did not open, or closed again
 * before its line was pressed. So the suite goes there again, as a person's hand would: from another line of the menu
 * — a pointer already on the title enters nothing — onto the title, until the submenu is open and `then` holds.
 */
async function inSubmenu(page: Page, title: string, then: () => Promise<void>): Promise<void> {
  const submenu = menuLine(page, title);
  await expect(async () => {
    if (!(await submenu.isVisible())) await page.getByTestId("view-actions").click(SOON);
    await menuLine(page, "view-save-as").hover(SOON);
    await submenu.hover(SOON);
    await expect(submenu).toHaveAttribute("aria-expanded", "true", SOON);
    await then();
  }).toPass();
}

/**
 * Press a line of an open menu — once it stands still. A menu opens with a motion, and a submenu for longer than its
 * title takes to say that it is open. Pressing a line in motion, Playwright tries again until it holds still, and on
 * those later tries it scrolls the page first: the submenu is then put in another place, and the press lands beside
 * the line. One press, and what it does is the step's to check: a line that was pressed and did nothing is a fault.
 */
async function pressLine(line: Locator, wait?: typeof SOON): Promise<void> {
  await settledBox(line);
  await line.click(wait);
}

const ADMIN = "view-admin";

/** Open the menu behind the three dots — and its "Admin" submenu for an action of the page — and do `then` in it. */
async function inActions(page: Page, of: ActionOf, then: () => Promise<void>): Promise<void> {
  if (of === "page") return inSubmenu(page, ADMIN, then);
  await page.getByTestId("view-actions").click();
  await then();
}

/** The open "Admin" submenu, for a step that reads it. */
export const openAdminSubmenu = (page: Page, then: () => Promise<void>) => inSubmenu(page, ADMIN, then);

/** Open the menu and use one of its actions. */
async function pressAction(page: Page, of: ActionOf, testId: string): Promise<void> {
  const line = menuLine(page, testId);
  const wait = of === "page" ? SOON : undefined;
  // The press is the LAST thing a try does: once it lands, nothing is tried again.
  await inActions(page, of, async () => {
    await expect(line).toBeVisible(wait);
    await expect(line).not.toHaveAttribute("aria-disabled", "true", wait);
    await pressLine(line, wait);
  });
}

export const viewAction = (page: Page, testId: string) => pressAction(page, "view", testId);
export const pageAction = (page: Page, testId: string) => pressAction(page, "page", testId);

/** An action of the menu that cannot be used, and why — said in the line under it. Escape closes the menu again. */
export async function lockedAction(page: Page, of: ActionOf, testId: string, reason?: RegExp): Promise<void> {
  const line = menuLine(page, testId);
  const wait = of === "page" ? SOON : undefined;
  await inActions(page, of, async () => {
    await expect(line).toHaveAttribute("aria-disabled", "true", wait);
    if (reason !== undefined) await expect(page.getByTestId(`${testId}-reason`)).toHaveText(reason, wait);
  });
  await page.keyboard.press("Escape");
  await expect(line).toBeHidden();
  await expect(menuLine(page, "view-save-as")).toBeHidden();
}

/** Whether the open edit holds changes — "2 changes, not saved yet.", of a text "Changes, …" —; not with no edit open. */
async function hasUnsaved(page: Page): Promise<boolean> {
  const pending = page.getByTestId("pending-changes");
  return (await pending.count()) > 0 && /, not saved yet\.$/.test((await pending.textContent()) ?? "");
}

/**
 * Do something that ends an open edit: with unsaved changes the bar ASKS first, and the step agrees — the
 * scenario said to do it. Without any, nothing is asked.
 */
export async function discardingChanges(page: Page, act: () => Promise<void>): Promise<void> {
  const asks = await hasUnsaved(page);
  await act();
  if (asks) {
    const discard = page.getByRole("button", { name: "Discard changes" });
    await expect(discard).toBeVisible();
    await discard.click();
    await expect(discard).toBeHidden();
  }
}

/* ------------------------- whose page: for me, for everyone, for a role ------------------------- */

/** An audience as a scenario names it — "Only me", "Everyone", "Role: admin" — as the bar's elements carry it. */
export function audienceOf(label: string): string {
  const role = /^Role: (.+)$/.exec(label)?.[1];
  if (role !== undefined) return `role:${role}`;
  if (label === "Only me") return "me";
  if (label === "Everyone") return "everyone";
  throw new Error(`Unknown audience "${label}" ("Only me", "Everyone" or "Role: <role>")`);
}

/** What the button that begins a change says for an audience: "Customize for me", "Customize for the admin role". */
export function customizeWords(label: string): string {
  const role = /^Role: (.+)$/.exec(label)?.[1];
  if (role !== undefined) return `Customize for the ${role} role`;
  return label === "Only me" ? "Customize for me" : "Customize for everyone";
}

/** "⋯ → See the page as": the page shown as an audience has it — whom the button beside it then begins a change for. */
export async function chooseAudience(page: Page, label: string): Promise<void> {
  const audience = audienceOf(label);
  const line = menuLine(page, `see-as-${audience}`);
  await inSubmenu(page, "page-see-as", async () => {
    await expect(line).not.toHaveAttribute("aria-disabled", "true", SOON);
    await pressLine(line, SOON);
  });
  await expect(page.getByTestId("edit-target")).toHaveAttribute("data-audience", audience);
}

/** The menu behind the arrow of the button that begins a change, opened: the same for somebody else. */
export const openAudiences = (page: Page) => page.getByTestId("edit-audience").click();

/** An audience's line in it, with what it says of itself — or why it cannot be chosen. */
export const audienceLine = (page: Page, label: string): Locator =>
  page
    .getByRole("menuitem")
    .filter({ has: page.locator(`[data-testid="audience-option"][data-audience="${audienceOf(label)}"]`) });

/** Closed again with nothing chosen. */
export async function closeAudiences(page: Page): Promise<void> {
  await page.keyboard.press("Escape");
  await expect(page.getByRole("menuitem").filter({ has: page.getByTestId("audience-option") })).toHaveCount(0);
}

/* ------------------------- the views, by the words the bar has for them ------------------------- */

/** Whose a view is: the caption its group has in the list. */
export const VIEW_KINDS: Record<string, string> = {
  "For everyone": "base",
  "For a role": "role",
  "Only yours": "user",
};

/** The demo's roles that have a view named after them, and those a scenario makes one for. */
const ROLE_VIEWS = new Set(["admin", "wirework-admin"]);

/**
 * What the bar calls a view: the names an edit gives — "default", "my-own", a role's — are the application's own
 * words, never shown; a name somebody typed is said as they typed it.
 */
export function viewWords(name: string): string {
  if (name === "default") return "Original page";
  if (ROLE_VIEWS.has(name)) return `Page of the ${name} role`;
  const own = /^my-own(?:-(\d+))?$/.exec(name);
  if (own === null) return name;
  return own[1] === undefined ? "My version" : `My version ${own[1]}`;
}

/** The exported page file as text, kept through the scenario: a fresh opening of a page is another admin's browser. */
const kept = new WeakMap<Page, string>();
export const keepPage = (page: Page, text: string): void => {
  kept.set(page, text);
};
export const keptPage = async (page: Page): Promise<string> => kept.get(page) ?? "";
