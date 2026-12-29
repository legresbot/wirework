import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, fn, screen, within } from "storybook/test";
import { WidgetEditor } from "../widget-editor";
import { actions, placedCounter, store } from "./fixtures";

/** The port field's text box — the form holds other comboboxes (a reaction's kind). */
const portInput = () => within(screen.getByTestId("port-input-value")).getByRole("combobox");

/** A part of the form, opened as a person does. */
const goTo = async (userEvent: { click: (element: Element) => Promise<void> }, step: string) => {
  if (screen.queryByTestId("widget-step-first") === null) await userEvent.click(screen.getByTestId("dialog-more"));
  await userEvent.click(screen.getByTestId(`widget-step-${step}`));
};

type Args = { bindingsLocked: boolean; onSave: () => void; onCancel: () => void };

/** The dialog that sets a placed widget up: the form prefilled from its resolved view model; Apply and Close land in the Actions panel. */
const meta = {
  title: "Builder/WidgetEditor",
  args: { bindingsLocked: false, onSave: fn(), onCancel: fn() },
  render: (args) => (
    <WidgetEditor
      cell={placedCounter()}
      store={store()}
      actions={actions()}
      bindingsLocked={args.bindingsLocked}
      onSave={args.onSave}
      onCancel={args.onCancel}
    />
  ),
} satisfies Meta<Args>;

export default meta;
type Story = StoryObj<typeof meta>;

/** Prefilled from the cell: the port path, the default write-back (not a row of its own), the label. */
export const Prefilled: Story = {
  play: async ({ userEvent }) => {
    await goTo(userEvent, "inputs");
    await expect(portInput()).toHaveValue("demo.count");
    await goTo(userEvent, "events");
    await expect(screen.getByTestId("reaction-incremented-default")).toHaveAttribute("data-path", "demo.count");
    await expect(screen.queryByTestId("reaction-incremented-set")).toBeNull();
    await goTo(userEvent, "settings");
    await expect(screen.getByTestId("setting-label")).toHaveValue("Hits");
  },
};

/** A changed setting is what Save reports, for the cell being edited. */
export const SavesTheChange: Story = {
  play: async ({ userEvent, args }) => {
    const label = screen.getByTestId("setting-label");
    await userEvent.clear(label);
    await userEvent.type(label, "Total");
    await userEvent.click(screen.getByRole("button", { name: "Apply" }));
    await expect(args.onSave).toHaveBeenCalledWith(
      expect.objectContaining({ key: "custom-1" }),
      expect.objectContaining({ inputs: { value: "demo.count" } }),
      expect.objectContaining({ label: "Total" }),
      // What it reads and does was left alone.
      false,
    );
  },
};

/** A user's own view: settings only — inputs and reactions are read-only, and the form says so. */
export const BindingsLocked: Story = {
  args: { bindingsLocked: true },
  play: async ({ userEvent }) => {
    await goTo(userEvent, "inputs");
    await expect(screen.getByTestId("bindings-locked")).toBeVisible();
    await expect(portInput()).toBeDisabled();
    await goTo(userEvent, "events");
    await expect(screen.getByTestId("reaction-incremented-add")).toBeDisabled();
    await goTo(userEvent, "settings");
    await expect(screen.getByTestId("setting-label")).toBeEnabled();
  },
};
