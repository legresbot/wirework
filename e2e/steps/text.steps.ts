/**
 * The two widgets for a text (doc/ADR/0034-text-editor-widgets.md): the text editor, and the text comparison. They draw
 * only the lines in sight: a whole text is read in the page's data.
 */
import { expect, type Locator, type Page } from "@playwright/test";
import { createBdd } from "playwright-bdd";
import { cell } from "../support/page";

const { When, Then } = createBdd();

const textOf = (page: Page, id: string) => cell(page, id).getByTestId("text-editor-text");
const dialogOf = (page: Page, name: string) => page.getByRole("dialog", { name });

/** The text replaced as a person would: everything selected, the new text put over it. */
async function write(page: Page, text: Locator, words: string): Promise<void> {
  await text.focus();
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.insertText(words);
}

When("I write {string} in the text of the cell {string}", async ({ page }, words: string, id: string) => {
  await write(page, textOf(page, id), words);
});

Then("the text in the cell {string} shows the line {string}", async ({ page }, id: string, line: string) => {
  await expect(textOf(page, id).locator(".cm-line", { hasText: line }).first()).toBeVisible();
});

Then(
  "the text in the cell {string} marks {string} as {word}",
  async ({ page }, id: string, line: string, kind: string) => {
    await expect(textOf(page, id).locator(`[data-change="${kind}"]`, { hasText: line }).first()).toBeVisible();
  },
);

When("I put back what was {word} in the text of the cell {string}", async ({ page }, kind: string, id: string) => {
  await textOf(page, id)
    .getByTestId("text-editor-undo")
    .and(page.locator(`[data-kind="${kind}"]`))
    .click();
});

When("I take my last step in the text of the cell {string} back", async ({ page }, id: string) => {
  await textOf(page, id).focus();
  await page.keyboard.press("ControlOrMeta+z");
});

/** Above the text (how many differences) or under it (what is wrong): said to whoever does not see it, too. */
Then("the cell {string} says {string}", async ({ page }, id: string, words: string) => {
  await expect(cell(page, id).getByRole("status").filter({ hasText: words })).toHaveCount(1);
});

Then("the cell {string} says nothing is wrong with its text", async ({ page }, id: string) => {
  await expect(textOf(page, id)).toHaveAttribute("aria-invalid", "false");
  await expect(cell(page, id).getByTestId("text-editor-problem")).toBeEmpty();
});

When("I press the button {string} in the cell {string}", async ({ page }, name: string, id: string) => {
  await cell(page, id).getByRole("button", { name }).click();
});

Then(
  "the button {string} in the cell {string} holds the keyboard's focus",
  async ({ page }, name: string, id: string) => {
    await expect(cell(page, id).getByRole("button", { name })).toBeFocused();
  },
);

/* ------------------------- side by side in the dialog ------------------------- */

Then("the dialog {string} shows {string} in {string}", async ({ page }, dialog: string, line: string, text: string) => {
  const side = dialogOf(page, dialog).getByRole("textbox", { name: text, exact: true });
  await expect(side.locator(".cm-line", { hasText: line }).first()).toBeVisible();
});

When(
  "I write {string} in {string} of the dialog {string}",
  async ({ page }, words: string, text: string, dialog: string) => {
    await write(page, dialogOf(page, dialog).getByRole("textbox", { name: text, exact: true }), words);
  },
);

When("I close the dialog with Escape", async ({ page }) => {
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
});

/* ------------------------------ the comparison ------------------------------ */

const sidesOf = (page: Page, id: string) => ({
  text: cell(page, id).getByTestId("text-comparison-now"),
  comparedWith: cell(page, id).getByTestId("text-comparison-compare-with"),
});

Then(
  "the comparison in the cell {string} shows {string} beside {string}",
  async ({ page }, id: string, line: string, other: string) => {
    const { text, comparedWith } = sidesOf(page, id);
    await expect(text.locator(".cm-line", { hasText: line }).first()).toBeVisible();
    await expect(comparedWith.locator(".cm-line", { hasText: other }).first()).toBeVisible();
  },
);

Then("the comparison in the cell {string} says {string}", async ({ page }, id: string, words: string) => {
  await expect(cell(page, id).getByTestId("text-comparison-differences")).toContainText(words);
});

When("I press keys in the texts of the cell {string}", async ({ page }, id: string) => {
  const { text, comparedWith } = sidesOf(page, id);
  for (const side of [comparedWith, text]) {
    await side.focus();
    for (const key of ["x", "Enter", "Backspace", "ControlOrMeta+z"]) await page.keyboard.press(key);
  }
});

Then("the cell {string} has no button to put something back", async ({ page }, id: string) => {
  await expect(cell(page, id).getByRole("button", { name: /undo|bring back/i })).toHaveCount(0);
});
