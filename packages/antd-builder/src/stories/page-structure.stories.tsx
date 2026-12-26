import { useState } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, fn, userEvent as events, waitFor, within } from "storybook/test";
import {
  DEFAULT_BUILDER_NAMING,
  usePageEditing,
  usePageStructure,
  usePageToolbar,
  type Commit,
  type EditableTrees,
} from "@wirework/builder";
import { CustomizeBar } from "../customize-bar";
import { PageStructure } from "../page-structure";
import { actions, counter, layoutEngines, registryWith, treesWithViews } from "../__tests__/fixtures";

interface Args {
  onCommit: (change: unknown) => void;
  trees?: () => EditableTrees;
}

const registry = registryWith(counter);
const engines = layoutEngines();
const noActions = actions();

/** The bar and the page on live hooks, the shared page edited: a commit lands in local state, as it would in a store. */
function Customized({ onCommit, trees: start = treesWithViews }: Args) {
  const [trees, setTrees] = useState<EditableTrees>(start);
  const commit: Commit = (change) => {
    onCommit(change);
    setTrees((current) => ({ ...current, ...change }));
  };
  const editing = usePageEditing({
    commit,
    canEdit: true,
    registry,
    layoutEngines: engines,
    actions: noActions,
    page: "demo",
    target: "base",
    trees,
    naming: DEFAULT_BUILDER_NAMING,
  });
  const structure = usePageStructure(editing);
  const toolbar = usePageToolbar({
    page: "demo",
    engines: ["list"],
    engine: "list",
    engineLock: "configured",
    onSelectEngine: () => undefined,
    editing: editing.editing,
    pendingChanges: structure.pendingChanges,
    editLock: undefined,
    onEdit: structure.edit,
    onSave: structure.save,
    onCancel: editing.cancel,
    overlay: false,
    overlayLock: undefined,
    onToggleOverlay: () => undefined,
    target: "base",
  });
  return (
    <>
      <CustomizeBar toolbar={toolbar} structure={structure} />
      <PageStructure structure={structure}>
        <p>The page: {editing.cells.length} cell(s)</p>
      </PageStructure>
    </>
  );
}

/** The page's structure as text: what Edit layout opens on, with Copy and Edit by drag and drop in the banner. */
const meta = {
  title: "Builder/PageStructure",
  args: { onCommit: fn() },
  render: (args) => <Customized {...args} />,
} satisfies Meta<Args>;

export default meta;
type Story = StoryObj<typeof meta>;

/** Edit layout shows the structure in the page's place; Edit by drag and drop shows the page, still being edited. */
export const OpensOnTheStructure: Story = {
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: /Edit layout/ }));
    const text = await canvas.findByRole("textbox", { name: "The page's structure" });
    await expect(text).toHaveTextContent('"widget": "counter"');
    await expect(canvas.getByText(/The page:/)).not.toBeVisible();
    await userEvent.click(canvas.getByRole("button", { name: /Edit by drag and drop/ }));
    await expect(canvas.getByText("The page: 1 cell(s)")).toBeVisible();
    await expect(canvas.queryByRole("textbox")).toBeNull();
    await expect(canvas.getByRole("button", { name: /Edit as text/ })).toBeVisible();
  },
};

/** A text the page cannot take says why under the banner's buttons, and Save waits until it is put right. */
export const ATextWithAProblem: Story = {
  play: async ({ canvas, userEvent, args }) => {
    await userEvent.click(canvas.getByRole("button", { name: /Edit layout/ }));
    const text = await canvas.findByRole("textbox", { name: "The page's structure" });
    await userEvent.click(text);
    await userEvent.keyboard("x");
    await waitFor(() =>
      expect(canvas.getByTestId("page-structure-problem")).toHaveTextContent("The text is not valid JSON"),
    );
    await expect(canvas.getByTestId("page-save")).toBeDisabled();
    await expect(canvas.getByTestId("pending-changes")).toHaveTextContent("1 unsaved change");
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

/* ---- what changed since the layout was saved ---- */

const cellOf = (id: string) => ({ id, widget: "counter", model: "widgets.c1", template: "default" });
const layoutOf = (...ids: string[]) => ({ engine: "list", cells: ids.map(cellOf) });
const textOf = (...ids: string[]) => JSON.stringify(layoutOf(...ids), null, 2);
/** A page of four cells: enough for changes that are apart from each other. */
const fourCells = (): EditableTrees => {
  const { viewModels, userViewModels } = treesWithViews();
  return {
    viewModels: { ...viewModels, pages: { demo: { default: layoutOf("one", "two", "three", "four") } } },
    userViewModels,
  };
};
/** "one" under another name, "two" taken out, "new" put in before "four". */
const CHANGED = textOf("uno", "three", "new", "four");

type Canvas = Pick<ReturnType<typeof within>, "findByRole" | "queryAllByRole">;
const field = (canvas: Canvas) => canvas.findByRole("textbox", { name: "The page's structure" });
const undoButtons = (canvas: Canvas): HTMLElement[] => canvas.queryAllByRole("button", { name: /^Undo / });
/** The lines marked as a kind of change, as a person reads them. */
const marked = (text: HTMLElement, kind: string) =>
  [...text.querySelectorAll(`[data-change="${kind}"]`)].map((line) => line.textContent);
/** The characters marked inside the changed lines: CodeMirror's documented class name. */
const characters = (text: HTMLElement) =>
  [...text.querySelectorAll('[data-change="changed"] .cm-changedText')].map((part) => part.textContent);

/** The whole text replaced: everything selected — with the key of either system —, the new text put over it. */
async function write(text: HTMLElement, content: string) {
  await events.click(text);
  await events.keyboard("{Control>}a{/Control}{Meta>}a{/Meta}");
  await events.paste(content);
}
const undoKey = () => events.keyboard("{Control>}z{/Control}{Meta>}z{/Meta}");

/** What "select all, copy" takes from the text. */
async function copied(text: HTMLElement): Promise<string> {
  await events.click(text);
  await events.keyboard("{Control>}a{/Control}{Meta>}a{/Meta}");
  const clipboardData = new DataTransfer();
  text.dispatchEvent(new ClipboardEvent("copy", { clipboardData, bubbles: true, cancelable: true }));
  return clipboardData.getData("text/plain");
}

/** Every group of changed lines is marked by its kind, says which lines it is about, and is put back alone. */
export const WhatChangedIsMarked: Story = {
  args: { trees: fourCells },
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: /Edit layout/ }));
    const text = await field(canvas);
    await expect(undoButtons(canvas)).toHaveLength(0);
    await expect(text.querySelectorAll("[data-change]")).toHaveLength(0);
    await expect(canvas.getByTestId("structure-differences")).toBeEmptyDOMElement();

    await write(text, CHANGED);
    await waitFor(() =>
      expect(undoButtons(canvas).map((button) => button.getAttribute("aria-label"))).toEqual([
        "Undo the change in line 5",
        "Undo what was removed before line 10",
        "Undo what was added in lines 16–21",
      ]),
    );
    await expect(canvas.getByTestId("structure-differences")).toHaveTextContent("3 differences from the saved layout");
    await expect(marked(text, "changed")).toEqual(['      "id": "uno",']);
    await expect(characters(text)).toEqual(["uno"]);
    await expect(marked(text, "added")).toHaveLength(6);
    await expect(marked(text, "removed").join()).toContain('"id": "one"');
    await expect(marked(text, "removed").join()).toContain('"id": "two"');
    // What was removed is shown, and is no part of the text: it is never copied.
    await expect(await copied(text)).toBe(CHANGED);

    // The second one back: the others stay, and the undo key takes it back.
    await userEvent.click(canvas.getByRole("button", { name: /^Undo what was removed/ }));
    await waitFor(() => expect(undoButtons(canvas)).toHaveLength(2));
    await expect(await copied(text)).toBe(textOf("uno", "two", "three", "new", "four"));
    await undoKey();
    await expect(await copied(text)).toBe(CHANGED);
    await waitFor(() => expect(undoButtons(canvas)).toHaveLength(3));

    // One after the other, with the keyboard: the caret is in the text again after each, and at the end nothing is marked.
    for (const left of [2, 1, 0]) {
      undoButtons(canvas)[0]?.focus();
      await userEvent.keyboard("{Enter}");
      await waitFor(() => expect(undoButtons(canvas)).toHaveLength(left));
      await expect(text).toHaveFocus();
    }
    await expect(text.querySelectorAll("[data-change]")).toHaveLength(0);
    await expect(canvas.getByTestId("structure-differences")).toBeEmptyDOMElement();
    await expect(canvas.getByTestId("pending-changes")).toHaveTextContent("No changes yet");
  },
};

/** What was changed on the page before is marked in the text too, and a text that is no JSON is compared as any other. */
export const ChangesBeforeTheText: Story = {
  args: { trees: fourCells },
  play: async ({ canvas, userEvent, args }) => {
    await userEvent.click(canvas.getByRole("button", { name: /Edit layout/ }));
    await write(await field(canvas), textOf("one", "three", "four"));
    await userEvent.click(canvas.getByRole("button", { name: /Edit by drag and drop/ }));
    await userEvent.click(canvas.getByRole("button", { name: /Edit as text/ }));
    const text = await field(canvas);
    await waitFor(() => expect(marked(text, "removed").join()).toContain('"id": "two"'));
    await userEvent.click(text);
    await userEvent.keyboard("x");
    await waitFor(() => expect(canvas.getByTestId("page-structure-problem")).toHaveTextContent("is not valid JSON"));
    await waitFor(() => expect(undoButtons(canvas)).toHaveLength(2));
    // The line that broke the text put back: the text is whole again, and saved. The next edit starts with no marks.
    const broken = undoButtons(canvas).find((button) => button.dataset["kind"] === "changed");
    if (broken === undefined) throw new Error("the broken line has no undo");
    await userEvent.click(broken);
    await waitFor(() => expect(canvas.getByTestId("page-structure-problem")).toBeEmptyDOMElement());
    await userEvent.click(canvas.getByRole("button", { name: "Save changes" }));
    await expect(args.onCommit).toHaveBeenCalledTimes(1);
    await userEvent.click(canvas.getByRole("button", { name: /Edit layout/ }));
    await expect((await field(canvas)).querySelectorAll("[data-change]")).toHaveLength(0);
    await expect(undoButtons(canvas)).toHaveLength(0);
  },
};
