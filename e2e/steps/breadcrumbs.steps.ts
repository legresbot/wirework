/**
 * The BREADCRUMBS widget (doc/ADR/0035-breadcrumbs.md): the application's, in the bar across the window, and ones a
 * page holds. Beside them the bar itself: it stays in view, and what the page does goes on under it.
 */
import { expect, type Page } from "@playwright/test";
import { createBdd, type DataTable } from "playwright-bdd";
import {
  bar,
  barBottom,
  breadcrumbsOf,
  choice,
  choiceOption,
  choices,
  crumbWords,
  openChoice,
  overTheBar,
  type WhichBreadcrumbs,
} from "../support/breadcrumbs";
import { infiniteTable } from "../support/table";
import { live } from "../support/page";
import { openInAnotherTab } from "../support/tabs";

const { Given, When, Then } = createBdd();

/* -------------------------------- the line -------------------------------- */

Then(
  /^the (breadcrumbs|page's breadcrumbs) read "([^"]*)"$/,
  async ({ page }, which: WhichBreadcrumbs, words: string) => {
    await expect(crumbWords(page, which)).toHaveText(words.split(" / "));
  },
);

/** Where one is: one crumb says so, and it is this one. */
Then("the breadcrumbs mark {string} as the page that is open", async ({ page }, words: string) => {
  const marked = breadcrumbsOf(page).locator('[aria-current="page"]');
  await expect(marked).toHaveCount(1);
  await expect(marked).toHaveText(words);
});

When("I follow {string} in the breadcrumbs", async ({ page }, words: string) => {
  await breadcrumbsOf(page).getByRole("link", { name: words, exact: true }).click();
});

When("I follow {string} in the breadcrumbs for another tab", async ({ page }, words: string) => {
  await openInAnotherTab(page, (how) => breadcrumbsOf(page).getByRole("link", { name: words, exact: true }).click(how));
});

When("I go to {string} in the breadcrumbs with the keyboard", async ({ page }, words: string) => {
  await breadcrumbsOf(page).getByRole("link", { name: words, exact: true }).focus();
});

Then("the link {string} of the breadcrumbs holds the keyboard's focus", async ({ page }, words: string) => {
  await expect(breadcrumbsOf(page).getByRole("link", { name: words, exact: true })).toBeFocused();
});

/** The crumbs there is no room for stand behind one button, which names them. */
const fold = (page: Page, words: string) =>
  breadcrumbsOf(page).getByRole("button", { name: `Show ${words.split(" / ").join(", ")}`, exact: true });

Then("the breadcrumbs fold {string}", async ({ page }, words: string) => {
  await expect(fold(page, words)).toBeVisible();
});

Then("the breadcrumbs fold nothing", async ({ page }) => {
  await expect(breadcrumbsOf(page).getByRole("button", { name: /^Show / })).toHaveCount(0);
});

When("I follow {string} behind the button that folds {string}", async ({ page }, words: string, folded: string) => {
  await fold(page, folded).click();
  await page.getByRole("menuitem", { name: words, exact: true }).click();
});

/** The menu is open once the keyboard is at the first crumb in it. */
When("I open the button that folds {string} with the keyboard", async ({ page }, words: string) => {
  await fold(page, words).focus();
  await page.keyboard.press("Enter");
  const [outermost = words] = words.split(" / ");
  const item = page.getByRole("menuitem", { name: outermost, exact: true });
  await expect.poll(() => item.evaluate((line) => line.contains(document.activeElement))).toBe(true);
});

Then("the button that folds {string} holds the keyboard's focus", async ({ page }, words: string) => {
  await expect(fold(page, words)).toBeFocused();
});

/* ------------------------------- the choice ------------------------------- */

When(
  /^I change the "([^"]*)" of the (breadcrumbs|page's breadcrumbs) to "([^"]*)"$/,
  async ({ page }, name: string, which: WhichBreadcrumbs, label: string) => {
    await openChoice(page, name, which);
    await choiceOption(page, label).click();
    await expect(choices(page)).toHaveCount(0);
  },
);

interface Watched extends Window {
  crumbHasRead?: string[];
}

/** From now on every text the choice shows is kept, however short it is there. */
When("I watch what the {string} of the breadcrumbs reads", async ({ page }, name: string) => {
  const key = await choice(page, name).evaluate((button) => button.closest("[data-crumb]")?.getAttribute("data-crumb"));
  await breadcrumbsOf(page).evaluate((line, crumb) => {
    const read: string[] = [];
    (window as Watched).crumbHasRead = read;
    const look = () => {
      const text = line.querySelector(`[data-crumb="${crumb}"] [data-crumb-text]`)?.textContent ?? "";
      if (read.at(-1) !== text) read.push(text);
    };
    look();
    new MutationObserver(look).observe(line, { subtree: true, childList: true, characterData: true });
  }, key);
});

Then("the watched crumb has read {string}", async ({ page }, texts: string) => {
  expect(await page.evaluate(() => (window as Watched).crumbHasRead)).toEqual(texts.split(", "));
});

When("I open the {string} of the breadcrumbs", async ({ page }, name: string) => {
  await openChoice(page, name);
});

When("I open the {string} of the breadcrumbs with the keyboard", async ({ page }, name: string) => {
  await choice(page, name).focus();
  await page.keyboard.press("Enter");
  await expect(choices(page).getByRole("combobox")).toBeFocused();
});

When("I open {string} of the breadcrumbs' list in another tab", async ({ page }, label: string) => {
  await openInAnotherTab(page, (how) => choiceOption(page, label).click(how));
});

Then("the breadcrumbs offer {string}", async ({ page }, labels: string) => {
  await expect(choices(page).getByRole("option")).toHaveText(labels.split(", "));
});

Then("the breadcrumbs offer {string} and nobody may choose it", async ({ page }, label: string) => {
  await expect(choiceOption(page, label)).toHaveAttribute("aria-disabled", "true");
  // Pressed all the same: it stays a choice still to be made.
  await choiceOption(page, label).click({ force: true });
  await expect(choices(page)).toBeVisible();
});

When("I type {string} to find it in the breadcrumbs' list", async ({ page }, words: string) => {
  await page.keyboard.type(words);
});

Then("the list of the breadcrumbs is closed", async ({ page }) => {
  await expect(choices(page)).toHaveCount(0);
  // Nor is anything in its place: a word that it is on its way, or could not be loaded.
  await expect(breadcrumbsOf(page).locator('[aria-expanded="true"]')).toHaveCount(0);
});

Then("the {string} of the breadcrumbs holds the keyboard's focus", async ({ page }, name: string) => {
  await expect(choice(page, name)).toBeFocused();
});

/** Where the code of the open list is served from: a module of its own (doc/ADR/0018-lazy-widgets.md). */
const LIST_CODE = /crumb-choice-list/;
const askedForList = new WeakMap<Page, number>();

Given("the code of the breadcrumbs' list does not arrive", async ({ page }) => {
  askedForList.set(page, 0);
  await page.route(LIST_CODE, (route) => {
    askedForList.set(page, (askedForList.get(page) ?? 0) + 1);
    return route.abort();
  });
});

When("the code of the breadcrumbs' list arrives again", async ({ page }) => {
  await page.unroute(LIST_CODE);
});

const heldList = new WeakMap<Page, () => void>();

Given("the code of the breadcrumbs' list is long on its way", async ({ page }) => {
  const arrived = new Promise<void>((resolve) => heldList.set(page, resolve));
  await page.route(LIST_CODE, async (route) => {
    await arrived;
    await route.continue();
  });
});

When("the code of the breadcrumbs' list arrives", async ({ page }) => {
  heldList.get(page)?.();
});

Then("the code of the breadcrumbs' list was asked for {int} time(s)", async ({ page }, times: number) => {
  await expect.poll(() => askedForList.get(page)).toBe(times);
});

When("I go to the {string} of the breadcrumbs with the keyboard", async ({ page }, name: string) => {
  await choice(page, name).focus();
});

Then("in place of the breadcrumbs' list it says {string}", async ({ page }, words: string) => {
  const said = page.getByRole("alert").or(page.getByRole("status", { name: "Loading list" }));
  await expect(said.filter({ hasText: words })).toBeVisible();
  await expect(choices(page)).toHaveCount(0);
});

/* ------------------------------- the headings ------------------------------- */

const firstHeading = (page: Page) => page.getByRole("heading", { level: 1 });

Then("these addresses have one first heading, the page's title:", async ({ page }, pages: DataTable) => {
  for (const [address = "", title = ""] of pages.raw()) {
    await page.goto(address);
    await expect(firstHeading(page), address).toHaveText([title]);
  }
});

/** As a widget of the page would draw it: somewhere in the page, not beside the host's own. */
When("the page has the first heading {string} of its own", async ({ page }, words: string) => {
  await live(page).evaluate((view, text) => {
    const heading = document.createElement("h1");
    heading.textContent = text;
    view.append(heading);
  }, words);
});

Then("the only first heading of the page is {string}", async ({ page }, words: string) => {
  await expect(firstHeading(page)).toHaveText([words]);
});

/* --------------------------------- the bar --------------------------------- */

Then("the bar stands at the top of the window, and nothing lies over it", async ({ page }) => {
  await expect.poll(async () => (await bar(page).boundingBox())?.y).toBe(0);
  await expect.poll(() => overTheBar(page)).toEqual([]);
});

/** A dialog covers it like the rest of the page: nothing of the bar can be pressed until the dialog is closed. */
Then("the dialog lies over the bar", async ({ page }) => {
  await expect
    .poll(() =>
      bar(page).evaluate((own) => {
        const { width, height } = own.getBoundingClientRect();
        return [0.1, 0.5, 0.9].some((part) => own.contains(document.elementFromPoint(width * part, height / 2)));
      }),
    )
    .toBe(false);
});

When("I press the name of the application in the bar", async ({ page }) => {
  await bar(page).getByRole("link", { name: "Wirework Playground" }).click();
});

/** The screen answers a finger from now on, as a phone's does: what is pressed is larger then. */
When("the window is used with a finger", async ({ page }) => {
  const client = await page.context().newCDPSession(page);
  await client.send("Emulation.setTouchEmulationEnabled", { enabled: true });
  await expect.poll(() => page.evaluate(() => matchMedia("(pointer: coarse)").matches)).toBe(true);
});

/** Looked up at the edges, as a finger would find it: a box that something else lies over takes no press there. */
Then(
  "the house in the bar takes a press as high as the crumb {string}, {int} pixels each way",
  async ({ page }, words: string, size: number) => {
    const house = bar(page).getByRole("link", { name: "Wirework Playground" });
    const crumb = breadcrumbsOf(page).getByRole("link", { name: words, exact: true });
    await expect.poll(async () => (await crumb.boundingBox())?.height).toBe(size);
    await expect
      .poll(() =>
        house.evaluate((own, least) => {
          const { left, right, top, bottom, width, height } = own.getBoundingClientRect();
          const edges = [left + 1, right - 1].flatMap((x) => [top + 1, bottom - 1].map((y) => [x, y] as const));
          return (
            width >= least && height >= least && edges.every(([x, y]) => own.contains(document.elementFromPoint(x, y)))
          );
        }, size),
      )
      .toBe(true);
  },
);

/** Laid out as a phone lays out a page: by its own word for how wide it wants to be (`viewport`), and moved by a finger. */
Given("the window is a phone's, {int} pixels wide", async ({ page }, width: number) => {
  const client = await page.context().newCDPSession(page);
  await client.send("Emulation.setDeviceMetricsOverride", { width, height: 700, deviceScaleFactor: 1, mobile: true });
  await client.send("Emulation.setTouchEmulationEnabled", { enabled: true });
});

When("the page is {int} pixels wide", async ({ page }, width: number) => {
  await page.getByRole("main").evaluate((main, wide) => {
    main.style.minWidth = `${wide - main.getBoundingClientRect().left}px`;
  }, width);
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeGreaterThanOrEqual(width);
});

/** What a finger moves is the page in the window, or the window over the page: how far the page is off, either way. */
const movedBy = (page: Page) =>
  page.evaluate(() => {
    const { offsetLeft = 0, offsetTop = 0 } = window.visualViewport ?? {};
    return { right: window.scrollX + offsetLeft, down: window.scrollY + offsetTop };
  });

async function moveByFinger(page: Page, by: { right: number; down: number }) {
  const client = await page.context().newCDPSession(page);
  await client.send("Input.synthesizeScrollGesture", {
    x: 350,
    y: 500,
    xDistance: -by.right,
    yDistance: -by.down,
    gestureSourceType: "touch",
  });
}

When("a finger moves the page to its right end", async ({ page }) => {
  await moveByFinger(page, { right: 340, down: 0 });
  await expect.poll(async () => (await movedBy(page)).right).toBeGreaterThan(250);
});

When("a finger moves the page down", async ({ page }) => {
  await moveByFinger(page, { right: 0, down: 300 });
  await expect.poll(async () => (await movedBy(page)).down).toBeGreaterThan(200);
});

/** In what is seen of the page: not a pixel of the window's upper edge is without the bar. */
Then("the bar lies across the whole window", async ({ page }) => {
  await expect
    .poll(() =>
      bar(page).evaluate((own) => {
        const { left, right, top } = own.getBoundingClientRect();
        const { offsetLeft = 0, offsetTop = 0, width = 0 } = window.visualViewport ?? {};
        return [left - offsetLeft, right - offsetLeft - width, top - offsetTop].map(Math.round);
      }),
    )
    .toEqual([0, 0, 0]);
});

/** The page is no wider than the window: a line that does not fit would push it. */
Then("the bar is as wide as the window", async ({ page }) => {
  await expect
    .poll(() => bar(page).evaluate((own) => own.getBoundingClientRect().width - document.documentElement.clientWidth))
    .toBe(0);
  await expect.poll(() => bar(page).evaluate((own) => own.scrollWidth - own.clientWidth)).toBe(0);
});

/** The line that counts the list's rows is what lies highest in a page: brought to where the bar is. */
When("I scroll the page until the infinite table's count is where the bar is", async ({ page }) => {
  const count = infiniteTable(page).getByTestId("infinite-table-status");
  await expect(count).toBeVisible();
  await count.evaluate((line) => window.scrollBy({ top: line.getBoundingClientRect().top - 6, behavior: "instant" }));
  // It is there, all of it behind the bar: the scenario means what it says.
  const box = await count.boundingBox();
  expect(box?.y).toBeGreaterThanOrEqual(0);
  expect((box?.y ?? 0) + (box?.height ?? 0)).toBeLessThanOrEqual(await barBottom(page));
});

/** The first link of a row of the table, from 1. */
const rowLink = (page: Page, row: number) =>
  live(page)
    .getByTestId("table-row")
    .nth(row - 1)
    .getByRole("link")
    .first();

/** The page is scrolled so far that the link is behind the bar, and the keyboard is on whatever Tab leaves for it. */
When("the table's link in row {int} is behind the bar and the keyboard's next stop", async ({ page }, row: number) => {
  await expect(rowLink(page, row)).toBeVisible();
  await rowLink(page, row).evaluate((link) => {
    window.scrollBy({ top: link.getBoundingClientRect().top - 14, behavior: "instant" });
    const stops = [...document.querySelectorAll<HTMLElement>("a[href], button:enabled, input:enabled, [tabindex='0']")];
    const inSight = stops.filter((stop) => stop.tabIndex >= 0 && stop.checkVisibility());
    inSight[inSight.findIndex((stop) => stop === link) - 1]?.focus({ preventScroll: true });
  });
  const box = await rowLink(page, row).boundingBox();
  expect((box?.y ?? 0) + (box?.height ?? 0)).toBeLessThanOrEqual(await barBottom(page));
});

Then(
  "the table's link in row {int} holds the keyboard's focus, in view under the bar",
  async ({ page }, row: number) => {
    await expect(rowLink(page, row)).toBeFocused();
    const box = await rowLink(page, row).boundingBox();
    expect(box?.y).toBeGreaterThanOrEqual(await barBottom(page));
  },
);
