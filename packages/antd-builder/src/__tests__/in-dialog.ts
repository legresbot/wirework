/**
 * A widget's form as a person goes through it in the dialog: one part of it at a time, "More options" first. And the
 * question somebody has to answer, told from that dialog, which is one of the page's and no modal.
 */
import { fireEvent, screen, waitFor } from "@testing-library/react";
import type { WidgetStepName } from "@wirework/builder";

/** Opens the part of the form the next field is in. */
export function openStep(name: WidgetStepName): void {
  if (screen.queryByTestId("widget-step-first") === null) fireEvent.click(screen.getByTestId("dialog-more"));
  fireEvent.click(screen.getByTestId(`widget-step-${name}`));
}

const questions = (): HTMLElement[] =>
  screen.queryAllByRole("dialog").filter((dialog) => dialog.getAttribute("aria-modal") === "true");

/** The question on the screen, once it is there. */
export const findQuestion = (): Promise<HTMLElement> =>
  waitFor(() => {
    const [question] = questions();
    if (question === undefined) throw new Error("nothing is asked");
    return question;
  });

/** Nothing is asked. */
export const isAsked = (): boolean => questions().length > 0;
