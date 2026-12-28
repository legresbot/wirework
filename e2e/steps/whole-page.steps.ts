/**
 * The WHOLE PAGE as text (doc/ADR/0033-page-structure-as-text.md): the switch above the text, each widget found by the
 * name it has on the page, what is said about where the caret is, and what is written there. The layout alone is
 * structure.steps.ts; the two are one text field and one edit.
 */
import { expect, type Page } from "@playwright/test";
import { createBdd } from "playwright-bdd";

const { When, Then } = createBdd();

const editor = (page: Page) => page.getByTestId("page-structure-text");
const choice = (page: Page, name: string) => page.getByTestId("structure-view").getByRole("radio", { name });

/** The switch's buttons lie over the radios they stand for: pressed by their words, as a person does. */
async function show(page: Page, name: "Layout" | "Whole page"): Promise<void> {
  await page.getByTestId("structure-view").getByText(name, { exact: true }).click();
}

/** Found with the panel above the text, `times` places on: what was found is selected, and the keyboard is in the text. */
async function find(page: Page, words: string, times = 1): Promise<void> {
  await page.getByTestId("structure-find-open").click();
  const field = page.getByRole("textbox", { name: "Find" });
  await field.fill(words);
  for (let time = 0; time < times; time += 1) await field.press("Enter");
  await field.press("Escape");
  await expect(field).toHaveCount(0);
}

When("I open the whole page as text with Customize", async ({ page }) => {
  await page.getByTestId("page-edit").click();
  await expect(editor(page)).toBeVisible();
  await show(page, "Whole page");
  await expect(choice(page, "Whole page")).toBeChecked();
});

When("the code of the whole page's text does not arrive the first time", async ({ page }) => {
  await page.route(/\/builder\/src\/page-text\.ts/, (route) => route.abort(), { times: 1 });
});

Then("the switch says {string}", async ({ page }, words: string) => {
  await expect(page.getByTestId("structure-view-hint")).toHaveText(words);
  await expect(choice(page, "Whole page")).toBeDisabled();
});

When("I load the whole page's text again", async ({ page }) => {
  await page.getByTestId("structure-load-again").click();
  await expect(choice(page, "Whole page")).toBeEnabled();
});

When("I show the whole page as text", async ({ page }) => {
  await show(page, "Whole page");
  await expect(choice(page, "Whole page")).toBeChecked();
});

/** Whether it is shown then is the next step's to say: a text that the page cannot take is asked about first. */
When("I show the layout as text", async ({ page }) => {
  await show(page, "Layout");
});

Then("there is one text to choose", async ({ page }) => {
  await expect(editor(page)).toBeVisible();
  await expect(page.getByTestId("structure-view")).toHaveCount(0);
});

Then("the whole page cannot be chosen: {string}", async ({ page }, reason: string) => {
  await expect(choice(page, "Whole page")).toBeDisabled();
  await expect(page.getByTestId("structure-view-hint")).toHaveText(reason);
});

/** A name is drawn in the text and is no part of it: only the ones in sight are there. */
Then("the text names the widget {string}", async ({ page }, name: string) => {
  await expect(editor(page).getByTestId("structure-name").filter({ hasText: name }).first()).toBeVisible();
});

When("I look for {string} in the text", async ({ page }, words: string) => {
  await find(page, words);
});

Then("the line above the text says {string}", async ({ page }, words: string) => {
  await expect(page.getByTestId("structure-said")).toContainText(words);
});

When(/^I put '(.*)' in the place of '(.*)' in the text$/, async ({ page }, is: string, was: string) => {
  await find(page, was);
  await page.keyboard.insertText(is);
});

When(
  /^I put '(.*)' in the place of '(.*)' in the text, where it stands the (\d+)(?:st|nd|rd|th) time$/,
  async ({ page }, is: string, was: string, times: string) => {
    await find(page, was, Number(times));
    await page.keyboard.insertText(is);
  },
);

/** With the keys, one after another: each sign is a text of its own, and most of them are no page. */
When(/^I type '(.*)' over '(.*)' in the text$/, async ({ page }, is: string, was: string) => {
  await find(page, was);
  await page.keyboard.press("ArrowRight");
  for (const _ of was) await page.keyboard.press("Backspace");
  await page.keyboard.type(is, { delay: 20 });
  await page.keyboard.press("Escape");
});

When(/^I type '(.*)' on a new line under '(.*)' in the text$/, async ({ page }, is: string, above: string) => {
  await find(page, above);
  await page.keyboard.press("End");
  await page.keyboard.press("Enter");
  await page.keyboard.type(is, { delay: 20 });
  await page.keyboard.press("Escape");
});

Then(
  /^the text has '(.*)' on a line between '(.*)' and '(.*)'$/,
  async ({ page }, line: string, above: string, under: string) => {
    const lines = (await editor(page).locator(".cm-line").allTextContents()).map((text) => text.trim());
    const at = lines.indexOf(line);
    expect(at).toBeGreaterThan(0);
    expect([lines[at - 1], lines[at + 1]?.slice(0, under.length)]).toEqual([above, under]);
  },
);

/** What is offered where the caret is, asked for with the keys for it and chosen. */
When(/^I choose "(.*)" from what can stand in the place of '(.*)'$/, async ({ page }, option: string, was: string) => {
  await find(page, was);
  // From what was found to its end: into the text between the last two quotation marks.
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("ArrowLeft");
  await page.keyboard.press("Control+Space");
  await page.getByRole("option", { name: option }).click();
});

Then("the whole page marks {int} difference(s) from the saved one", async ({ page }, count: number) => {
  await expect(page.getByTestId("structure-differences")).toHaveText(
    new RegExp(`^(${count} differences? from the saved page|Difference \\d+ of ${count})$`),
  );
});

Then("under its line the text says {string}", async ({ page }, words: string) => {
  await expect(editor(page).getByTestId("structure-problem-at-line")).toHaveText(words);
  // All of it is there for who only hears the page; to be seen are the line and no more.
  await expect(page.getByTestId("page-structure-problem")).toHaveText(/^A mistake in line \d+\. /);
  await expect(page.getByTestId("page-structure-problem")).toContainText(words);
});

Then(/^(\d) sentences? says? what the whole page's text is$/, async ({ page }, count: string) => {
  const said = [/^Below is the whole page/, /^Each widget with what it reads/, /^Its versions, what each role sees/];
  const seen = async () => {
    const shown = await Promise.all(said.map((words) => page.getByText(words).isVisible()));
    return shown.filter(Boolean).length;
  };
  await expect.poll(seen).toBe(Number(count));
});

When("I look for {string} in the text and leave Find open", async ({ page }, words: string) => {
  await page.getByTestId("structure-find-open").click();
  await page.getByRole("textbox", { name: "Find" }).fill(words);
  await page.keyboard.press("Enter");
});

/** Under the bar, and without what the playground has beside its page, which is made for a wide window. */
When("the page has a phone's window to itself", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.addStyleTag({ content: ".pg-menu, .pg-side, .pg-note { display: none !important; }" });
});

Then("at least {int} lines of the text are in view with nothing scrolled", async ({ page }, lines: number) => {
  await page.evaluate(() => window.scrollTo(0, 0));
  const inView = () =>
    editor(page)
      .locator(".cm-line")
      .evaluateAll((all) => all.filter((line) => line.getBoundingClientRect().bottom <= window.innerHeight).length);
  await expect.poll(inView).toBeGreaterThanOrEqual(lines);
});

/** How far the text begins below the top of what one edits with: the same wherever the page is scrolled to. */
async function above(page: Page): Promise<number> {
  const [strip, said] = await Promise.all([
    page.getByTestId("edit-banner").boundingBox(),
    page.getByTestId("structure-said").boundingBox(),
  ]);
  if (strip === null || said === null) throw new Error("The strip or the text is not shown.");
  return said.y + said.height - strip.y;
}

Then(
  "the text stays where it is while I write {string} after what was found, on a phone {int} or {int} pixels wide",
  async ({ page }, words: string, width: number, other: number) => {
    const places = async () => {
      const found = [];
      for (const wide of [other, width]) {
        await page.setViewportSize({ width: wide, height: 844 });
        found.push(Math.round(await above(page)));
      }
      return found;
    };
    await page.getByRole("textbox", { name: "Find" }).press("Escape");
    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("ArrowLeft");
    const before = await places();
    for (const sign of words) {
      await page.keyboard.type(sign);
      // Time for what is said about the text: it is read a moment after each sign.
      await page.waitForTimeout(300);
      expect(await places()).toEqual(before);
    }
  },
);

Then(
  "the text moves no more than a line when I write {string} there, for {string}",
  async ({ page }, sign: string, said: string) => {
    const before = await above(page);
    await page.keyboard.type(sign);
    await expect(page.getByTestId("page-structure-problem")).toContainText(said);
    expect(await above(page)).toBeLessThan(before + 40);
  },
);

Then("Find has room for the text, and what replaces is there with a press", async ({ page }) => {
  const panel = page.getByTestId("structure-find");
  const instead = panel.getByRole("textbox", { name: "Replace" });
  const height = async () => (await panel.boundingBox())?.height ?? 0;
  await expect(instead).toBeHidden();
  const before = await height();
  await panel.getByRole("button", { name: "Replace…" }).click();
  await expect(instead).toBeFocused();
  expect(await height()).toBeGreaterThan(before + 40);
});
