/**
 * The customize bar's own behaviour (doc/ADR/0026-customization-ux.md): what the edit banner says, the questions
 * asked before anything is lost, the dialogs' words, the reasons under a locked action, the files a view leaves as.
 * The steps that only USE the bar — choose a view, save it, edit for a role — are in views.steps.ts and roles.steps.ts.
 */
import { expect, type Page } from "@playwright/test";
import { createBdd } from "playwright-bdd";
import { chooseOption } from "../support/antd";
import { samplePeople, type DemoRole } from "@wirework/view-data-models-examples";
import {
  audienceLine,
  closeAudiences,
  keptPage,
  lockedAction,
  openAdminSubmenu,
  openAudiences,
  pageAction,
  viewAction,
} from "../support/customize";
import { cutOffButtons } from "../support/cut-off";
import { menuItem, popupMenuItems } from "../support/menu";

const { When, Then } = createBdd();

/* ------------------------------- the banner ------------------------------- */

Then("the edit banner says {string}", async ({ page }, text: string) => {
  await expect(page.getByTestId("edit-banner")).toContainText(text);
});

Then("the edit banner counts no changes", async ({ page }) => {
  await expect(page.getByTestId("pending-changes")).toHaveText("No changes yet.");
});

/**
 * Some changes unsaved — how many is another step's ("the edit banner counts 2 changes"). While the page is shown as
 * text the banner says no number: what differs in the text is counted there.
 */
Then("the edit banner counts unsaved changes", async ({ page }) => {
  await expect(page.getByTestId("pending-changes")).toHaveText(/^(\d+ changes?|Changes), not saved yet\.$/);
});

Then("the edit banner reads {string}", async ({ page }, words: string) => {
  await expect(page.getByTestId("pending-changes")).toHaveText(words);
});

/** One press is one change, whatever the engine made of it. */
Then("the edit banner counts {int} change(s)", async ({ page }, count: number) => {
  await expect(page.getByTestId("pending-changes")).toHaveText(
    `${count} change${count === 1 ? "" : "s"}, not saved yet.`,
  );
});

/** The theme's ground for something to know, and the one for something to mind. */
const BANNER_COLOURS: Record<string, string> = { blue: "rgb(230, 244, 255)", yellow: "rgb(255, 251, 230)" };

/** A change of anybody else's page has another colour than one of my own. */
Then(/^the edit banner is (blue|yellow)$/, async ({ page }, colour: string) => {
  await expect(page.getByTestId("edit-banner")).toHaveCSS("background-color", BANNER_COLOURS[colour] ?? "");
});

Then("the save button reads {string}", async ({ page }, label: string) => {
  await expect(page.getByTestId("page-save")).toHaveText(label);
});

/** Locked while changes wait, with the reason in sight — the text a screen reader reads as the button's description. */
Then("saving the page is locked: {string}", async ({ page }, reason: string) => {
  const save = page.getByTestId("page-save");
  await expect(save).toBeDisabled();
  await expect(page.getByTestId("save-lock-reason")).toBeVisible();
  await expect(save).toHaveAccessibleDescription(new RegExp(reason));
});

Then("there is no edit banner", async ({ page }) => {
  await expect(page.getByTestId("edit-banner")).toHaveCount(0);
});

/** Discard, pressed — what follows (a question, or the edit ended) is for the next step to say. */
When("I press Discard in the edit banner", async ({ page }) => {
  await page.getByTestId("page-cancel").click();
});

/* ------------------------- asked before anything is lost ------------------------- */

const discardQuestion = (page: Page) => page.getByRole("dialog").filter({ hasText: "unsaved change" });

/** Asked, with the number the banner says: "Discard 2 unsaved changes?" — of a text, "Discard unsaved changes?". */
Then("I am asked to discard the unsaved changes", async ({ page }) => {
  const said = (await page.getByTestId("pending-changes").textContent()) ?? "";
  expect(said).toMatch(/, not saved yet\.$/);
  const count = Number.parseInt(said, 10);
  await expect(discardQuestion(page)).toContainText(
    Number.isNaN(count) ? "Discard unsaved changes?" : `Discard ${count} unsaved change${count === 1 ? "" : "s"}?`,
  );
});

When("I keep editing", async ({ page }) => {
  await discardQuestion(page).getByRole("button", { name: "Keep editing" }).click();
  await expect(discardQuestion(page)).toHaveCount(0);
});

When("I discard the changes", async ({ page }) => {
  await discardQuestion(page).getByRole("button", { name: "Discard changes" }).click();
  await expect(discardQuestion(page)).toHaveCount(0);
});

/* ------------------------- whose page is changed ------------------------- */

/** Behind the arrow of the button: a change for somebody else, begun at once. */
When("I customize for {string}", async ({ page }, label: string) => {
  await openAudiences(page);
  await audienceLine(page, label).click();
  await expect(page.getByTestId("edit-banner")).toBeVisible();
});

/** What an audience means, in the line under it in the list. */
Then("customizing for {string} is explained as {string}", async ({ page }, label: string, hint: string) => {
  await openAudiences(page);
  await expect(audienceLine(page, label)).toContainText(hint);
  await closeAudiences(page);
});

/** Whose page is changed was chosen when the edit began: it says so, and nothing on it leads to another page's. */
Then("the page cannot be switched to another view or audience", async ({ page }) => {
  await expect(page.getByTestId("edit-banner")).toBeVisible();
  for (const testId of ["page-view-select", "page-mine", "page-original", "edit-audience"]) {
    await expect(page.getByTestId(testId)).toHaveCount(0);
  }
  await page.getByTestId("view-actions").click();
  await expect(page.getByTestId("view-save-as")).toBeVisible();
  await expect(page.getByTestId("page-see-as")).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(page.getByTestId("view-save-as")).toBeHidden();
});

/** Somebody who may not edit: the button is there, locked, and there is nobody else to customize for. */
Then("nobody else can be customized for", async ({ page }) => {
  await expect(page.getByTestId("page-edit")).toBeDisabled();
  await expect(page.getByTestId("edit-audience")).toHaveCount(0);
});

/** What stands before the version's name — or, for everyone's page, alone: "Showing", "The admin role sees". */
Then("the bar says {string}", async ({ page }, sentence: string) => {
  await expect(page.getByTestId("page-views")).toContainText(sentence);
});

/* ------------------------- the original page ------------------------- */

const originalQuestion = (page: Page) => page.getByRole("dialog").filter({ hasText: "Go back to the original page?" });

When("I press {string} in the bar", async ({ page }, words: string) => {
  await page.getByTestId("layout-toolbar").getByRole("button", { name: words }).click();
});

Then("the way back to the original is not offered", async ({ page }) => {
  await expect(page.getByTestId("page-views")).toBeVisible();
  await expect(page.getByTestId("page-original")).toHaveCount(0);
  await expect(page.getByTestId("page-delete-refused")).toHaveCount(0);
});

Then("I am asked whether to go back to the original, and told {string}", async ({ page }, sentence: string) => {
  await expect(originalQuestion(page)).toContainText(sentence);
});

When("I go back to the original", async ({ page }) => {
  await originalQuestion(page).getByRole("button", { name: "Back to the original" }).click();
  await expect(originalQuestion(page)).toHaveCount(0);
});

When("I keep my version", async ({ page }) => {
  await originalQuestion(page).getByRole("button", { name: "Keep my version" }).click();
  await expect(originalQuestion(page)).toHaveCount(0);
});

/** The same way out on a page whose own part is good: nothing of it goes, so it is no way "back". */
const refusedQuestion = (page: Page) => page.getByRole("dialog").filter({ hasText: "Delete what cannot be used?" });

Then("I am asked whether to delete what cannot be used, and told {string}", async ({ page }, sentence: string) => {
  await expect(refusedQuestion(page)).toContainText(sentence);
});

When("I delete what cannot be used", async ({ page }) => {
  await refusedQuestion(page).getByRole("button", { name: "Delete what cannot be used" }).click();
  await expect(refusedQuestion(page)).toHaveCount(0);
  await expect(page.getByTestId("page-delete-refused")).toHaveCount(0);
});

/* ------------------------- Undo, Redo and the hidden widgets ------------------------- */

When("I press Undo", async ({ page }) => {
  await page.getByTestId("page-undo").click();
});

When("I press Redo", async ({ page }) => {
  await page.getByTestId("page-redo").click();
});

Then("there is nothing to undo", async ({ page }) => {
  await expect(page.getByTestId("page-undo")).toBeDisabled();
});

/** "Hidden (1)" in the strip: a widget taken out of this layout, brought back by its name. */
When("I show the hidden widget {string} again", async ({ page }, id: string) => {
  await page.getByTestId("page-hidden").click();
  await page
    .getByRole("menuitem")
    .filter({ has: page.locator(`[data-testid="hidden-widget"][data-cell="${id}"]`) })
    .click();
});

Then("no widget is hidden", async ({ page }) => {
  await expect(page.getByTestId("page-hidden")).toHaveText("Hidden (0)");
  await expect(page.getByTestId("page-hidden")).toBeDisabled();
});

/** A widget that came back is brought into sight and marked, wherever its engine put it. */
Then("the cell {string} is marked as the one that came", async ({ page }, id: string) => {
  // The engine's own element for the cell — or, in a tab that is not the open one, the tools in the tab.
  const arrived = page.locator(
    `[data-arrived="true"][data-cell="${id}"], [data-arrived="true"]:has([data-cell="${id}"])`,
  );
  await expect(arrived).toHaveCount(1);
  await expect(arrived).toBeInViewport();
});

/* ------------------------- a widget's own tools ------------------------- */

const removeButtons = (page: Page) => page.getByTestId("page").getByTestId("cell-remove");

/** A widget goes by the words it shows — for a screen reader too, which hears of which widget each button is. */
Then("the tools of the cell {string} name it {string}", async ({ page }, id: string, name: string) => {
  const remove = removeButtons(page).and(page.locator(`[data-cell="${id}"]`));
  await expect(remove).toHaveAccessibleName(new RegExp(`^(Hide|Remove): ${name}$`));
});

/** By the names their buttons give them: a widget in a tab that is not the open one is on the page too. */
Then("the widgets on the page are {string}", async ({ page }, names: string) => {
  const hide = removeButtons(page);
  const shown = () =>
    hide.evaluateAll((buttons) =>
      buttons.map((button) => (button.getAttribute("aria-label") ?? "").replace(/^(Hide|Remove): /, "")).sort(),
    );
  await expect.poll(shown).toEqual(names.split(", ").sort());
});

When("I hide the cell {string} with the keyboard", async ({ page }, id: string) => {
  const hide = removeButtons(page).and(page.locator(`[data-cell="${id}"]`));
  await hide.focus();
  await hide.press("Enter");
  await expect(hide).toHaveCount(0);
});

/** The button pressed went with its widget: the focus is on the next one's, never back at the top of the page. */
Then("the button that hides another widget holds the keyboard's focus", async ({ page }) => {
  await expect(removeButtons(page).and(page.locator(":focus"))).toHaveCount(1);
});

Then("every widget of the page has a button that hides it", async ({ page }) => {
  // The page's own cells: a card's are the card's, and are changed inside it.
  const cells = page
    .getByTestId("page")
    .locator('xpath=.//*[@data-testid="grid-item" and not(ancestor::*[@data-testid="layout"])]');
  await expect(cells.first()).toBeVisible();
  await expect(removeButtons(page)).toHaveCount(await cells.count());
});

/** What the strip's hint says must be true of the narrowest widget too: a name to read, wide enough to take hold of. */
Then("every widget of the page shows the name it is dragged by", async ({ page }) => {
  const names = page.getByTestId("page").getByTestId("grid-handle-label");
  await expect(names.first()).toBeVisible();
  const missing = () =>
    names.evaluateAll((labels) =>
      labels
        .filter((label) => {
          const { bottom, width } = label.getBoundingClientRect();
          const line = bottom - parseFloat(getComputedStyle(label).paddingBottom);
          const item = label.closest('[data-testid="grid-item"]')?.getBoundingClientRect();
          return width <= 50 || item === undefined || line > item.bottom + 1;
        })
        .map((label) => label.textContent),
    );
  await expect.poll(missing).toEqual([]);
});

Then("{int} widgets of the page have a button that hides them", async ({ page }, count: number) => {
  await expect(removeButtons(page)).toHaveCount(count);
});

/** Polled: the layout follows the window a moment later, and a grid moves its items there. */
Then("no button of the bar or the page is cut off", async ({ page }) => {
  await expect.poll(() => cutOffButtons(page)).toEqual([]);
});

/** The strip's hint names the corner, so it shows without a mouse over the widget — and a press on a button is the button's. */
Then("every widget of the page shows the corner it is resized by, beside its buttons", async ({ page }) => {
  const names = page.getByTestId("page").getByTestId("grid-handle-label");
  const corners = page.locator(".ww-grid-item:has(> .ww-grid-handle) > .react-resizable-handle");
  await expect(corners).toHaveCount(await names.count());
  const wrong = () =>
    corners.evaluateAll((all) =>
      all.flatMap((corner) => {
        const { left, top } = corner.getBoundingClientRect();
        const under = [...(corner.parentElement?.querySelectorAll(".ww-cell-action") ?? [])].filter((button) => {
          const { right, bottom, height } = button.getBoundingClientRect();
          return right > left + 1 && bottom > top + height / 4;
        });
        const hidden = getComputedStyle(corner).opacity === "1" ? [] : ["no corner"];
        return [...hidden, ...under.map((button) => button.getAttribute("aria-label"))];
      }),
    );
  await expect.poll(wrong).toEqual([]);
});

/**
 * By the last line of its name, where the next thing may be a button: a finger is some 16 pixels wide, and the browser
 * gives what it touches to the nearest element that answers a press.
 */
When("I drag the widget {string} down by its name with a finger", async ({ page }, id: string) => {
  const name = page.locator(`[data-testid="grid-item"][data-cell="${id}"]`).getByTestId("grid-handle-label");
  await name.scrollIntoViewIfNeeded();
  const box = await name.boundingBox();
  if (box === null) throw new Error(`The widget "${id}" shows no name`);
  const client = await page.context().newCDPSession(page);
  const [x, start] = [box.x + 15, box.y + 18];
  const touch = (type: "touchStart" | "touchMove", y: number) =>
    client.send("Input.dispatchTouchEvent", { type, touchPoints: [{ x, y, radiusX: 8, radiusY: 8 }] });
  await touch("touchStart", start);
  for (let step = 1; step <= 8; step += 1) await touch("touchMove", start + step * 10);
  await client.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await client.detach();
});

/* ------------------------- a step that saves on its way ------------------------- */

const saveQuestion = (page: Page) => page.getByRole("dialog").filter({ hasText: "Save what you changed" });

Then("I am asked to save what I changed first", async ({ page }) => {
  await expect(saveQuestion(page)).toBeVisible();
});

When("I keep editing instead", async ({ page }) => {
  await saveQuestion(page).getByRole("button", { name: "Keep editing" }).click();
  await expect(saveQuestion(page)).toHaveCount(0);
});

When("I save and go on", async ({ page }) => {
  await saveQuestion(page)
    .getByRole("button", { name: /^Save for/ })
    .click();
  await expect(saveQuestion(page)).toHaveCount(0);
});

/* ------------------------------- the dialogs ------------------------------- */

When("I start deleting the view", async ({ page }) => {
  await viewAction(page, "view-delete");
});

const deleteDialog = (page: Page) => page.getByRole("dialog").filter({ hasText: "Delete the version" });

Then("the delete dialog names {string} and says it cannot be undone", async ({ page }, name: string) => {
  await expect(deleteDialog(page)).toContainText(`Delete the version “${name}”?`);
  await expect(deleteDialog(page)).toContainText("cannot be undone");
});

When("I keep the view", async ({ page }) => {
  await deleteDialog(page).getByRole("button", { name: "Keep it" }).click();
  await expect(deleteDialog(page)).toHaveCount(0);
});

When("I start saving the view as a new one", async ({ page }) => {
  await viewAction(page, "view-save-as");
  await expect(page.getByTestId("page-view-panel")).toHaveAttribute("data-panel", "save-as");
});

/* The arrow beside Save: there from the start of an edit, and of use once something was changed. */

const waysToSave = (page: Page) => page.getByTestId("save-others");

Then("there is no other way to save yet", async ({ page }) => {
  await expect(page.getByTestId("page-save")).toHaveText("Done");
  await expect(waysToSave(page)).toBeDisabled();
});

When("I choose {string} behind the arrow beside Save", async ({ page }, words: string) => {
  await waysToSave(page).click();
  await page
    .getByRole("menuitem")
    .filter({ has: page.getByTestId("save-as-new"), hasText: words })
    .click();
});

Then("{string} behind the arrow beside Save is locked: {string}", async ({ page }, words: string, reason: string) => {
  await waysToSave(page).click();
  const line = page.getByRole("menuitem").filter({ has: page.getByTestId("save-as-new"), hasText: words });
  await expect(line).toHaveAttribute("aria-disabled", "true");
  await expect(page.getByTestId("save-as-new-reason")).toHaveText(reason);
  await page.keyboard.press("Escape");
  await expect(line).toBeHidden();
});

Then("the arrow beside Save holds the keyboard's focus", async ({ page }) => {
  await expect(waysToSave(page)).toBeFocused();
});

Then("the dialog says the new view is saved for {string}", async ({ page }, audience: string) => {
  await expect(page.getByTestId("view-audience")).toHaveText(`Saved for: ${audience}`);
});

/** The name the dialog offers: what the shown view is called on screen, with "copy" — focused, to be typed over. */
Then("the name offered is {string}", async ({ page }, name: string) => {
  await expect(page.getByTestId("view-name")).toHaveValue(name);
  await expect(page.getByTestId("view-name")).toBeFocused();
});

Then("the view name field is marked invalid", async ({ page }) => {
  await expect(page.getByTestId("view-name")).toHaveAttribute("aria-invalid", "true");
});

const downloadedView = new WeakMap<Page, { name: string; text: string }>();

When("I download the shared view", async ({ page }) => {
  const waiting = page.waitForEvent("download");
  await page.getByTestId("view-download").click();
  const download = await waiting;
  const chunks: Buffer[] = [];
  // Boundary cast: a Readable yields `any`; a download's stream yields bytes.
  for await (const chunk of await download.createReadStream()) chunks.push(chunk as Buffer);
  downloadedView.set(page, { name: download.suggestedFilename(), text: Buffer.concat(chunks).toString("utf8") });
});

Then(
  "the downloaded view file is {string} and holds the view {string}",
  async ({ page }, fileName: string, view: string) => {
    const file = downloadedView.get(page);
    expect(file?.name).toBe(fileName);
    expect(JSON.parse(file?.text ?? "")).toMatchObject({ kind: "wirework-page-view", name: view });
  },
);

Then("the import button reads {string}", async ({ page }, label: string) => {
  await expect(page.getByTestId("page-import-apply")).toHaveText(label);
});

/** Which version is changed — and, when saving makes a new one, what it begins with. */
Then("the edit banner says of the version {string}", async ({ page }, words: string) => {
  await expect(page.getByTestId("edit-banner-note")).toHaveText(words);
});

/* ------------------------- the keyboard's place ------------------------- */

Then("the edit banner holds the keyboard's focus", async ({ page }) => {
  await expect(page.getByTestId("edit-banner")).toBeFocused();
});

Then("the button to customize holds the keyboard's focus", async ({ page }) => {
  await expect(page.getByTestId("page-edit")).toBeFocused();
});

When("I type the name {string} and press Enter", async ({ page }, name: string) => {
  await page.getByTestId("view-name").fill(name);
  await page.getByTestId("view-name").press("Enter");
});

When("I press Escape in the import dialog", async ({ page }) => {
  await expect(page.getByTestId("page-view-panel")).toHaveAttribute("data-panel", "import");
  await page.getByTestId("view-name").press("Escape");
});

When("I press Escape in the dialog", async ({ page }) => {
  await page.getByTestId("view-name").press("Escape");
});

/* ------------------------- what ends an edit from outside ------------------------- */

/** An item of the application's menu pressed — the page left, unless something asks first. */
When("I press {string} in the menu", async ({ page }, key: string) => {
  await menuItem(page, key).click();
});

/** "Sign in as" chosen, with no answer given to whatever is asked. */
When("I try to sign in as {string}", async ({ page }, person: string) => {
  const who = samplePeople[person as DemoRole]; // The boundary: the scenario names one of the demo's people.
  if (who === undefined) throw new Error(`Unknown person "${person}"`);
  await chooseOption(page, "sign-in-as", who.name, "prefix");
});

When("I start importing a view", async ({ page }) => {
  await viewAction(page, "view-import");
});

Then("the delete dialog says the unsaved changes are discarded too", async ({ page }) => {
  await expect(deleteDialog(page)).toContainText(/the \d+ unsaved changes? of your open edit (is|are) discarded/);
});

/* --------------------------- importing a page file --------------------------- */

When("I open the import dialog", async ({ page }) => {
  await pageAction(page, "page-import-open");
  await expect(page.getByTestId("page-import-panel")).toBeVisible();
});

When("I paste the kept page into the import dialog", async ({ page }) => {
  await page.getByTestId("page-import-json").fill(await keptPage(page));
});

Then("the import button is not offered yet", async ({ page }) => {
  await expect(page.getByTestId("page-import-apply")).toBeDisabled();
  await expect(page.getByTestId("page-import-summary")).toHaveCount(0);
});

Then("the import button is offered as a destructive action", async ({ page }) => {
  await expect(page.getByTestId("page-import-apply")).toBeEnabled();
  await expect(page.getByTestId("page-import-apply")).toHaveClass(/ant-btn-dangerous/);
});

/* ---------------------------- a reason for a lock ---------------------------- */

const VIEW_ACTIONS: Record<string, string> = {
  "Save as": "view-save-as",
  Rename: "view-rename",
  Share: "view-share",
  Import: "view-import",
  Delete: "view-delete",
};

Then("the view action {string} is locked: {string}", async ({ page }, action: string, reason: string) => {
  const testId = VIEW_ACTIONS[action];
  if (testId === undefined)
    throw new Error(`No view action "${action}" (actions: ${Object.keys(VIEW_ACTIONS).join(", ")})`);
  await lockedAction(page, "view", testId, new RegExp(reason));
});

/* ------------------------------ the one menu ------------------------------ */

/** The menu's button is three dots and no word; what it is called is for a screen reader. */
Then("the actions of the view are behind three dots, named {string}", async ({ page }, name: string) => {
  const button = page.getByTestId("view-actions");
  await expect(button).toHaveText("");
  await expect(button).toHaveAccessibleName(name);
  await expect(page.getByTestId("page-actions")).toHaveCount(0);
});

/** Not an administrator: the menu holds what is done with a view, and nothing of the page under it. */
Then("the actions of the view have no {string} submenu", async ({ page }, submenu: string) => {
  await page.getByTestId("view-actions").click();
  const open = page.getByRole("menuitem").filter({ has: page.getByTestId("view-save-as") });
  await expect(open).toBeVisible();
  await expect(page.getByTestId("view-admin")).toHaveCount(0);
  // (Every line of a menu that popped up — the application's own menu beside the page is not one.)
  await expect(popupMenuItems(page, submenu)).toHaveCount(0);
  await expect(page.getByTestId("page-export-open")).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(open).toBeHidden();
});

/** What is done with the page itself is one level down: the submenu's own lines, read while it is open. */
Then("the {string} submenu of the actions offers {string}", async ({ page }, submenu: string, labels: string) => {
  const title = page.getByRole("menuitem").filter({ has: page.getByTestId("view-admin") });
  await openAdminSubmenu(page, async () => {
    await expect(title).toHaveText(submenu, { timeout: 2000 });
    for (const label of labels.split(", ")) {
      await expect(page.getByRole("menuitem").filter({ hasText: label })).toBeVisible({ timeout: 2000 });
    }
  });
  await page.keyboard.press("Escape");
  await expect(title).toBeHidden();
});
