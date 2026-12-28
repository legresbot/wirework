import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, userEvent, waitFor, within } from "storybook/test";
import { implementContract } from "@wirework/react";
import { playground, WidgetStory } from "@wirework/antd-widgets/stories";
import { textComparisonContract, textEditorContract } from "../contracts";
import { TEXT_COMPARISON_TYPE, TEXT_EDITOR_TYPE } from "../index";
import { createTextComparison } from "../widgets/text-comparison-widget";
import { createTextEditor } from "../widgets/text-editor-widget";

/** The widgets with their components in the bundle — a story shows them at once; a page loads them when they are shown. */
const textEditor = implementContract(textEditorContract, {
  type: TEXT_EDITOR_TYPE,
  component: createTextEditor({}),
});
const textComparison = implementContract(textComparisonContract, {
  type: TEXT_COMPARISON_TYPE,
  component: createTextComparison({}),
});

/** A plan of forty suites: longer than the lines in view. */
const plan = (tries: number) => ({
  name: "nightly",
  suites: Array.from({ length: 40 }, (_, at) => ({ suite: `suite-${at + 1}`, retries: at === 29 ? tries : 1 })),
});
const textOf = (value: unknown) => JSON.stringify(value, null, 2);
const LONG = { draft: textOf(plan(3)), published: textOf(plan(1)) };
const SHORT = {
  draft: textOf({ name: "nightly", retries: 3, parallel: 4, notify: "#test-runs" }),
  published: textOf({ name: "nightly", retries: 1, parallel: 4, stopOnFirstFailure: false, notify: "#test-runs" }),
};

const inputs = { value: "page.draft", compareWith: "page.published" };
const names = { label: "Draft", compareWithLabel: "Published" };

interface Args {
  page: { draft?: unknown; published?: unknown };
  settings: Record<string, unknown>;
  cellWidth?: number;
  /** So much of the page stands above the widget, in pixels. */
  above?: number;
}

const meta = {
  title: "Text editor/Widgets",
  args: { page: SHORT, settings: { inputs, ...names, language: "json" } },
} satisfies Meta<Args>;

export default meta;
type Story = StoryObj<Args>;

const editorStory = ({ page, settings, cellWidth, above = 0 }: Args) => (
  <div style={{ paddingTop: above }}>
    <WidgetStory
      definition={textEditor}
      seed={{ page }}
      viewModel={settings}
      cellWidth={cellWidth}
      showStore={above === 0}
    />
  </div>
);
const comparisonStory = ({ page, settings, cellWidth, above = 0 }: Args) => (
  <div style={{ paddingTop: above }}>
    <WidgetStory
      definition={textComparison}
      seed={{ page }}
      viewModel={settings}
      cellWidth={cellWidth}
      showStore={above === 0}
    />
  </div>
);

/** Every setting and both texts with a control. */
export const EditorPlayground: Story = playground(textEditor);
export const ComparisonPlayground: Story = playground(textComparison);

const boxOf = (element: Element | null | undefined) => {
  if (element === null || element === undefined) throw new Error("it is not there");
  return element.getBoundingClientRect();
};
/** The box a text scrolls in. */
const boxAround = (text: HTMLElement) => boxOf(text.closest(".cm-scroller"));

/** Without a second text: line numbers, the language's colours, and as many lines in view as the page's author said. */
export const TheEditorAlone: Story = {
  args: { page: { draft: LONG.draft }, settings: { inputs: { value: "page.draft" }, label: "Draft", rows: 12 } },
  render: editorStory,
  play: async ({ canvas, canvasElement }) => {
    const text = await canvas.findByRole("textbox", { name: "Draft" });
    await expect(canvas.queryByRole("button")).toBeNull();
    const line = boxOf(text.querySelector(".cm-line")).height;
    await expect(boxAround(text).height / line).toBeCloseTo(12.4, 0);
    // The text is typed in at its start, and the page's data has it at once.
    await userEvent.click(boxLine(text, 0));
    await userEvent.keyboard("{Home}// ");
    await expect(within(canvasElement).getByTestId("story-store")).toHaveTextContent('"draft": "// {');
  },
};
const boxLine = (text: HTMLElement, at: number) => {
  const line = text.querySelectorAll(".cm-line")[at];
  if (line === undefined) throw new Error("there is no such line");
  return line;
};

/** What is no JSON says so under the text, and the page's data has the text all the same. */
export const ATextWithAProblem: Story = {
  args: { page: { draft: '{ "retries": 1' }, settings: { inputs: { value: "page.draft" }, language: "json" } },
  render: editorStory,
  play: async ({ canvas }) => {
    const text = await canvas.findByRole("textbox", { name: "Text" });
    await expect(canvas.getByRole("status")).toHaveTextContent("The text is not valid JSON");
    await expect(text).toHaveAccessibleDescription(/not valid JSON/);
    await userEvent.click(text);
    await userEvent.keyboard("{End}");
    await userEvent.paste(" }");
    await waitFor(() => expect(canvas.getByRole("status")).toHaveTextContent(/^$/));
    await expect(text).toHaveAttribute("aria-invalid", "false");
  },
};

/** With a second text: what differs is marked, and the two stand side by side in a dialog when somebody asks for it. */
export const TheEditorCompares: Story = {
  render: editorStory,
  play: async ({ canvas }) => {
    await expect(await canvas.findByText("Difference 1 of 2")).toBeVisible();
    const compare = canvas.getByRole("button", { name: "Compare side by side" });
    await userEvent.click(compare);
    const dialog = within(await within(document.body).findByRole("dialog", { name: "Compare side by side" }));
    await expect(await dialog.findByText("Published — read only")).toBeVisible();
    const now = await dialog.findByRole("textbox", { name: "Draft" });
    await userEvent.click(boxLine(now, 0));
    await userEvent.keyboard("{End} ");
    await expect(await dialog.findByText("Difference 1 of 3")).toBeVisible();
    await userEvent.keyboard("{Escape}");
    await waitFor(() => expect(within(document.body).queryByRole("dialog")).toBeNull());
    await expect(compare).toHaveFocus();
    await expect(canvas.getByText("Difference 1 of 3")).toBeVisible();
  },
};

/**
 * Far down a page the text opens at its first difference, and the page stays where it is: nobody asked for the text yet.
 * Once somebody goes to a difference, it is brought into sight.
 */
const staysWhereItIs: NonNullable<Story["play"]> = async ({ canvas, step }) => {
  const line = () => boxOf(document.querySelector(".cm-line.ww-text-changed"));
  await step("it opens at its first difference, and the page stays", async () => {
    await canvas.findByText("Difference 1 of 1");
    await waitFor(async () => {
      const { top, bottom } = boxAround(canvas.getAllByRole("textbox").at(-1) ?? document.body);
      const scrolls = boxOf(document.querySelector(".cm-mergeView") ?? document.querySelector(".cm-scroller"));
      await expect(line().top).toBeGreaterThanOrEqual(Math.max(top, scrolls.top));
      await expect(line().bottom).toBeLessThanOrEqual(Math.min(bottom, scrolls.bottom));
    });
    await expect(document.scrollingElement?.scrollTop).toBe(0);
    await expect(line().top).toBeGreaterThan(window.innerHeight);
  });
  await step("asked for, it comes into sight", async () => {
    canvas.getByRole("button", { name: "Next difference" }).click();
    await waitFor(() => expect(line().bottom).toBeLessThan(window.innerHeight));
  });
};
export const TheEditorDoesNotMoveThePage: Story = {
  args: { page: LONG, above: 2000 },
  render: editorStory,
  play: staysWhereItIs,
};
export const TheComparisonDoesNotMoveThePage: Story = {
  args: { page: LONG, above: 2000 },
  render: comparisonStory,
  play: staysWhereItIs,
};

/** Two texts side by side on the page: what did not change stands level, a band joins what did, and nothing writes. */
export const TheComparison: Story = {
  render: comparisonStory,
  play: async ({ canvas, canvasElement }) => {
    const [published, draft] = await waitFor(async () => {
      const found = canvas.getAllByRole("textbox");
      await expect(found.map((text) => text.getAttribute("aria-label"))).toEqual(["Published", "Draft"]);
      return found;
    });
    if (published === undefined || draft === undefined) throw new Error("there are not two texts");
    const last = (text: HTMLElement) => boxOf([...text.querySelectorAll(".cm-line")].at(-1)).top;
    await waitFor(() => expect(Math.abs(last(published) - last(draft))).toBeLessThan(1));
    const bands = [...canvasElement.querySelectorAll<HTMLElement>(".ww-compare-band")];
    await waitFor(() => expect(bands.map((band) => band.dataset["kind"])).toEqual(["changed", "removed"]));
    const [band] = bands;
    // It fills the gap between the sides, at the height of its lines.
    await expect(boxOf(band).width).toBeGreaterThan(30);
    const changed = boxOf(published.querySelector(".cm-line.ww-text-changed"));
    await expect(Math.abs(boxOf(band).top - changed.top)).toBeLessThan(2);
    await expect(canvas.getAllByRole("button")).toHaveLength(2);
    await userEvent.click(boxLine(draft, 1));
    await userEvent.keyboard("x{Backspace}{Delete}{Enter}");
    band?.click();
    await expect(draft).toHaveTextContent('"retries": 3');
    await expect(canvas.getByText("2 differences")).toBeVisible();
  },
};

/** Without the room for two — a phone held upright — it is one text, what was there above what it became, and still only to read. */
export const TheComparisonInANarrowPlace: Story = {
  args: { page: LONG, cellWidth: 340 },
  render: comparisonStory,
  play: async ({ canvas, canvasElement }) => {
    const text = await canvas.findByRole("textbox", { name: "Draft" });
    await expect(canvas.queryByRole("textbox", { name: "Published" })).toBeNull();
    const was = await waitFor(() => {
      const row = canvasElement.querySelector(".cm-deletedLine");
      if (row === null) throw new Error("nothing was removed");
      return row;
    });
    await expect(was).toHaveTextContent('"retries": 1');
    await expect(getComputedStyle(was, "::before").content).toContain("−");
    await expect(canvasElement.querySelectorAll(".cm-collapsedLines").length).toBeGreaterThan(0);
    await expect(canvasElement.querySelector(".ww-text-undo")).toBeNull();
    await expect(text).toHaveAttribute("aria-readonly", "true");
    await expect(boxOf(text).right).toBeLessThanOrEqual(boxOf(canvasElement.querySelector(".ww-cell")).right + 1);
  },
};

const heightsOf = (root: HTMLElement) =>
  [...root.querySelectorAll(".ww-text-field")].map((field) => Math.round(boxOf(field).height));

/** Until both texts are there: the buttons, the names and a few words, in the room the texts will have. */
export const TheComparisonWaitsForItsTexts: Story = {
  render: ({ page, settings }) => (
    <>
      {[undefined, 340].flatMap((width) =>
        [{}, page].map((texts, at) => (
          <WidgetStory
            key={`${String(width)}-${at}`}
            definition={textComparison}
            seed={{ page: texts }}
            viewModel={settings}
            cellWidth={width}
            showStore={false}
          />
        )),
      )}
    </>
  ),
  play: async ({ canvas, canvasElement }) => {
    const words = await canvas.findAllByText("Nothing to compare yet");
    await expect(words).toHaveLength(2);
    await waitFor(() => expect(canvas.getAllByRole("textbox")).toHaveLength(3));
    // The page under it does not jump when they come.
    const [waits, compares, narrowWaits, narrowCompares] = heightsOf(canvasElement);
    await expect(waits).toBeGreaterThan(100);
    await expect([compares, narrowCompares]).toEqual([waits, narrowWaits]);
    for (const said of words) {
      const room = boxOf(said.parentElement);
      const { top, bottom } = boxOf(said);
      await expect(top).toBeGreaterThanOrEqual(room.top);
      await expect(bottom).toBeLessThanOrEqual(room.bottom);
    }
  },
};

/** The page's data has something else in a text's place: both widgets say so, and neither has a key that writes over it. */
export const WhatIsNoText: Story = {
  args: { page: { draft: { retries: 1 }, published: 5 } },
  render: (args) => (
    <>
      {editorStory(args)}
      {comparisonStory(args)}
    </>
  ),
  play: async ({ canvas }) => {
    await expect(await canvas.findAllByText(/“Draft” is not a text in the page's data/)).toHaveLength(2);
    await expect(canvas.getByText(/“Published” is not a text in the page's data/)).toBeVisible();
    await expect(canvas.queryByRole("textbox")).toBeNull();
    for (const store of canvas.getAllByTestId("story-store")) await expect(store).toHaveTextContent('"retries": 1');
  },
};

/** The bar above the text in places of all widths: on one line where there is the room, and never wider than its place. */
export const TheBarInNarrowPlaces: Story = {
  render: ({ page, settings }) => (
    <>
      {[340, 580, 700, 800].map((width) => (
        <WidgetStory
          key={width}
          definition={textEditor}
          seed={{ page }}
          viewModel={{ ...settings, rows: 3 }}
          cellWidth={width}
          showStore={false}
        />
      ))}
    </>
  ),
  play: async ({ canvas, canvasElement }) => {
    await waitFor(() => expect(canvas.getAllByText("Difference 1 of 2")).toHaveLength(4));
    const bars = [...canvasElement.querySelectorAll<HTMLElement>(".ww-text-differences")];
    for (const bar of bars) {
      await expect(bar.scrollWidth).toBeLessThanOrEqual(bar.clientWidth);
      const tops = [...bar.children].map((part) => {
        const { top, height } = boxOf(part);
        return Math.round(top + height / 2);
      });
      await expect(Math.max(...tops) - Math.min(...tops)).toBeLessThan(3);
    }
  },
};
