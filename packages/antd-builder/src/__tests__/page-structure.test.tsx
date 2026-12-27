/**
 * The page's structure as text with the page's widgets beside it (doc/ADR/0033-page-structure-as-text.md), on live
 * hooks and the real editor: the list hides and shows again, waits while the text is changed and says why, and never
 * loses the keyboard; what it changes is the session's, never something the editor's own Undo brings back. What differs
 * from the saved layout is marked and counted at the text, so the strip says no number beside it; and a widget's form
 * that stands open under the text is led to, or asked about, before anything typed in it is lost.
 */
import type { ReactNode } from "react";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { EditorView } from "@codemirror/view";
import { ConfigProvider } from "antd";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { getPath } from "@wirework/schema";
import { reactionFieldId, settingFieldId } from "../widget-form";
import { Customized, twoCounters, type CustomizedProps } from "./customized";

/** The editor is loaded when a text is first shown, the dialogs with the first of them: once here, so that no test waits for the code. */
beforeAll(() => Promise.all([import("../structure-editor"), import("../customize-dialogs")]));

/** Without motions: jsdom never says that one has ended, and a question is gone only then. */
const unmoved = ({ children }: { children: ReactNode }) => (
  <ConfigProvider theme={{ token: { motion: false } }}>{children}</ConfigProvider>
);

const pending = () => screen.getByTestId("pending-changes").textContent;
const button = (name: string | RegExp) => screen.getByRole<HTMLButtonElement>("button", { name });
/** The strip's Undo: a difference in the text has one of its own, once it is drawn. */
const undo = () => fireEvent.click(screen.getByTestId("page-undo"));
const rows = () =>
  screen
    .queryAllByTestId("list-row")
    .map((row) => `${row.textContent}${row.dataset["hidden"] === "true" ? " (hidden)" : ""}`);

async function open(props: CustomizedProps = {}) {
  render(<Customized text {...props} />, { wrapper: unmoved });
  fireEvent.click(screen.getByTestId("page-edit"));
  const field = await screen.findByTestId("page-structure-text");
  const view = EditorView.findFromDOM(field);
  if (view === null) throw new Error("no editor in the page");
  return {
    text: () => view.state.doc.toString(),
    /** What the person types, at the text's start. */
    type: (insert: string) => act(() => view.dispatch({ changes: { from: 0, insert }, userEvent: "input.type" })),
    undoKey: () => fireEvent.keyDown(field, { key: "z", ctrlKey: true, keyCode: 90 }),
    line: () => view.state.doc.lineAt(view.state.selection.main.head).text.trim(),
  };
}

describe("the list beside the text", () => {
  it("lists the page's widgets by the words they say, and hides and shows one again in its row", async () => {
    const { text } = await open();
    const before = text();
    expect(rows()).toEqual(["VisitsHide", "OrdersHide"]);

    button("Hide: Visits").focus();
    fireEvent.click(button("Hide: Visits"));
    expect(pending()).toBe("Changes, not saved yet.");
    expect(rows()).toEqual(["VisitsShow again (hidden)", "OrdersHide"]);
    expect(text()).not.toContain('"visits"');
    // The same button, with the other word: the keyboard is where it was.
    expect(document.activeElement).toBe(button("Show again: Visits"));

    fireEvent.click(button("Show again: Visits"));
    expect(rows()).toEqual(["VisitsHide", "OrdersHide"]);
    expect(text()).toBe(before);
  });

  it("shows a widget's place in the text — on its name, and when it comes back", async () => {
    const { line } = await open();
    fireEvent.click(button("Orders"));
    expect(line()).toBe('"id": "orders",');
    fireEvent.click(button("Hide: Visits"));
    fireEvent.click(button("Show again: Visits"));
    expect(line()).toBe('"id": "visits",');

    // The text shown again later begins at its top, not at what was looked for before.
    fireEvent.click(button(/Visual editor/));
    fireEvent.click(button(/Text editor/));
    const again = EditorView.findFromDOM(screen.getByTestId("page-structure-text"));
    expect(again?.state.selection.main.head).toBe(0);
  });

  it("removes from the shared page, for everyone, and hands the keyboard to the next row — to the list with the last", async () => {
    await open({ target: "base" });
    expect(screen.getByTestId("page-structure-list-hint").textContent).toContain("off everyone's page");
    button("Remove: Visits").focus();
    fireEvent.click(button("Remove: Visits"));
    expect(rows()).toEqual(["OrdersRemove"]);
    expect(document.activeElement).toBe(button("Remove: Orders"));
    fireEvent.click(button("Remove: Orders"));
    expect(document.activeElement).toBe(screen.getByTestId("page-structure-list"));
  });

  it("regression: says Remove of what only the role's page has, and that it is gone after Save; Undo brings it back", async () => {
    const trees = twoCounters();
    const own = (id: string) => ({ id, widget: "counter", model: `widgets.${id}`, template: "default" });
    const admin = { engine: "list", cells: [own("visits"), own("extra")] };
    trees.viewModels.roles = { admin: { pages: { demo: { view: "admin", templates: { admin } } } } };
    trees.viewModels.widgets["extra"] = {
      default: { ...(getPath(trees, "viewModels.widgets.orders.default") as object), label: "Extra" },
    };
    const strip = () => screen.getByTestId("edit-banner").textContent;
    await open({ trees, target: { role: "admin" } });
    expect(rows()).toEqual(["VisitsHide", "OrdersShow again (hidden)", "ExtraRemove"]);
    expect(screen.getByTestId("page-structure-list-hint").textContent).toContain("it cannot be shown again");
    expect(strip()).not.toContain("cannot be shown again");

    fireEvent.click(button("Hide: Visits"));
    expect(strip()).not.toContain("cannot be shown again");
    fireEvent.click(button("Remove: Extra"));
    expect(rows()).toEqual(["VisitsShow again (hidden)", "OrdersShow again (hidden)", "ExtraShow again (hidden)"]);
    expect(strip()).toContain("Nothing is kept until you save. After that, this cannot be shown again: Extra.");
    undo();
    expect(rows()).toEqual(["VisitsShow again (hidden)", "OrdersShow again (hidden)", "ExtraRemove"]);
    expect(strip()).not.toContain("cannot be shown again");
  });

  it("regression: lists a widget that was hidden before the text was opened where it stands, not at the end", async () => {
    await open();
    fireEvent.click(button(/Visual editor/));
    fireEvent.click(button("Take off visits"));
    fireEvent.click(button(/Text editor/));
    await screen.findByTestId("page-structure-list");
    expect(rows()).toEqual(["VisitsShow again (hidden)", "OrdersHide"]);
    undo();
    expect(rows()).toEqual(["VisitsHide", "OrdersHide"]);
  });

  it("regression: lists a widget that Undo brings back on everyone's page where it stands in the text, too", async () => {
    const trees = twoCounters();
    const [first, second] = trees.viewModels.pages["demo"]?.["default"]?.["cells"] as object[];
    const three = { engine: "list", cells: [first, second, { ...second, id: "last" }] };
    trees.viewModels.pages["demo"] = { default: three };
    await open({ trees, target: "base" });
    fireEvent.click(button(/Visual editor/));
    fireEvent.click(button("Take off visits"));
    fireEvent.click(button("Take off orders"));
    fireEvent.click(button(/Text editor/));
    await screen.findByTestId("page-structure-list");
    const listed = () => screen.getAllByTestId("list-row").map((row) => row.dataset["cell"]);
    expect(listed()).toEqual(["last"]);
    undo();
    undo();
    expect(listed()).toEqual(["visits", "orders", "last"]);
  });

  it("regression: calls a widget by the words just typed in its form, which stands open under the text", async () => {
    await open({ forms: true });
    fireEvent.click(button(/Visual editor/));
    fireEvent.click(button("Edit visits"));
    fireEvent.change(screen.getByTestId(settingFieldId("label")), { target: { value: "Guests" } });
    fireEvent.click(button(/Text editor/));
    await screen.findByTestId("page-structure-list");
    expect(rows()).toEqual(["GuestsHide", "OrdersHide"]);
    expect(pending()).toBe("Settings of a widget, not saved yet.");
  });

  it("regression: says that there is nothing on an empty page", async () => {
    await open({
      trees: {
        viewModels: { pages: { demo: { default: { engine: "list", cells: [] } } }, widgets: {} },
        userViewModels: {},
      },
    });
    expect(screen.getByTestId("page-structure-list").textContent).toBe("On this pageThere is nothing here yet.");
  });

  it("waits while the text is changed, says why, and takes part again after Undo", async () => {
    const { type, text } = await open();
    const before = text();
    type("\n");
    // Another way to write the same page is no change of it, but the list's would be of another text.
    expect(button("Hide: Visits").disabled).toBe(true);
    expect(screen.getByTestId("page-structure-list-hint").textContent).toContain("You changed the text");
    type("x");
    expect(pending()).toBe("Changes, not saved yet.");
    expect(screen.getByTestId("page-structure-list-hint").textContent).toContain("cannot be used as it is");
    undo();
    expect(text()).toBe(before);
    expect(pending()).toBe("No changes yet.");
    expect(button("Hide: Visits").disabled).toBe(false);
  });

  it("is not there for a host that does not give the session", async () => {
    await open({ tellsSession: false });
    expect(screen.queryByTestId("page-structure-list")).toBeNull();
  });
});

describe("two histories, the session's and the editor's", () => {
  it("regression: the Undo key in the text does not bring back what the list changed, as one change more", async () => {
    const { undoKey, text } = await open();
    fireEvent.click(button("Hide: Visits"));
    const hidden = text();
    undoKey();
    expect(text()).toBe(hidden);
    expect(pending()).toBe("Changes, not saved yet.");
  });

  it("regression: the Undo key takes back what was typed, and nothing from before the page changed under it", async () => {
    const { type, undoKey, text } = await open();
    const before = text();
    type("x");
    undoKey();
    expect(text()).toBe(before);

    type("y");
    undo();
    undoKey();
    expect(text()).toBe(before);
    expect(pending()).toBe("No changes yet.");

    // … nor is what was written over put in a second time, where the strip's Undo has brought it back.
    write(listOf("orders"));
    fireEvent.click(button(/^undo Undo/));
    undoKey();
    expect(text()).toBe(before);
    expect(pending()).toBe("No changes yet.");
  });

  it("regression: Redo brings the typed text back after Undo took it: the editor following is not somebody typing", async () => {
    const { type, text } = await open();
    const before = text();
    type("x");
    undo();
    expect(text()).toBe(before);
    expect(button(/Redo/).disabled).toBe(false);
    fireEvent.click(button(/Redo/));
    await waitFor(() => expect(text()).toBe(`x${before}`));
  });
});

/** The whole text put in place of what the editor shows, as a paste does it. */
const write = (value: unknown) => {
  const view = EditorView.findFromDOM(screen.getByTestId("page-structure-text"));
  if (view === null) throw new Error("no editor in the page");
  const insert = typeof value === "string" ? value : JSON.stringify(value, null, 2);
  act(() => view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert }, userEvent: "input.paste" }));
};
const cellNamed = (id: string) => ({ id, widget: "counter", model: `widgets.${id}`, template: "default" });
const listOf = (...ids: string[]) => ({ engine: "list", cells: ids.map(cellNamed) });
const differences = () => screen.getByTestId("structure-differences").textContent;

describe("what differs, in the text and around it", () => {
  it("regression: hidden in the list a widget is marked as removed; put back at its mark, the list has it again", async () => {
    await open();
    fireEvent.click(button("Hide: Visits"));
    expect(differences()).toBe("1 difference from the saved layout");
    fireEvent.click(await screen.findByRole("button", { name: /^Undo what was removed/ }));
    expect(differences()).toBe("Nothing differs from the saved layout");
    expect(rows()).toEqual(["VisitsHide", "OrdersHide"]);
    expect(button("Hide: Visits").disabled).toBe(false);
    expect(pending()).toBe("No changes yet.");
    // Two ways back, each for its own: the text's brings its last step again, the strip's the edit's.
    fireEvent.click(button(/^Bring back/));
    expect(differences()).toBe("Difference 1 of 1");
    fireEvent.click(button(/^undo Undo/));
    expect(differences()).toBe("Nothing differs from the saved layout");
    fireEvent.click(button(/^undo Undo/));
    expect(rows()).toEqual(["VisitsShow again (hidden)", "OrdersHide"]);
  });

  it("frames the line a name showed, until the caret goes on", async () => {
    await open();
    const framed = () => [...document.querySelectorAll(".ww-structure-found")].map((line) => line.textContent.trim());
    fireEvent.click(button("Hide: Visits"));
    fireEvent.click(button("Orders"));
    expect(framed()).toEqual(['"id": "orders",']);
    fireEvent.click(button("Next difference"));
    expect(framed()).toEqual([]);
  });

  it("says no number in the strip and its questions, but what the text does not show", async () => {
    await open({ forms: true, target: "base" });
    const compare = button(/Compare side by side/);
    expect(compare.disabled).toBe(true);
    write(JSON.stringify(listOf("visits", "orders")));
    expect(pending()).toBe("The text differs, the page does not.");
    expect(compare.disabled).toBe(false);
    write(listOf("orders"));
    expect(pending()).toBe("Changes, not saved yet.");
    fireEvent.click(button("Discard"));
    const question = await screen.findByRole("dialog");
    expect(question.textContent).toContain("Discard unsaved changes?");
    fireEvent.click(within(question).getByRole("button", { name: "Discard changes" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());

    fireEvent.click(screen.getByTestId("page-edit"));
    fireEvent.click(button(/Visual editor/));
    fireEvent.click(button("Edit visits"));
    fireEvent.change(screen.getByTestId(settingFieldId("label")), { target: { value: "Guests" } });
    expect(pending()).toBe("1 change, not saved yet.");
    fireEvent.click(button(/Text editor/));
    expect(differences()).toBe("Nothing differs from the saved layout");
    expect(pending()).toBe("Settings of a widget, not saved yet.");
  });

  it("locks both ways to save while the text has a mistake, for the one reason, and takes the text into a new version", async () => {
    const onCommit = vi.fn();
    await open({ onCommit });
    write("{");
    const ways = ["Save for me", "Other ways to save"].map((name) => button(name));
    const reason = screen.getByTestId("page-structure-problem");
    expect(reason.textContent).not.toBe("");
    expect(ways.map((way) => [way.disabled, way.getAttribute("aria-describedby")])).toEqual([
      [true, reason.id],
      [true, reason.id],
    ]);
    write(listOf("orders"));
    expect(ways.map((way) => way.disabled)).toEqual([false, false]);
    fireEvent.click(button("Other ways to save"));
    fireEvent.click(await screen.findByTestId("save-as-new"));
    fireEvent.change(await screen.findByTestId("view-name"), { target: { value: "short" } });
    fireEvent.click(screen.getByTestId("view-apply"));
    await waitFor(() => expect(onCommit).toHaveBeenCalledTimes(1));
    expect(getPath(onCommit.mock.calls[0]?.[0], "userViewModels.pages.demo.templates")).toEqual({
      short: listOf("orders"),
    });
  });

  it("says none in the question before a view is deleted, nor where a step up cannot save any more", async () => {
    const goUp = vi.fn();
    const mine = { view: "mine", templates: { mine: listOf("visits", "orders") } };
    const props: CustomizedProps = { text: true, trees: twoCounters({ pages: { demo: mine } }), goUp };
    const { rerender } = render(<Customized {...props} />, { wrapper: unmoved });
    fireEvent.click(screen.getByTestId("page-edit"));
    await screen.findByTestId("page-structure-text");
    write(listOf("orders"));
    fireEvent.click(button("More actions"));
    fireEvent.click(await screen.findByText("Delete version…"));
    const deleting = await screen.findByRole("dialog");
    expect(deleting.textContent).toContain("and the unsaved changes of your open edit are discarded");
    fireEvent.click(within(deleting).getByRole("button", { name: "Keep it" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());

    rerender(<Customized {...props} editLock="permission" />);
    fireEvent.click(button("demo"));
    expect((await screen.findByRole("dialog")).textContent).toContain("Discard unsaved changes?");
    expect(goUp).not.toHaveBeenCalled();
  });
});

describe("a form that stands open under the text", () => {
  /** The settings of "Visits" are typed and not finished, and the text is over them. */
  const unfinishedUnder = async (value?: unknown, props: CustomizedProps = {}) => {
    const onCommit = vi.fn();
    render(<Customized text forms target="base" onCommit={onCommit} {...props} />, { wrapper: unmoved });
    fireEvent.click(screen.getByTestId("page-edit"));
    fireEvent.click(button(/Visual editor/));
    fireEvent.click(button("Edit visits"));
    fireEvent.change(screen.getByTestId(reactionFieldId("changed", "set")), { target: { value: "" } });
    fireEvent.click(button(/Text editor/));
    await screen.findByTestId("page-structure-text");
    if (value !== undefined) write(value);
    return onCommit;
  };
  const needed = () => screen.queryByTestId("widget-save-missing");
  const inText = () => screen.queryByTestId("page-structure") !== null;
  const answer = async (name: string) => {
    const question = await screen.findByRole("dialog");
    expect(question.textContent).toContain("Close the settings of “Visits”?");
    expect(question.textContent).toContain("is not finished, so it would be lost");
    fireEvent.click(within(question).getByRole("button", { name }));
    await waitFor(() => expect(question.isConnected).toBe(false));
  };
  const saveAs = async () => {
    fireEvent.click(button("More actions"));
    fireEvent.click(await screen.findByText("Save as a new version…"));
  };

  it("regression: is where Save leads, with what the text changed: nothing is saved without it", async () => {
    const onCommit = await unfinishedUnder(listOf("orders", "visits"));
    fireEvent.click(button("Save for everyone"));
    expect(inText()).toBe(false);
    expect(document.activeElement).toBe(needed());
    expect(onCommit).not.toHaveBeenCalled();
    expect(screen.queryByText(/^Saved/)).toBeNull();
  });

  it("regression: is where a copy under a name leads, too", async () => {
    await unfinishedUnder();
    await saveAs();
    await waitFor(() => expect(document.activeElement).toBe(needed()));
    expect(inText()).toBe(false);
    expect(screen.queryByTestId("view-name")).toBeNull();
  });

  it("regression: is asked about before a text that takes its widget away is shown, saved or copied", async () => {
    const onCommit = await unfinishedUnder(listOf("orders"));
    fireEvent.click(button(/Visual editor/));
    await answer("Keep editing");
    expect(inText()).toBe(true);
    await saveAs();
    await answer("Keep editing");
    expect(screen.queryByTestId("view-name")).toBeNull();
    fireEvent.click(button("Save for everyone"));
    await answer("Keep editing");
    expect(onCommit).not.toHaveBeenCalled();
    fireEvent.click(button("Save for everyone"));
    await answer("Close the settings");
    expect(onCommit).toHaveBeenCalledTimes(1);
    expect(getPath(onCommit.mock.calls[0]?.[0], "viewModels.pages.demo.default")).toEqual(listOf("orders"));
  });

  it("is asked about before a step up, which saves on its way and asks about that next", async () => {
    const goUp = vi.fn();
    await unfinishedUnder(listOf("orders"), { goUp });
    fireEvent.click(button("demo"));
    await answer("Keep editing");
    fireEvent.click(button("demo"));
    await answer("Close the settings");
    const next = await screen.findByRole("dialog");
    expect(next.textContent).toContain("Save what you changed before you go on?");
    expect(goUp).not.toHaveBeenCalled();
    fireEvent.click(within(next).getByRole("button", { name: "Save for everyone" }));
    expect(goUp).toHaveBeenCalledTimes(1);
  });

  it("closes with the widget once that is answered", async () => {
    await unfinishedUnder(listOf("orders"));
    fireEvent.click(button(/Visual editor/));
    await answer("Close the settings");
    expect(inText()).toBe(false);
    expect(needed()).toBeNull();
    expect(pending()).toBe("1 change, not saved yet.");
  });
});
