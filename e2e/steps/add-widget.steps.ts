/** A widget added and set up in the dialog of a page of the application: where it goes, what it asks, and its own place. */
import { expect, type Page } from "@playwright/test";
import { createBdd } from "playwright-bdd";
import { reactionFieldId } from "@wirework/antd-builder/ids";
import { dropdown } from "../support/antd";
import { emptySlot } from "../support/css-grid";
import { settledBox } from "../support/grid";
import { openStep, setUpDialog } from "../support/widget-dialog";

const { When, Then } = createBdd();

const adding = (page: Page) => setUpDialog(page).and(page.getByTestId("widget-builder"));
const question = (page: Page) => page.getByRole("dialog", { name: /^Close without/ });

Then("the dialog says that the widget goes into {string}", async ({ page }, spot: string) => {
  await expect(adding(page).getByTestId("add-widget-missing")).toContainText(`Goes into ${spot}.`);
});

Then("the dialog to add a widget is closed", async ({ page }) => {
  await expect(adding(page)).toHaveCount(0);
});

/** A press that is for nothing in particular: only the keyboard goes there. */
When("I press the words of the edit banner", async ({ page }) => {
  await page.getByTestId("edit-banner").getByText("Nothing is kept until you save").click();
  await expect(page.getByTestId("edit-banner")).toBeFocused();
});

Then("the dialog is out of sight", async ({ page }) => {
  await expect(adding(page)).toBeHidden();
  // Still there: only closing it lets go what was typed.
  await expect(adding(page)).toHaveCount(1);
});

/** What is asked first, by the words over each field. */
Then("the dialog asks for {string}", async ({ page }, titles: string) => {
  await expect(setUpDialog(page).getByTestId("widget-basics").locator("label")).toHaveText(
    titles.split(", ").map((title) => new RegExp(`^${title}( \\*.*)?$`)),
  );
});

Then("the picture in the dialog reads {string}", async ({ page }, text: string) => {
  await expect(setUpDialog(page).getByTestId("widget-look")).toContainText(text);
});

When("I open {string} under more options", async ({ page }, title: string) => {
  const parts = {
    "How it looks": "settings",
    "Data it shows": "inputs",
    "What happens": "events",
    "When it shows": "conditions",
  } as const;
  const part = Object.entries(parts).find(([name]) => name === title)?.[1];
  if (part === undefined) throw new Error(`there is no step "${title}"`);
  await openStep(page, part);
});

/** The one question about an event: which action. */
When("I choose the action {string} for {string}", async ({ page }, action: string, event: string) => {
  await page.getByTestId(reactionFieldId(event, "call")).click();
  await dropdown(page).locator(`.ant-select-item-option[title="${action}"]`).click();
});

/* ---- the keyboard ---- */

When("I go to the slot row {int} column {int} with the keyboard", async ({ page }, row: number, column: number) => {
  await emptySlot(page, row, column).focus();
});

/** Whatever has the focus gets the keys, as from a person's hand. */
When("I type {string} with the keyboard", async ({ page }, text: string) => {
  await page.keyboard.type(text);
});

Then("the keyboard is in the field {string}", async ({ page }, name: string) => {
  await expect(setUpDialog(page).getByRole("textbox", { name: new RegExp(`^${name}`) })).toBeFocused();
});

/** Its picture has a name as well, which is read before the words. */
Then("the keyboard is on the button {string} of the page", async ({ page }, name: string) => {
  await expect(page.getByRole("button", { name: new RegExp(`${name}$`) })).toBeFocused();
});

/** Tab until a button of the dialog has the focus: how far it is, is not what is asked. */
When("I go on with Tab to {string} in the dialog", async ({ page }, name: string) => {
  const button = setUpDialog(page).getByRole("button", { name, exact: true });
  for (let presses = 0; presses < 40; presses += 1) {
    if (await button.evaluate((element) => element === document.activeElement)) return;
    await page.keyboard.press("Tab");
  }
  throw new Error(`Tab does not get to "${name}"`);
});

/* ---- closing ---- */

Then("I am asked whether to close without {string}", async ({ page }, what: string) => {
  await expect(question(page)).toContainText(`Close without ${what}?`);
});

When("I answer {string}", async ({ page }, answer: string) => {
  await question(page).getByRole("button", { name: answer, exact: true }).click();
  await expect(question(page)).toHaveCount(0);
});

/** The page's own question, for a step that would take the dialog away. */
const leaving = (page: Page) => page.getByRole("dialog", { name: "Leave the new widget out?" });

Then("I am asked whether to leave the new widget out", async ({ page }) => {
  await expect(leaving(page)).toBeVisible();
});

When("I answer that with {string}", async ({ page }, answer: string) => {
  await leaving(page).getByRole("button", { name: answer, exact: true }).click();
  await expect(leaving(page)).toHaveCount(0);
});

/* ---- its place and its size ---- */

/** By a bar that stays at the window's top, whatever is under it. */
async function expectWhole(page: Page) {
  const box = await settledBox(setUpDialog(page));
  const bar = await settledBox(page.getByTestId("bar"));
  const { height = 0, width = 0 } = page.viewportSize() ?? {};
  expect(box.y, "it begins below the application's bar").toBeGreaterThanOrEqual(bar.y + bar.height);
  expect(box.y + box.height, "it ends in the window").toBeLessThanOrEqual(height);
  expect(box.x + box.width).toBeLessThanOrEqual(width);
  await expect(setUpDialog(page).getByTestId("dialog-close")).toBeInViewport({ ratio: 1 });
}

Then("the whole dialog is in sight, below the application's bar", async ({ page }) => expectWhole(page));

When("I drag the dialog by its title {int} pixels up", async ({ page }, up: number) => {
  const { x, y } = await settledBox(setUpDialog(page).getByTestId("dialog-head"));
  await page.mouse.move(x + 150, y + 12);
  await page.mouse.down();
  await page.mouse.move(x + 150, y + 12 - up, { steps: 5 });
  await page.mouse.up();
});

When("I pull the dialog's corner by {int} and {int} pixels", async ({ page }, right: number, down: number) => {
  const { x, y } = await settledBox(setUpDialog(page).getByTestId("dialog-corner"));
  await page.mouse.move(x + 5, y + 5);
  await page.mouse.down();
  await page.mouse.move(x + 5 + right, y + 5 + down, { steps: 5 });
  await page.mouse.up();
});

Then("the dialog is {int} pixels wide", async ({ page }, width: number) => {
  await expect.poll(async () => Math.round((await settledBox(setUpDialog(page))).width)).toBe(width);
});

Then("the dialog is a sheet at the foot of the window, as wide as that", async ({ page }) => {
  const { height = 0, width = 0 } = page.viewportSize() ?? {};
  const box = await settledBox(setUpDialog(page));
  expect(Math.round(box.y + box.height)).toBe(height);
  expect(Math.round(box.width)).toBe(width);
  expect(box.y, "the page is seen above it").toBeGreaterThan(40);
  await expect(setUpDialog(page).getByTestId("dialog-close")).toBeInViewport({ ratio: 1 });
});
