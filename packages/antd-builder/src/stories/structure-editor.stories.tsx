import { useState } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, userEvent, waitFor, within } from "storybook/test";
import StructureEditor from "../structure-editor";

interface Args {
  saved: string;
  now: string;
}

/** The editor with its comparison open, on two texts: it knows of no page, and of nothing that is saved. */
function Compared({ saved, now }: Args) {
  const [value, setValue] = useState(now);
  const [comparing, setComparing] = useState(true);
  return (
    <section className="ww-structure">
      <StructureEditor
        value={value}
        saved={saved}
        onChange={setValue}
        name="The text"
        problem={undefined}
        describedBy="none"
        comparing={comparing}
        onStopComparing={() => setComparing(false)}
      />
    </section>
  );
}

/** A page of a dozen widgets: its text is longer than the dialog is high. */
const CELLS = (
  [
    ["label-main", "antd-label", "banner", 0, 0, 12, 1],
    ["counter-main", "antd-counter", "counter", 0, 1, 6, 2],
    ["echo-counter", "antd-echo", "echo", 6, 1, 3, 2],
    ["echo-demo", "antd-echo", "echoAll", 9, 1, 3, 2],
    ["button-reset", "antd-button", "resetButton", 0, 3, 3, 2],
    ["label-welcome", "antd-label", "welcome", 3, 3, 6, 1],
    ["tag-role", "antd-tag", "role", 9, 3, 3, 1],
    ["label-user", "antd-label", "user", 3, 4, 6, 1],
    ["label-settings", "antd-label", "title", 0, 5, 12, 1],
    ["card-preferences", "antd-card", "preferences", 0, 6, 12, 5],
    ["echo-settings", "antd-echo", "echoSettings", 0, 11, 6, 2],
    ["echo-permissions", "antd-echo", "echoPermissions", 6, 11, 6, 2],
  ] as const
).map(([id, widget, model, x, y, w, h]) => {
  return { id, widget, model: `widgets.settings.${model}`, template: "default", x, y, w, h };
});
const textOf = (cells: unknown) => JSON.stringify({ engine: "react-grid-layout", cells }, null, 2);

const meta = {
  title: "Builder/StructureEditor",
  args: {
    saved: textOf(CELLS),
    // Two sizes changed, one cell taken out, and far below them, out of sight, one more changed.
    now: textOf(
      CELLS.filter(({ id }) => id !== "echo-counter").map((cell) =>
        cell.id === "label-main"
          ? { ...cell, h: 7 }
          : cell.id === "counter-main"
            ? { ...cell, w: 12 }
            : cell.id === "card-preferences"
              ? { ...cell, w: 4 }
              : cell,
      ),
    ),
  },
  render: (args) => <Compared {...args} />,
} satisfies Meta<Args>;

export default meta;
type Story = StoryObj<typeof meta>;

/**
 * The sides are set level and then stand still. At this size, which is that of a window of 700 by 700, the library's
 * estimates of the lines out of sight answer each other for ever.
 */
export const SidesComeToRest: Story = {
  decorators: [
    (Story) => (
      <>
        <style>{".ww-compare-sides { flex: none !important; width: 618px; height: 440px; }"}</style>
        <Story />
      </>
    ),
  ],
  play: async () => {
    const dialog = within(await within(document.body).findByRole("dialog"));
    const now = await dialog.findByRole("textbox", { name: "The text as it is now" });
    const height = () => now.getBoundingClientRect().height;
    await waitFor(async () => {
      const before = height();
      for (let at = 0; at < 10; at++) {
        await new Promise((drawn) => requestAnimationFrame(drawn));
        await expect(height()).toBe(before);
      }
    });
  },
};

/** What the editor says it is at is what it shows, also when somebody went there in the comparison over it. */
export const ClosedAtAnotherDifference: Story = {
  play: async ({ canvas }) => {
    const dialog = within(await within(document.body).findByRole("dialog"));
    await dialog.findByText("Difference 1 of 4");
    await userEvent.click(dialog.getByRole("button", { name: "Previous difference" }));
    await userEvent.keyboard("{Escape}");
    await waitFor(() => expect(within(document.body).queryByRole("dialog")).toBeNull());
    await expect(canvas.getByText("Difference 4 of 4")).toBeVisible();
    const text = canvas.getByRole("textbox", { name: "The text" });
    await waitFor(async () => {
      const line = text.querySelector(".cm-line.ww-structure-current")?.getBoundingClientRect();
      const { top, bottom } = (text.closest(".cm-scroller") ?? text).getBoundingClientRect();
      await expect(line?.top).toBeGreaterThan(top);
      await expect(line?.bottom).toBeLessThan(bottom);
    });
  },
};
