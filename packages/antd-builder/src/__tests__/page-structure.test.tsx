/**
 * The page's structure as text (doc/ADR/0033-page-structure-as-text.md), on live hooks and the real editor: a widget
 * hidden on the page is out of the text, and in it again when it is shown again; what the session changes is never
 * something the editor's own Undo brings back. What differs from the saved layout is marked and counted at the text, so
 * the strip says no number beside it; and a widget's form that stands open under the text is led to, or asked about,
 * before anything typed in it is lost.
 */
import type { ReactNode } from "react";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { EditorView } from "@codemirror/view";
import { ConfigProvider } from "antd";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { getPath } from "@wirework/schema";
import { reactionFieldId, settingFieldId } from "../widget-form";
import { Customized, twoCounters, type CustomizedProps } from "./customized";
import { findQuestion } from "./in-dialog";

/** The editor is loaded when a text is first shown, the dialogs with the first of them: once here, so that no test waits for the code. */
beforeAll(() => Promise.all([import("../structure-editor"), import("../customize-dialogs")]));

/** Without motions: jsdom never says that one has ended, and a question is gone only then. */
const unmoved = ({ children }: { children: ReactNode }) => (
  <ConfigProvider theme={{ token: { motion: false } }}>{children}</ConfigProvider>
);

const pending = () => screen.getByTestId("pending-changes").textContent;
/** `under`: the page is there under its text, unseen. */
const button = (name: string | RegExp, under = false) =>
  screen.getByRole<HTMLButtonElement>("button", { name, hidden: under });
/** The strip's Undo: a difference in the text has one of its own, once it is drawn. */
const undo = () => fireEvent.click(screen.getByTestId("page-undo"));

/** The editor as it stands now: the text shown again is a new one. */
function shownText() {
  const view = EditorView.findFromDOM(screen.getByTestId("page-structure-text"));
  if (view === null) throw new Error("no editor in the page");
  return view;
}
const text = () => shownText().state.doc.toString();

async function open(props: CustomizedProps = {}) {
  render(<Customized text {...props} />, { wrapper: unmoved });
  fireEvent.click(screen.getByTestId("page-edit"));
  await screen.findByTestId("page-structure-text");
}
/** What the person types, at the text's start. */
const type = (insert: string) =>
  act(() => shownText().dispatch({ changes: { from: 0, insert }, userEvent: "input.type" }));
const undoKey = () =>
  fireEvent.keyDown(screen.getByTestId("page-structure-text"), { key: "z", ctrlKey: true, keyCode: 90 });

/** Something done on the page itself, between two looks at the text. */
const onThePage = (work: () => void) => {
  fireEvent.click(button(/Visual editor/));
  work();
  fireEvent.click(button(/Text editor/));
};
const hide = (...ids: string[]) => onThePage(() => ids.forEach((id) => fireEvent.click(button(`Take off ${id}`))));

describe("a widget hidden on the page, and the text", () => {
  it("is out of the text, and in it word for word as before once it is shown again", async () => {
    await open();
    const before = text();
    hide("visits");
    expect(pending()).toBe("Changes, not saved yet.");
    expect(text()).not.toContain('"visits"');

    fireEvent.click(button(/Visual editor/));
    fireEvent.click(button(/Hidden \(1\)/));
    fireEvent.click(await screen.findByRole("menuitem", { name: /Visits/ }));
    fireEvent.click(button(/Text editor/));
    expect(text()).toBe(before);
    expect(pending()).toBe("No changes yet.");
  });

  it("regression: the strip says over the text, too, what cannot be shown again after Save; Undo takes that back", async () => {
    const trees = twoCounters();
    const own = (id: string) => ({ id, widget: "counter", model: `widgets.${id}`, template: "default" });
    const admin = { engine: "list", cells: [own("visits"), own("extra")] };
    trees.viewModels.roles = { admin: { pages: { demo: { view: "admin", templates: { admin } } } } };
    trees.viewModels.widgets["extra"] = {
      default: { ...(getPath(trees, "viewModels.widgets.orders.default") as object), label: "Extra" },
    };
    const strip = () => screen.getByTestId("edit-banner").textContent;
    await open({ trees, target: { role: "admin" } });
    expect(strip()).not.toContain("cannot be shown again");
    hide("visits");
    expect(strip()).not.toContain("cannot be shown again");
    hide("extra");
    expect(strip()).toContain("Nothing is kept until you save. After that, this cannot be shown again: Extra.");
    undo();
    expect(text()).toContain('"extra"');
    expect(strip()).not.toContain("cannot be shown again");
  });
});

describe("two histories, the session's and the editor's", () => {
  it("regression: the Undo key in the text does not take back what the strip's Undo and Redo did, as one change more", async () => {
    await open();
    const before = text();
    hide("visits");
    const hidden = text();
    undo();
    undoKey();
    expect(text()).toBe(before);
    expect(pending()).toBe("No changes yet.");

    fireEvent.click(button(/Redo/));
    undoKey();
    expect(text()).toBe(hidden);
    expect(pending()).toBe("Changes, not saved yet.");
  });

  it("regression: the Undo key takes back what was typed, and nothing from before the page changed under it", async () => {
    await open();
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
    await open();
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
  const view = shownText();
  const insert = typeof value === "string" ? value : JSON.stringify(value, null, 2);
  act(() => view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert }, userEvent: "input.paste" }));
};
const cellNamed = (id: string) => ({ id, widget: "counter", model: `widgets.${id}`, template: "default" });
const listOf = (...ids: string[]) => ({ engine: "list", cells: ids.map(cellNamed) });
const differences = () => screen.getByTestId("structure-differences").textContent;

describe("what differs, in the text and around it", () => {
  it("regression: a widget hidden on the page is marked as removed; put back at its mark, it is on the page again", async () => {
    await open();
    hide("visits");
    // The text opens at it.
    expect(differences()).toBe("Difference 1 of 1");
    fireEvent.click(await screen.findByRole("button", { name: /^Undo what was removed/ }));
    expect(differences()).toBe("Nothing differs from the saved layout");
    expect(pending()).toBe("No changes yet.");
    expect(button(/^Take off visits/, true)).toBeTruthy();
    // Two ways back, each for its own: the text's brings its last step again, the strip's the edit's.
    fireEvent.click(button(/^Bring back/));
    expect(differences()).toBe("Difference 1 of 1");
    fireEvent.click(button(/^undo Undo/));
    expect(differences()).toBe("Nothing differs from the saved layout");
    fireEvent.click(button(/^undo Undo/));
    expect(text()).not.toContain('"visits"');
    expect(button(/^Take off/, true).textContent).toBe("Take off orders");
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
    fireEvent.click(button("Back to demo"));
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
    const question = await findQuestion();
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
    fireEvent.click(button("Back to demo"));
    await answer("Keep editing");
    fireEvent.click(button("Back to demo"));
    await answer("Close the settings");
    const next = await findQuestion();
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
