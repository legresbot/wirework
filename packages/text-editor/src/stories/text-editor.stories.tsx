import { useState } from "react";
import { unifiedMergeView } from "@codemirror/merge";
import { EditorView } from "@codemirror/view";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, userEvent, waitFor, within } from "storybook/test";
import { TextEditor } from "../text-editor";

interface Args {
  saved: string;
  now: string;
  /** The comparison is open from the start. */
  open: boolean;
}

/** The editor with its comparison open, on two texts: it knows of no page, and of nothing that is saved. */
function Compared({ saved, now, open }: Args) {
  const [value, setValue] = useState(now);
  const [comparing, setComparing] = useState(open);
  return (
    <TextEditor
      value={value}
      compareWith={saved}
      onChange={setValue}
      name="The text"
      language="json"
      comparison={{ open: comparing, onClose: () => setComparing(false) }}
    />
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
  title: "Text editor/Plain",
  args: {
    open: true,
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
      const line = text.querySelector(".cm-line.ww-text-current")?.getBoundingClientRect();
      const { top, bottom } = (text.closest(".cm-scroller") ?? text).getBoundingClientRect();
      await expect(line?.top).toBeGreaterThan(top);
      await expect(line?.bottom).toBeLessThan(bottom);
    });
  },
};

/** Another CodeMirror on the page is the host's: nothing of ours is seen in it, neither in its lines nor in its own marks. */
export const AnotherEditorOnThePage: Story = {
  args: { open: false },
  play: async ({ canvas, canvasElement }) => {
    await canvas.findByRole("textbox", { name: "The text" });
    await waitFor(() => expect(canvasElement.querySelectorAll(".ww-text-undo")).toHaveLength(3));
    const theirs = new EditorView({
      parent: canvasElement,
      doc: "const a = 1;\nconst b = 2;",
      extensions: unifiedMergeView({ original: "const a = 0;\nconst b = 2;" }),
    });
    const styleOf = (selector: string, pseudo?: string) => {
      const element = theirs.dom.querySelector(selector);
      if (element === null) throw new Error(`there is no ${selector}`);
      return getComputedStyle(element, pseudo);
    };
    // The library's own room before a line and before what was removed, and no sign in it.
    await expect(styleOf(".cm-line").paddingLeft).toBe("6px");
    await expect(styleOf(".cm-line").position).toBe("static");
    await expect(styleOf(".cm-deletedChunk").paddingLeft).toBe("6px");
    await expect(styleOf(".cm-deletedLine").paddingLeft).toBe("0px");
    await expect(styleOf(".cm-deletedLine", "::before").content).toBe("none");
    theirs.destroy();
  },
};
