/**
 * Roles (doc/ADR/0012-roles.md): "Sign in as" another of the demo's people,
 * what the fake servers were asked for, and editing FOR a role — the page
 * seen as the role has it, a role added, and a cell's template chosen for
 * the role.
 */
import { expect, type Page } from "@playwright/test";
import { createBdd } from "playwright-bdd";
import { samplePeople, type DemoRole } from "@wirework/view-data-models-examples";
import { chooseOption } from "../support/antd";
import { chooseAudience, openAudiences } from "../support/customize";
import { requests } from "../support/console";
import { editStateJson } from "../support/state";

const { Given, When, Then } = createBdd();

/* ------------------------------ sign in ------------------------------ */

/**
 * The host's "Sign in as": the session request goes out again for the
 * person picked (`qa`, `admin`, `wirework-admin` — shown by name) and, once
 * it has answered, the page is opened again as them: a NEW visit, which the
 * step waits for, so what follows sees the new person's page.
 */
When("I sign in as {string}", async ({ page }, person: string) => {
  const signIn = page.locator(".pg-sign-in");
  const before = await signIn.getAttribute("data-visit");
  const who = samplePeople[person as DemoRole]; // The boundary: the scenario names one of the demo's people.
  if (who === undefined)
    throw new Error(`Unknown person "${person}" (people: ${Object.keys(samplePeople).join(", ")})`);
  await chooseOption(page, "sign-in-as", who.name, "prefix");
  await expect(signIn).not.toHaveAttribute("data-visit", before ?? "");
  await expect(page.getByTestId("sign-in-as")).toContainText(who.name);
  await expect(page.getByTestId("page")).toBeVisible();
});

/* ---------------------------- fake servers ---------------------------- */

/** A URL the fake servers were asked for since the application started — the FACT a role's wiring leaves behind. */
Then("the server was asked for {string}", async ({ page }, url: string) => {
  await expect
    .poll(async () => (await requests(page)).asked, { message: `the server was never asked for ${url}` })
    .toContain(url);
});

Then("the server was not asked for {string}", async ({ page }, url: string) => {
  expect((await requests(page)).asked).not.toContain(url);
});

/** The shared runs table made to ask for the admin's view — what a page builder could configure; the session still decides. */
Given("the shared runs table is made to ask for the admin's view", async ({ page }) => {
  await editStateJson(page, "viewModels.widgets.pagination.table.default.on.load.0.with.url", "/api/v1/view/runs/all");
});

/* ------------------------------ the builder ------------------------------ */

/** The page shown as a role has it ("⋯ → See the page as"): what is changed then goes to the role's configuration. */
When("I edit for the role {string}", async ({ page }, role: string) => {
  await chooseAudience(page, `Role: ${role}`);
});

When("I edit for everyone", async ({ page }) => {
  await chooseAudience(page, "Everyone");
});

/** "Add a role…" at the foot of the menu behind the button's arrow: its name asked for in a dialog, Enter adds it. */
async function nameRole(page: Page, role: string): Promise<void> {
  await openAudiences(page);
  await page
    .getByRole("menuitem")
    .filter({ has: page.getByTestId("add-role-open") })
    .click();
  await page.getByTestId("add-role").fill(role);
  await page.getByTestId("add-role").press("Enter");
}

/** Taken: the dialog closes, and a toast says the role is in the list (app.lists.roles). */
When("I add the role {string}", async ({ page }, role: string) => {
  await nameRole(page, role);
  await expect(page.getByTestId("add-role")).toHaveCount(0);
  await expect(page.locator(".ant-message").getByText(`The role “${role}” is in the list now`)).toBeVisible();
});

When("I try to add the role {string}", async ({ page }, role: string) => {
  await nameRole(page, role);
});

/** A name that is not a role name, or a role already there: the field says so — in words — and nothing is added. */
Then("the new role name is refused", async ({ page }) => {
  await expect(page.getByTestId("add-role")).toHaveAttribute("aria-invalid", "true");
  await expect(page.getByTestId("add-role-problem")).not.toBeEmpty();
  await page.getByRole("dialog").getByRole("button", { name: "Cancel" }).click();
  await expect(page.getByTestId("add-role")).toHaveCount(0);
});

/** In the widget editor of a role's cell: the widget's templates on offer, one chosen as the role's view for the cell. */
When("I choose the template {string} for the cell", async ({ page }, name: string) => {
  await chooseOption(page, "cell-template", name);
  await expect(page.getByTestId("cell-template")).toContainText(name);
});
