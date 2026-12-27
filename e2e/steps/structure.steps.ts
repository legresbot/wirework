/**
 * The page's STRUCTURE as text (doc/ADR/0033-page-structure-as-text.md): what "Customize for me" opens on — a
 * CodeMirror editor in the page's place with the page's widgets listed beside it, and Copy, "Compare side by side" and
 * "Visual editor" in the banner beside the edit's Undo, Discard and Save. The editor draws only the lines in sight, so
 * the whole text is read the way a person takes it: with Copy.
 */
import { expect, type Page } from "@playwright/test";
import { createBdd } from "playwright-bdd";
import { chooseOption } from "../support/antd";
import { copiedText, standInForClipboard } from "../support/clipboard";

const { When, Then } = createBdd();

const editor = (page: Page) => page.getByTestId("page-structure-text");

/** The whole text, through the banner's Copy. */
async function structureOf(page: Page): Promise<string> {
  await standInForClipboard(page, false);
  await page.getByTestId("page-structure-copy").click();
  await expect.poll(() => copiedText(page)).toBeDefined();
  return (await copiedText(page)) ?? "";
}

/** The text replaced as a person would: everything selected, the new text put over it. */
async function write(page: Page, text: string): Promise<void> {
  // Not a press in its middle: what was removed may stand there, which is no text.
  await editor(page).focus();
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.insertText(text);
}

When("I open the page's structure with Customize", async ({ page }) => {
  await page.getByTestId("page-edit").click();
  await expect(editor(page)).toBeVisible();
});

When("I show the page's structure again", async ({ page }) => {
  await page.getByTestId("page-structure-show").click();
  await expect(editor(page)).toBeVisible();
});

When("I go back from the structure to the page", async ({ page }) => {
  await page.getByTestId("page-structure-back").click();
});

/** By the name a person reads on it: the scenario that says where a button leads finds it by its words. */
When("I press the button {string} in the edit banner", async ({ page }, name: string) => {
  await page.getByTestId("edit-banner").getByRole("button", { name }).click();
});

Then("the page's structure is shown in the page's place", async ({ page }) => {
  await expect(page.getByTestId("page-structure")).toBeVisible();
  await expect(page.getByTestId("page")).toBeHidden();
});

Then("the page is shown to be edited, and not its structure", async ({ page }) => {
  await expect(page.getByTestId("page-structure")).toHaveCount(0);
  await expect(page.getByTestId("page")).toBeVisible();
  await expect(page.getByTestId("layout-toolbar")).toHaveAttribute("data-mode", "editing");
});

Then("the structure holds the cell {string}", async ({ page }, id: string) => {
  expect(cellsIn(await structureOf(page))).toContain(id);
});

Then("the structure does not hold the cell {string}", async ({ page }, id: string) => {
  expect(cellsIn(await structureOf(page))).not.toContain(id);
});

interface Structure {
  engine: string;
  cells: { id: string; widget: string }[];
}

/** Boundary cast: the text is the shown layout, whose cells every engine of the demo's pages lists as `cells`. */
const read = (text: string) => JSON.parse(text) as Structure;
const cellsIn = (text: string): string[] => read(text).cells.map((cell) => cell.id);

When("I take the cell {string} out of the structure", async ({ page }, id: string) => {
  const structure = read(await structureOf(page));
  await write(page, JSON.stringify({ ...structure, cells: structure.cells.filter((cell) => cell.id !== id) }, null, 2));
});

When("I make the cell {string} {int} columns wide in the structure", async ({ page }, id: string, columns: number) => {
  const structure = read(await structureOf(page));
  const cells = structure.cells.map((cell) => (cell.id === id ? { ...cell, w: columns } : cell));
  await write(page, JSON.stringify({ ...structure, cells }, null, 2));
});

When("I make the cell {string} a {string} in the structure", async ({ page }, id: string, widget: string) => {
  const structure = read(await structureOf(page));
  const cells = structure.cells.map((cell) => (cell.id === id ? { ...cell, widget } : cell));
  await write(page, JSON.stringify({ ...structure, cells }, null, 2));
});

When(
  "I give the cell {string} the {string} {string} in the structure",
  async ({ page }, id: string, key: string, value: string) => {
    const structure = read(await structureOf(page));
    const cells = structure.cells.map((cell) => (cell.id === id ? { ...cell, [key]: value } : cell));
    await write(page, JSON.stringify({ ...structure, cells }, null, 2));
  },
);

/* ------------------------- what changed since the layout was saved ------------------------- */

const undoButtons = (page: Page) => editor(page).getByTestId("structure-undo");

Then("the structure marks no change", async ({ page }) => {
  await expect(page.getByTestId("structure-differences")).toHaveText("Nothing differs from the saved layout");
  await expect(undoButtons(page)).toHaveCount(0);
  await expect(editor(page).locator("[data-change]")).toHaveCount(0);
});

/** How many are said above the text — with which of them the caret is in, when it is in one. */
Then("the structure marks {int} difference(s) from the saved layout", async ({ page }, count: number) => {
  await expect(page.getByTestId("structure-differences")).toHaveText(
    new RegExp(`^(${count} differences? from the saved layout|Difference \\d+ of ${count})$`),
  );
});

When("I go to the next difference in the structure", async ({ page }) => {
  await page.getByTestId("structure-next").click();
});

When("I press on the line {string} of the structure", async ({ page }, line: string) => {
  await editor(page).getByText(line).first().click();
});

const removedLine = (page: Page, line: string) => editor(page).locator(".cm-deletedLine", { hasText: line });

When("I select the removed line {string} of the structure with three presses", async ({ page }, line: string) => {
  await removedLine(page, line).click({ clickCount: 3 });
});

Then("{string} is selected", async ({ page }, line: string) => {
  expect(await page.evaluate(() => getSelection()?.toString().trim())).toBe(line);
});

When(
  "I press the removed line {string} of the structure and take my last step back",
  async ({ page }, line: string) => {
    await removedLine(page, line).click();
    await page.keyboard.press("ControlOrMeta+z");
  },
);

/** The way of a person with a keyboard: from the button they pressed on to the text, with Tab. */
When("I go on to the text with the Tab key and write {string}", async ({ page }, words: string) => {
  const inTheText = () => editor(page).evaluate((text) => text === document.activeElement);
  for (let pressed = 0; pressed < 3 && !(await inTheText()); pressed++) await page.keyboard.press("Tab");
  expect(await inTheText()).toBe(true);
  await page.keyboard.type(words);
});

/** A line in sight, by the kind of change it is marked as. */
Then("the structure marks {string} as {word}", async ({ page }, line: string, kind: string) => {
  await expect(editor(page).locator(`[data-change="${kind}"]`, { hasText: line }).first()).toBeVisible();
});

/** … and neither under the window's edge nor out of the text's own box. */
Then("the window shows {string} in the structure, marked as {word}", async ({ page }, line: string, kind: string) => {
  await expect(editor(page).locator(`[data-change="${kind}"]`, { hasText: line }).first()).toBeInViewport({ ratio: 1 });
});

Then("the window shows the whole structure, with the buttons above it", async ({ page }) => {
  await expect(page.getByTestId("page-structure")).toBeInViewport({ ratio: 0.99 });
});

const stood = new WeakMap<Page, number>();
/** On the page, not in the window: a press can scroll the page to what is pressed. */
const placeOfText = (page: Page) =>
  editor(page).evaluate((text) => (text.closest(".cm-editor")?.getBoundingClientRect().top ?? NaN) + window.scrollY);

When("I take note of where the text stands on the page", async ({ page }) => {
  stood.set(page, await placeOfText(page));
});

Then("the text stands where it stood on the page", async ({ page }) => {
  expect(await placeOfText(page)).toBe(stood.get(page));
});

When("I undo what was {word} in the structure", async ({ page }, kind: string) => {
  await undoButtons(page)
    .and(page.locator(`[data-kind="${kind}"]`))
    .click();
});

When("I take the last step in the structure back", async ({ page }) => {
  await editor(page).focus();
  await page.keyboard.press("ControlOrMeta+z");
});

/* ------------------------- side by side with the saved layout ------------------------- */

const comparison = (page: Page) => page.getByTestId("structure-compare");
/** What of the window the dialog takes: the element its edges pull. */
async function comparisonBox(page: Page): Promise<{ width: number; height: number }> {
  const box = await page.locator("[data-resizable]").boundingBox();
  if (box === null) throw new Error("the comparison is not shown");
  return box;
}
const before = new WeakMap<Page, { width: number; height: number }>();

Then(
  /^the (saved|text's) side of the comparison marks '(.*)' as (\w+)$/,
  async ({ page }, side: string, line: string, kind: string) => {
    const text = comparison(page).getByTestId(side === "saved" ? "structure-compare-saved" : "structure-compare-now");
    await expect(text.locator(`[data-change="${kind}"]`, { hasText: line }).first()).toBeVisible();
  },
);

When(
  "I pull the lower right corner of the comparison {int} pixels in and {int} up",
  async ({ page }, across: number, up: number) => {
    before.set(page, await comparisonBox(page));
    const corner = await page.locator('[data-testid="structure-compare-grip"][data-edge="se"]').boundingBox();
    if (corner === null) throw new Error("the comparison has no corner to pull");
    const [x, y] = [corner.x + corner.width / 2, corner.y + corner.height / 2];
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x - across, y - up, { steps: 5 });
    await page.mouse.up();
  },
);

Then(
  "the comparison is {int} pixels narrower and {int} lower than before",
  async ({ page }, narrower: number, lower: number) => {
    const { width, height } = before.get(page) ?? { width: NaN, height: NaN };
    await expect.poll(async () => Math.round(width - (await comparisonBox(page)).width)).toBe(narrower);
    await expect.poll(async () => Math.round(height - (await comparisonBox(page)).height)).toBe(lower);
  },
);

Then("the comparison is {int} pixels wide and {int} high", async ({ page }, width: number, height: number) => {
  await expect.poll(async () => Math.round((await comparisonBox(page)).width)).toBe(width);
  await expect.poll(async () => Math.round((await comparisonBox(page)).height)).toBe(height);
});

When("I undo what was {word} in the comparison", async ({ page }, kind: string) => {
  await comparison(page)
    .getByTestId("structure-undo")
    .and(page.locator(`[data-kind="${kind}"]`))
    .click();
});

When("I close the comparison with Escape", async ({ page }) => {
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
});

Then("the button {string} in the edit banner holds the keyboard's focus", async ({ page }, name: string) => {
  await expect(page.getByTestId("edit-banner").getByRole("button", { name })).toBeFocused();
});

/** FlexLayout's own document is a tree of nodes, each with a `type` the library knows. */
When("I put a {string} node into the structure's tree", async ({ page }, type: string) => {
  // Boundary cast: the text is the "flexlayout" page's, whose model is the library's document.
  const structure = JSON.parse(await structureOf(page)) as { model: { layout: { children: unknown[] } } };
  structure.model.layout.children.push({ type });
  await write(page, JSON.stringify(structure, null, 2));
});

When("I try to select the {string} layout engine", async ({ page }, engine: string) => {
  await chooseOption(page, "engine-select", engine);
});

When("I write {string} as the structure", async ({ page }, text: string) => {
  await write(page, text);
});

Then("the structure's problem says {string}", async ({ page }, words: string) => {
  await expect(page.getByTestId("page-structure-problem")).toContainText(words);
  await expect(editor(page)).toHaveAttribute("aria-invalid", "true");
});

/** The keys an editor undoes with, pressed in the text. */
When("I press the undo keys in the text", async ({ page }) => {
  await editor(page).click();
  await page.keyboard.press("ControlOrMeta+z");
});

/** The whole text as it is now, to compare with later: what came back is where it was, or it is not. */
const keptStructures = new WeakMap<Page, string>();

When("I keep the structure", async ({ page }) => {
  keptStructures.set(page, await structureOf(page));
});

Then("the structure is the one I kept", async ({ page }) => {
  expect(await structureOf(page)).toBe(keptStructures.get(page));
});

/* ------------------------------ the list beside the text ------------------------------ */

const list = (page: Page) => page.getByTestId("page-structure-list");
const row = (page: Page, id: string) => list(page).locator(`[data-testid="list-row"][data-cell="${id}"]`);

Then("the list beside the text calls the cell {string} {string}", async ({ page }, id: string, name: string) => {
  await expect(row(page, id).getByTestId("list-find")).toHaveText(name);
});

/** Its row stays, to show it again: the next one does not slide under the same press. */
When("I hide the cell {string} in the list", async ({ page }, id: string) => {
  await row(page, id).getByTestId("list-hide").click();
  await expect(row(page, id)).toHaveAttribute("data-hidden", "true");
});

When("I show the cell {string} again in the list", async ({ page }, id: string) => {
  await row(page, id).getByTestId("list-show").click();
  await expect(row(page, id)).toHaveAttribute("data-hidden", "false");
});

When("I find the cell {string} in the text", async ({ page }, id: string) => {
  await row(page, id).getByTestId("list-find").click();
});

/** Only the lines in sight are drawn: a line that is there to be seen was gone to. */
Then("the text shows the place of the cell {string}", async ({ page }, id: string) => {
  await expect(editor(page).getByText(`"id": "${id}"`)).toBeInViewport();
});

/** While the text itself is changed the list waits, and says why beside its locked buttons. */
Then("the list beside the text waits: {string}", async ({ page }, reason: string) => {
  await expect(list(page).getByTestId("page-structure-list-hint")).toContainText(reason);
  for (const button of await list(page).getByTestId("list-hide").all()) await expect(button).toBeDisabled();
});

Then("the list beside the text says {string}", async ({ page }, words: string) => {
  await expect(list(page).getByTestId("page-structure-list-hint")).toHaveText(words);
});

Then("the page cannot be saved", async ({ page }) => {
  await expect(page.getByTestId("page-save")).toBeDisabled();
});

Then("I am asked to discard what I changed in the text", async ({ page }) => {
  await expect(page.getByRole("dialog")).toContainText("Discard what you changed in the text?");
});

Then("I am asked to close the settings of {string}", async ({ page }, name: string) => {
  await expect(page.getByRole("dialog")).toContainText(`Close the settings of “${name}”?`);
});

When("I keep the settings", async ({ page }) => {
  await page.getByRole("dialog").getByRole("button", { name: "Keep editing" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
});

When("I close the settings", async ({ page }) => {
  await page.getByRole("dialog").getByRole("button", { name: "Close the settings" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
});

When("I discard the text", async ({ page }) => {
  await page.getByRole("dialog").getByRole("button", { name: "Discard the text" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
});
