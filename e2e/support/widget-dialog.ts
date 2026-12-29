/** The dialog a widget is added and set up in (doc/ADR/0026-customization-ux.md "Adding a widget"), and the way to a field in it. */
import { expect, type Locator, type Page } from "@playwright/test";

/** The dialog a widget is added and set up in on a page of the application; the builder's own page has a card instead. */
export const setUpDialog = (page: Page) =>
  page.locator('[role="dialog"]:is([data-testid="widget-builder"], [data-testid="widget-editor"])');

export type Part = "first" | "settings" | "inputs" | "events" | "conditions";

export async function openStep(page: Page, part: Part) {
  const step = setUpDialog(page).getByTestId(`widget-step-${part}`);
  if ((await step.count()) === 0) await setUpDialog(page).getByTestId("dialog-more").click();
  await step.click();
  await expect(step).toHaveAttribute("aria-current", "step");
}

/**
 * A field of the form, brought into sight as a person does: in the card it is there; in the dialog it is among what is
 * asked first, or under More options in the part it belongs to.
 */
export async function field(page: Page, part: Part, testId: string): Promise<Locator> {
  const control = page.getByTestId(testId);
  if ((await setUpDialog(page).count()) > 0 && (await control.count()) === 0) await openStep(page, part);
  return control;
}
