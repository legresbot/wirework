/**
 * The css-grid engine (doc/ADR/0013-css-grid.md): a grid of slots, and the page laid out on it — widgets dragged onto a
 * slot, onto each other or onto a line between two rows, edges and corners pulled, areas drawn on empty slots, rows and columns
 * added, removed and sized at their heads; with the mouse, the keyboard and a finger.
 */
import { expect, type Page } from "@playwright/test";
import { createBdd } from "playwright-bdd";
import {
  bar,
  barButton,
  barName,
  becomePhone,
  dragTo,
  emptyArea,
  emptySlot,
  grip,
  gridCell,
  head,
  headMenu,
  holdOver,
  list,
  middleOf,
  ownGrid,
  plus,
  pointInSlot,
  pointOnLine,
  tap,
  touch,
  tray,
  type Axis,
} from "../support/css-grid";
import { settledBox } from "../support/grid";
import { live } from "../support/page";

const { Given, When, Then } = createBdd();

/* ---- the page as it is ---- */

Then("the grid has {int} row(s) and {int} column(s)", async ({ page }, rows: number, columns: number) => {
  await expect(ownGrid(page)).toHaveAttribute("data-rows", String(rows));
  await expect(ownGrid(page)).toHaveAttribute("data-columns", String(columns));
});

Then("the grid columns are sized {string}", async ({ page }, sizes: string) => {
  await expect(ownGrid(page)).toHaveAttribute("data-column-sizes", sizes);
});

Then("the grid rows are sized {string}", async ({ page }, sizes: string) => {
  await expect(ownGrid(page)).toHaveAttribute("data-row-sizes", sizes);
});

/** The rectangle of slots a cell fills, "rowStart-columnStart/rowEnd-columnEnd" counted from 1: "1-1/1-2". */
Then("the cell {string} fills the slots {string}", async ({ page }, id: string, span: string) => {
  await expect(gridCell(page, id)).toHaveAttribute("data-area", span);
});

/** Whoever reads a page has the grid alone. */
Then("there are no layout tools", async ({ page }) => {
  await expect(ownGrid(page)).toBeVisible();
  await expect(page.getByTestId("css-grid-toolbar")).toHaveCount(0);
  await expect(page.getByTestId("css-grid-handle")).toHaveCount(0);
});

Then("the row {int} is empty", async ({ page }, row: number) => {
  const columns = Number(await ownGrid(page).getAttribute("data-columns"));
  await expect(ownGrid(page).locator(`[data-testid="css-grid-ghost"][data-row="${row - 1}"]`)).toHaveCount(columns);
});

/* ---- a widget is moved ---- */

/** Dragged by its name in the bar, where a hand lands, until the pointer is over the slot. */
When(
  "I drag the cell {string} to the slot row {int} column {int}",
  async ({ page }, id: string, row: number, column: number) => {
    await dragTo(page, barName(page, id), () => pointInSlot(page, row, column));
  },
);

/** A drop onto another widget: the two swap places (a widget from the tray takes the place, the other goes to the tray). */
When("I drop the cell {string} onto the cell {string}", async ({ page }, id: string, target: string) => {
  await dragTo(page, barName(page, id), () => middleOf(gridCell(page, target)));
});

/** A drop on the line between two rows: a row of its own there. */
When("I drag the cell {string} to the line below row {int}", async ({ page }, id: string, row: number) => {
  await dragTo(page, barName(page, id), () => pointOnLine(page, row, 1));
});

/** The TRAY under the grid: where a widget with no slot waits, and where one is dropped to take it off the grid. */
When("I drag the cell {string} off the grid", async ({ page }, id: string) => {
  await dragTo(page, barName(page, id), () => middleOf(tray(page)));
});

Then("the cell {string} waits off the grid", async ({ page }, id: string) => {
  await expect(tray(page).locator(`[data-testid="css-grid-tag"][data-cell="${id}"]`)).toBeVisible();
  await expect(gridCell(page, id)).not.toHaveAttribute("data-area");
});

Then("{int} widget(s) wait(s) off the grid", async ({ page }, count: number) => {
  await expect(tray(page)).toHaveAttribute("data-count", String(count));
  await expect(page.getByTestId("css-grid-unassigned")).toBeVisible();
});

Then("every widget of the grid has a slot", async ({ page }) => {
  await expect(tray(page)).toHaveAttribute("data-count", "0");
  await expect(page.getByTestId("css-grid-unassigned")).toHaveCount(0);
});

/* ---- a drag that is not over yet ---- */

When("I hold the cell {string} over the cell {string}", async ({ page }, id: string, target: string) => {
  await holdOver(page, barName(page, id), () => middleOf(gridCell(page, target)));
});

/** The wheel turns while the mouse holds on and does not move. */
When("I turn the wheel by {int} pixels", async ({ page }, by: number) => {
  const before = await page.evaluate(() => window.scrollY);
  await page.mouse.wheel(0, by);
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(before + by);
});

/** What letting go would do, said beside the pointer before it is done. */
Then("the pointer says {string}", async ({ page }, words: string) => {
  await expect(page.getByTestId("css-grid-says")).toContainText(words);
});

Then("nothing is dragged any more", async ({ page }) => {
  await expect(page.getByTestId("css-grid-says")).toHaveCount(0);
  await expect(page.getByTestId("css-grid-drop")).toHaveCount(0);
});

When("I let go of the mouse", async ({ page }) => {
  await page.mouse.up();
});

/* ---- its size ---- */

/** Each edge, and where in a slot it is pulled to: its own side of it, whether the cell grows up to there or shrinks. */
const EDGES: Readonly<Record<string, readonly [side: string, across: number, down: number]>> = {
  top: ["n", 0.5, 0.05],
  right: ["e", 0.95, 0.5],
  bottom: ["s", 0.5, 0.95],
  left: ["w", 0.05, 0.5],
};

/** One EDGE of the cell pulled to a slot: the cell takes the slots it is pulled over — from whoever held them — or lets go of the ones it leaves. */
When(
  "I pull the {word} edge of the cell {string} to the slot row {int} column {int}",
  async ({ page }, edge: string, id: string, row: number, column: number) => {
    const pull = EDGES[edge];
    if (pull === undefined) throw new Error(`no such edge: ${edge} (top, right, bottom, left)`);
    const [side, across, down] = pull;
    await dragTo(page, grip(page, id, side), () => pointInSlot(page, row, column, across, down));
  },
);

/** The CORNER pulled so far: how wide the cell's column and how tall its row is. The cell keeps its slots. */
async function pullCorner(page: Page, id: string, right: number, down: number): Promise<void> {
  const corner = grip(page, id, "se");
  await dragTo(page, corner, async () => {
    const { x, y } = await middleOf(corner);
    return { x: x + right, y: y + down };
  });
}

When(
  "I pull the corner of the cell {string} a third of its width to the right and {int} pixels down",
  async ({ page }, id: string, down: number) => {
    await pullCorner(page, id, (await settledBox(gridCell(page, id))).width / 3, down);
  },
);

When(
  "I pull the corner of the cell {string} {int} pixels to the left and {int} pixels down",
  async ({ page }, id: string, left: number, down: number) => {
    await pullCorner(page, id, -left, down);
  },
);

/* ---- areas ---- */

When(
  "I draw an area from the slot row {int} column {int} to the slot row {int} column {int}",
  async ({ page }, row: number, column: number, toRow: number, toColumn: number) => {
    await dragTo(page, emptySlot(page, row, column), () => pointInSlot(page, toRow, toColumn));
  },
);

Then("the empty area {int} fills the slots {string}", async ({ page }, number: number, span: string) => {
  await expect(emptyArea(page, number)).toHaveAttribute("data-area", span);
});

Then("there is no empty area", async ({ page }) => {
  await expect(ownGrid(page)).toBeVisible();
  await expect(page.getByTestId("css-grid-area")).toHaveCount(0);
});

When("I press the slot row {int} column {int}", async ({ page }, row: number, column: number) => {
  await emptySlot(page, row, column).click();
});

/** What can go there, by the words each widget shows. */
Then("the list offers the widgets {string}", async ({ page }, names: string) => {
  await expect(list(page).getByTestId("css-grid-pick")).toHaveText(names.split(", "));
});

When("I choose {string} from the list", async ({ page }, name: string) => {
  await list(page).getByRole("button", { name, exact: true }).click();
  await expect(list(page)).toHaveCount(0);
});

When("I close the list with Escape", async ({ page }) => {
  await expect(list(page)).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(list(page)).toHaveCount(0);
});

When("I ask what can go into the empty area {int}", async ({ page }, number: number) => {
  await emptyArea(page, number).getByTestId("css-grid-choose").click();
});

/* ---- rows and columns ---- */

/** The last "+": after everything there is. */
async function addLast(page: Page, axis: Axis): Promise<void> {
  const count = Number(await ownGrid(page).getAttribute(axis === "row" ? "data-rows" : "data-columns"));
  await plus(page, axis, count).click();
}

When("I add a column", async ({ page }) => {
  await addLast(page, "column");
});

When("I add a row", async ({ page }) => {
  await addLast(page, "row");
});

When("I add a row below row {int}", async ({ page }, row: number) => {
  await plus(page, "row", row).click();
});

/** Not behind what else stays at the window's top: what is seen in the middle of each number is the number itself. */
Then("the numbers of the columns are in sight", async ({ page }) => {
  const heads = ownGrid(page).locator('[data-testid^="css-grid-head-column"]');
  await expect(heads.first()).toBeVisible();
  const seen = () =>
    heads.evaluateAll((all) =>
      all.every((head) => {
        const { left, top, width, height } = head.getBoundingClientRect();
        return head.contains(document.elementFromPoint(left + width / 2, top + height / 2));
      }),
    );
  await expect.poll(seen).toBe(true);
});

/** The menu a press on the number opens; Escape closes it and leaves the page as the menu has made it. */
async function inMenu(page: Page, axis: Axis, number: number, work: () => Promise<void>): Promise<void> {
  await head(page, axis, number).click();
  await expect(headMenu(page)).toBeVisible();
  await work();
  await page.keyboard.press("Escape");
  await expect(headMenu(page)).toHaveCount(0);
}

When("I remove row {int}", async ({ page }, row: number) => {
  await head(page, "row", row).click();
  await headMenu(page).getByTestId("css-grid-remove-row").click();
});

Then("the row {int} cannot be removed, for {string} is only there", async ({ page }, row: number, name: string) => {
  await inMenu(page, "row", row, async () => {
    await expect(headMenu(page).getByTestId("css-grid-remove-row")).toBeDisabled();
    await expect(headMenu(page)).toContainText(`Only here: ${name}.`);
  });
});

/** The kind first, then its unit, then the number, which Enter takes: each is a change of its own. */
When("I set column {int} to {int} {string}", async ({ page }, column: number, size: number, unit: string) => {
  await inMenu(page, "column", column, async () => {
    const menu = headMenu(page);
    await menu.getByTestId(unit === "fr" ? "css-grid-size-flexible" : "css-grid-size-fixed").check();
    if (unit !== "fr") await menu.getByTestId("css-grid-size-unit").selectOption(unit);
    await menu.getByTestId("css-grid-size-number").fill(String(size));
    await menu.getByTestId("css-grid-size-number").press("Enter");
  });
});

async function setRow(page: Page, row: number, kind: "least" | "fixed", height: number): Promise<void> {
  await inMenu(page, "row", row, async () => {
    await headMenu(page).getByTestId(`css-grid-size-${kind}`).check();
    await headMenu(page).getByTestId("css-grid-size-number").fill(String(height));
    await headMenu(page).getByTestId("css-grid-size-number").press("Enter");
  });
}

When("I set row {int} to at least {int} pixels", async ({ page }, row: number, height: number) => {
  await setRow(page, row, "least", height);
});

When("I set row {int} to {int} pixels", async ({ page }, row: number, height: number) => {
  await setRow(page, row, "fixed", height);
});

/** What a size means, in the menu's own words: "2 of 3 parts: twice as wide as column 1". */
Then("the menu of column {int} says {string}", async ({ page }, column: number, words: string) => {
  await inMenu(page, "column", column, async () => {
    await expect(headMenu(page).getByTestId("css-grid-size-means")).toContainText(words);
  });
});

/* ---- a picture the browser would not take ---- */

Then("the grid says {string}", async ({ page }, words: string) => {
  await expect(page.getByTestId("css-grid-fault")).toContainText(words);
});

When("I have the grid put it right with {string}", async ({ page }, words: string) => {
  await page.getByTestId("css-grid-fault").getByRole("button", { name: words }).click();
});

/* ---- without dragging: the box of a widget, the keyboard, a finger ---- */

/** The box behind the three dots of a widget's bar. */
When("I choose {string} from the box of the cell {string}", async ({ page }, words: string, id: string) => {
  await bar(page, id).getByTestId("css-grid-more").click();
  await page.getByTestId("css-grid-box").and(page.locator("[data-open]")).getByRole("button", { name: words }).click();
});

When("I pick up the cell {string} with the keyboard", async ({ page }, id: string) => {
  await barButton(page, id).focus();
  await page.keyboard.press("Enter");
  await expect(page.getByTestId("css-grid-panel")).toBeVisible();
});

/** "ArrowUp, ArrowUp, Enter" */
When("I press the keys {string}", async ({ page }, keys: string) => {
  for (const key of keys.split(", ")) await page.keyboard.press(key);
});

/** The live region: the only way the page speaks to whoever does not see it. */
Then("it is read out: {string}", async ({ page }, words: string) => {
  await expect(page.getByTestId("css-grid-said")).toHaveText(words);
});

Then("the bar of the cell {string} holds the keyboard's focus", async ({ page }, id: string) => {
  await expect(barButton(page, id)).toBeFocused();
});

When("I press {string} in the panel", async ({ page }, words: string) => {
  await page.getByTestId("css-grid-panel").getByRole("button", { name: words, exact: true }).click();
});

/** A phone, turned upright: narrow, and whatever points at it is a finger. The demo's menu is put away first. */
Given("I hold the page on a phone", async ({ page }) => {
  await becomePhone(page);
  await live(page).evaluate((element) => element.scrollIntoView({ block: "start" }));
});

Then("the widgets are shown by their names alone", async ({ page }) => {
  await expect(page.getByTestId("css-grid-look-names")).toHaveAttribute("aria-pressed", "true");
  await expect(live(page).getByTestId("css-grid-handle").first()).toBeVisible();
  await expect(live(page).getByTestId("cell").filter({ visible: true })).toHaveCount(0);
});

When("I tap the cell {string}", async ({ page }, id: string) => {
  await tap(page, bar(page, id));
});

When("I tap {string} in the panel", async ({ page }, words: string) => {
  await tap(page, page.getByTestId("css-grid-panel").getByRole("button", { name: words, exact: true }));
});

When("I drag the cell {string} by its grip onto the cell {string}", async ({ page }, id: string, target: string) => {
  await bar(page, id).evaluate((element) => element.scrollIntoView({ block: "center" }));
  await touch(page, [await middleOf(bar(page, id).locator(".ww-css-grid-grip")), await middleOf(bar(page, target))]);
});

When("I tap {string} above the grid", async ({ page }, words: string) => {
  await tap(page, page.getByTestId("css-grid-toolbar").getByRole("button", { name: words, exact: true }));
});

/** Where a mouse has the edge between the two: a finger is wider than that and has none there, so the page scrolls. */
When(
  "I scroll the page with a finger from the edge between the cells {string} and {string}",
  async ({ page }, above: string, below: string) => {
    await bar(page, below).evaluate((element) => element.scrollIntoView({ block: "center" }));
    const { y, height } = await settledBox(gridCell(page, above));
    const { x } = await middleOf(bar(page, below));
    const before = await page.evaluate(() => window.scrollY);
    await touch(page, [
      { x, y: y + height + 2 },
      { x, y: y + height + 150 },
    ]);
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeLessThan(before - 50);
  },
);
