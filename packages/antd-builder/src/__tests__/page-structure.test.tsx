/**
 * The page's structure as text with the page's widgets beside it (doc/ADR/0033-page-structure-as-text.md), on live
 * hooks and the real editor: the list hides and shows again, waits while the text is changed and says why, and never
 * loses the keyboard; what it changes is the session's, never something the editor's own Undo brings back.
 */
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { EditorView } from "@codemirror/view";
import { beforeAll, describe, expect, it } from "vitest";
import { getPath } from "@wirework/schema";
import { Customized, twoCounters, type CustomizedProps } from "./customized";

/** The editor is loaded when a text is first shown: once here, so that no test waits for the code. */
beforeAll(() => import("../structure-editor"));

const pending = () => screen.getByTestId("pending-changes").textContent;
const button = (name: string | RegExp) => screen.getByRole<HTMLButtonElement>("button", { name });
const rows = () =>
  screen
    .queryAllByTestId("list-row")
    .map((row) => `${row.textContent}${row.dataset["hidden"] === "true" ? " (hidden)" : ""}`);

async function open(props: CustomizedProps = {}) {
  render(<Customized text {...props} />);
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
    expect(pending()).toBe("1 change, not saved yet.");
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
    expect(rows()).toEqual(["VisitsHide", "ExtraRemove", "OrdersShow again (hidden)"]);
    expect(screen.getByTestId("page-structure-list-hint").textContent).toContain("it cannot be shown again");
    expect(strip()).not.toContain("cannot be shown again");

    fireEvent.click(button("Hide: Visits"));
    expect(strip()).not.toContain("cannot be shown again");
    fireEvent.click(button("Remove: Extra"));
    expect(rows()).toEqual(["VisitsShow again (hidden)", "ExtraShow again (hidden)", "OrdersShow again (hidden)"]);
    expect(strip()).toContain("Nothing is kept until you save. After that, this cannot be shown again: Extra.");
    fireEvent.click(button(/Undo/));
    expect(rows()).toEqual(["VisitsShow again (hidden)", "ExtraRemove", "OrdersShow again (hidden)"]);
    expect(strip()).not.toContain("cannot be shown again");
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
    expect(pending()).toBe("1 change, not saved yet.");
    expect(screen.getByTestId("page-structure-list-hint").textContent).toContain("cannot be used as it is");
    fireEvent.click(button(/Undo/));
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
    expect(pending()).toBe("1 change, not saved yet.");
  });

  it("regression: the Undo key takes back what was typed, and nothing from before the page changed under it", async () => {
    const { type, undoKey, text } = await open();
    const before = text();
    type("x");
    undoKey();
    expect(text()).toBe(before);

    type("y");
    fireEvent.click(button(/Undo/));
    undoKey();
    expect(text()).toBe(before);
    expect(pending()).toBe("No changes yet.");
  });

  it("regression: Redo brings the typed text back after Undo took it: the editor following is not somebody typing", async () => {
    const { type, text } = await open();
    const before = text();
    type("x");
    fireEvent.click(button(/Undo/));
    expect(text()).toBe(before);
    expect(button(/Redo/).disabled).toBe(false);
    fireEvent.click(button(/Redo/));
    await waitFor(() => expect(text()).toBe(`x${before}`));
  });
});
