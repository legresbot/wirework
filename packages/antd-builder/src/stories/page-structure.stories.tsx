import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, fn, waitFor, within } from "storybook/test";
import { Customized } from "../__tests__/customized";

/**
 * The page's structure as text, on live hooks: what a change opens on, with Copy and Edit by drag and drop in the
 * strip — and beside the text the page's widgets by their names.
 */
const meta = {
  title: "Builder/PageStructure",
  component: Customized,
  args: { text: true, target: "base", onCommit: fn() },
} satisfies Meta<typeof Customized>;

export default meta;
type Story = StoryObj<typeof meta>;

/** A change shows the structure in the page's place; Edit by drag and drop shows the page, still being changed. */
export const OpensOnTheStructure: Story = {
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: /Customize for everyone/ }));
    const text = await canvas.findByRole("textbox", { name: "The page's structure" });
    await expect(text).toHaveTextContent('"widget": "counter"');
    await expect(canvas.getByTestId("shown-cells")).not.toBeVisible();
    await userEvent.click(canvas.getByRole("button", { name: /Edit by drag and drop/ }));
    await expect(canvas.getByRole("button", { name: "Take off visits" })).toBeVisible();
    await expect(canvas.queryByRole("textbox")).toBeNull();
    await expect(canvas.getByRole("button", { name: /Edit as text/ })).toBeVisible();
  },
};

/** A widget is hidden and shown again by its name: the text follows, and a name shows its place in it. */
export const TheListBesideTheText: Story = {
  args: { target: "user" },
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: /Customize for me/ }));
    const text = await canvas.findByRole("textbox", { name: "The page's structure" });
    await userEvent.click(canvas.getByRole("button", { name: "Hide: Orders" }));
    await waitFor(() => expect(text).not.toHaveTextContent('"id": "orders"'));
    await expect(canvas.getByTestId("pending-changes")).toHaveTextContent("1 change, not saved yet.");
    await userEvent.click(canvas.getByRole("button", { name: "Show again: Orders" }));
    await waitFor(() => expect(text).toHaveTextContent('"id": "orders"'));
  },
};

/** A text the page cannot take says why under the strip's buttons, and Save waits until it is put right. */
export const ATextWithAProblem: Story = {
  play: async ({ canvas, userEvent, args }) => {
    await userEvent.click(canvas.getByRole("button", { name: /Customize for everyone/ }));
    const text = await canvas.findByRole("textbox", { name: "The page's structure" });
    await userEvent.click(text);
    await userEvent.keyboard("x");
    await waitFor(() =>
      expect(canvas.getByTestId("page-structure-problem")).toHaveTextContent("The text is not valid JSON"),
    );
    await expect(canvas.getByTestId("page-save")).toBeDisabled();
    await expect(canvas.getByTestId("pending-changes")).toHaveTextContent("1 change, not saved yet.");
    // The list beside it waits too, and says why.
    await expect(canvas.getByTestId("page-structure-list-hint")).toHaveTextContent(
      "The text cannot be used as it is, so this list waits.",
    );
    await userEvent.click(canvas.getByRole("button", { name: /Edit by drag and drop/ }));
    const question = await within(document.body).findByRole("dialog");
    await expect(question).toHaveTextContent("Discard what you changed in the text?");
    await userEvent.click(within(question).getByRole("button", { name: "Keep editing" }));
    await waitFor(() => expect(within(document.body).queryByRole("dialog")).toBeNull());
    await userEvent.click(text);
    await userEvent.keyboard("{Control>}z{/Control}{Meta>}z{/Meta}");
    await waitFor(() => expect(canvas.getByTestId("page-structure-problem")).toBeEmptyDOMElement());
    await expect(canvas.getByRole("button", { name: "Done" })).toBeEnabled();
    await expect(args.onCommit).not.toHaveBeenCalled();
  },
};

/** The strip's own Undo takes a broken text back as well. */
export const UndoTakesBackABrokenText: Story = {
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: /Customize for everyone/ }));
    await userEvent.click(await canvas.findByRole("textbox", { name: "The page's structure" }));
    await userEvent.keyboard("x");
    await waitFor(() => expect(canvas.getByTestId("page-save")).toBeDisabled());
    await userEvent.click(canvas.getByRole("button", { name: /Undo/ }));
    await waitFor(() => expect(canvas.getByTestId("pending-changes")).toHaveTextContent("No changes yet."));
    await expect(canvas.getByRole("button", { name: "Done" })).toBeEnabled();
  },
};
