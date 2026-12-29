/**
 * The line that says where one is inside a widget (doc/ADR/0009-containers.md), on live hooks: a page with a card in a
 * card in a card. The way back is a button that names the layout it leads to and a name for every level; going there
 * saves nothing and loses nothing; what cannot come along is said; and one who is led up, because the widget is gone, is
 * told so.
 */
import type { ReactNode } from "react";
import { act, createEvent, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { EditorView } from "@codemirror/view";
import { ConfigProvider } from "antd";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { getPath } from "@wirework/schema";
import { itemFieldId, reactionFieldId } from "../widget-form";
import { Customized, nestedCards, type CustomizedProps } from "./customized";
import { findQuestion, openStep } from "./in-dialog";

/** The editor and the dialogs are loaded when they are first shown: once here, so that no test waits for the code. */
beforeAll(() => Promise.all([import("../structure-editor"), import("../customize-dialogs")]));

/** Without motions: jsdom never says that one has ended, and a question is gone only then. */
const unmoved = ({ children }: { children: ReactNode }) => (
  <ConfigProvider theme={{ token: { motion: false } }}>{children}</ConfigProvider>
);

const button = (name: string | RegExp) => screen.getByRole<HTMLButtonElement>("button", { name });
const press = (name: string | RegExp) => fireEvent.click(button(name));
const way = () => screen.queryByTestId("layout-way");
const names = () => screen.getAllByTestId("layout-crumb").map((crumb) => crumb.textContent);
const pending = () => screen.getByTestId("pending-changes").textContent;
const said = async (text: string | RegExp) => {
  await waitFor(() => expect(screen.getByText(text)).toBeTruthy());
};

function open(props: CustomizedProps = {}) {
  const view = render(<Customized cards {...props} />, { wrapper: unmoved });
  fireEvent.click(screen.getByTestId("page-edit"));
  return view;
}
const placed = (id: string) => ({ id, widget: "counter", model: `widgets.${id}`, template: "default" });
const goInto = (...ids: string[]) => ids.forEach((id) => press(`Edit content of ${id}`));

/** The page as somebody else saves it: without the card one can go into. */
const withoutTheCard = () => {
  const trees = nestedCards();
  const page = trees.viewModels.pages["demo"]?.["default"];
  Object.assign(page ?? {}, {
    cells: [placed("visits")],
  });
  return trees;
};

describe("the way back from inside a widget", () => {
  it("is a button that names where it leads, and the widgets by their own names", () => {
    open();
    expect(way()).toBeNull();
    goInto("team");
    expect(button("Back to The page")).toBeTruthy();
    expect(names()).toEqual(["The page", "Team"]);
    expect(screen.getAllByTestId("layout-crumb").at(-1)?.getAttribute("aria-current")).toBe("page");
    goInto("numbers");
    expect(names()).toEqual(["The page", "Team", "Numbers"]);
    press("Back to Team");
    expect(names()).toEqual(["The page", "Team"]);
    press("Back to The page");
    expect(way()).toBeNull();
    expect(button("Take off visits")).toBeTruthy();
  });

  it("keeps the edit: nothing is asked or saved on the way, and one Save writes both layouts and shows the page", () => {
    const onCommit = vi.fn();
    open({ target: "base", onCommit });
    press("Take off visits");
    goInto("team");
    press("Take off orders");
    expect(pending()).toBe("2 changes, not saved yet.");
    press("Back to The page");
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(onCommit).not.toHaveBeenCalled();
    expect(pending()).toBe("2 changes, not saved yet.");
    goInto("team");
    press("Save for everyone");
    expect(onCommit).toHaveBeenCalledTimes(1);
    const written = onCommit.mock.calls[0]?.[0];
    expect(getPath(written, "viewModels.pages.demo.default.cells")).toHaveLength(1);
    expect(getPath(written, "viewModels.widgets.team.default.content.cells")).toHaveLength(1);
    expect(way()).toBeNull();
    expect(screen.queryByTestId("edit-banner")).toBeNull();
    expect(button("Take off team")).toBeTruthy();
  });

  it("leads from a name to its level, and is a link for whoever wants it in another tab", () => {
    open();
    goInto("team", "numbers");
    const first = screen.getAllByTestId("layout-crumb").at(0);
    if (first === undefined) throw new Error("no names");
    // What is left to the browser: jsdom has no other tab to open, so it is stopped here, after the page had its say.
    const left: boolean[] = [];
    const browser = (event: MouseEvent) => {
      left.push(!event.defaultPrevented);
      event.preventDefault();
    };
    window.addEventListener("click", browser);
    fireEvent.click(first, { ctrlKey: true });
    window.removeEventListener("click", browser);
    expect(left).toEqual([true]);
    expect(first.getAttribute("href")).toBe("");
    expect(names()).toEqual(["The page", "Team", "Numbers"]);
  });

  it("a plain press on a name goes there, and leaves the page where it is", () => {
    open();
    goInto("team", "numbers");
    const [first] = screen.getAllByTestId("layout-crumb");
    if (first === undefined) throw new Error("no names");
    const click = createEvent.click(first);
    fireEvent(first, click);
    expect(click.defaultPrevented).toBe(true);
    expect(way()).toBeNull();
  });

  it("has every name whole in its title, for the line cuts a long one", () => {
    open();
    goInto("team", "numbers");
    expect(screen.getAllByTestId("layout-crumb").map(({ title }) => title)).toEqual(["The page", "Team", "Numbers"]);
    expect(button("Back to Team").title).toBe("Back to Team");
  });

  it("folds the middle of a long way behind three dots, which lead there", async () => {
    open();
    goInto("team", "numbers", "details");
    expect(names()).toEqual(["The page", "Numbers", "Details"]);
    fireEvent.click(button("The levels between"));
    const between = await screen.findAllByTestId("layout-crumb-between");
    expect(between.map((entry) => entry.textContent)).toEqual(["Team"]);
    fireEvent.click(screen.getByTestId("layout-crumb-between"));
    expect(names()).toEqual(["The page", "Team"]);
  });
});

describe("the strip inside a widget", () => {
  it("says what is changed there, and for whom", () => {
    open();
    expect(screen.getByTestId("edit-banner").textContent).toContain("You are changing this page for yourself.");
    goInto("team");
    expect(screen.getByTestId("edit-banner").textContent).toContain(
      "You are changing what is inside “Team” for yourself.",
    );
    expect(way()?.dataset["audience"]).toBe("me");
  });

  it("says in the text whose inside it is", async () => {
    open({ text: true });
    await screen.findByTestId("page-structure-text");
    expect(screen.getByTestId("edit-banner").textContent).toContain("Below is what the page is made of.");
    press(/Visual editor/);
    goInto("team");
    press(/Text editor/);
    await screen.findByTestId("page-structure-text");
    expect(screen.getByTestId("edit-banner").textContent).toContain("Below is what is inside “Team”.");
  });

  it("says when who it is for sees another form of the widget", () => {
    const trees = nestedCards();
    Object.assign(trees.viewModels.widgets["team"] ?? {}, {
      wide: { title: "Team, wide", content: { engine: "list", cells: [] } },
    });
    trees.viewModels.roles = { qa: { pages: { demo: { cells: { team: { view: "wide" } } } } } };
    open({ trees, target: { role: "qa" }, knownRoles: ["qa"] });
    expect(screen.getByTestId("edit-banner").textContent).not.toContain("another form");
    goInto("team");
    expect(screen.getByTestId("edit-banner").textContent).toContain(
      "The qa role sees another form of “Team, wide”: what you change here is not seen there.",
    );
  });

  it("names the layouts with changes before they are thrown away, where one does not see them all", async () => {
    open();
    press("Take off visits");
    press("Discard");
    const here = await screen.findByRole("dialog");
    expect(here.textContent).toContain("Discard 1 unsaved change?");
    fireEvent.click(within(here).getByRole("button", { name: "Keep editing" }));
    await waitFor(() => expect(here.isConnected).toBe(false));
    goInto("team");
    press("Take off orders");
    goInto("numbers");
    press("Discard");
    expect((await screen.findByRole("dialog")).textContent).toContain(
      "Discard 2 unsaved changes on The page and inside “Team”?",
    );
  });
});

describe("the keyboard on the way in and out", () => {
  it("is on the line on going in, with Back next, and on the strip on coming back", () => {
    open();
    button("Edit content of team").focus();
    goInto("team");
    expect(document.activeElement).toBe(way());
    button("Back to The page").focus();
    press("Back to The page");
    expect(document.activeElement).toBe(screen.getByTestId("edit-banner"));
  });

  it("the window shows line and strip on going in, and does not move on coming back", () => {
    const seen: (string | null)[] = [];
    const scrolled = vi.spyOn(Element.prototype, "scrollIntoView").mockImplementation(function scroll(this: Element) {
      seen.push(this.getAttribute("class"));
    });
    open();
    seen.length = 0;
    button("Edit content of team").focus();
    goInto("team");
    expect(seen).toEqual(["ww-way-start"]);
    press("Back to The page");
    expect(seen).toEqual(["ww-way-start"]);
    scrolled.mockRestore();
  });

  it("stays on Undo and Redo, which lead to where the change was made", () => {
    open();
    goInto("team");
    press("Take off orders");
    press("Take off numbers");
    press("Back to The page");
    const undo = screen.getByTestId("page-undo");
    undo.focus();
    fireEvent.click(undo);
    expect(names()).toEqual(["The page", "Team"]);
    expect(document.activeElement).toBe(undo);
  });
});

describe("a step that cannot be made as it is", () => {
  const editor = async () => {
    const found = EditorView.findFromDOM(await screen.findByTestId("page-structure-text"));
    if (found === null) throw new Error("no editor in the page");
    return found;
  };
  const write = async (text: string) => {
    const view = await editor();
    act(() =>
      view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: text }, userEvent: "input.type" }),
    );
  };

  it("says that the text has a mistake, each time, and stays", async () => {
    open({ text: true });
    press(/Visual editor/);
    goInto("team");
    press(/Text editor/);
    await write("{");
    press("Back to The page");
    await said("The text has a mistake. Correct it, or undo it, before you go on.");
    expect(names()).toEqual(["The page", "Team"]);
    press("Back to The page");
    await waitFor(() => expect(screen.getAllByText(/^The text has a mistake\. Correct it/)).toHaveLength(2));
  });

  it("asks before a widget's form that is not finished goes with the text", async () => {
    open({ text: true, forms: true, target: "base" });
    press(/Visual editor/);
    goInto("team");
    press("Edit orders");
    fireEvent.change(screen.getByTestId(reactionFieldId("changed", "set")), { target: { value: "" } });
    press(/Text editor/);
    await write(JSON.stringify({ engine: "list", cells: [] }));
    press("Back to The page");
    const question = await findQuestion();
    expect(question.textContent).toContain("Close the settings of “Orders”?");
    expect(names()).toEqual(["The page", "Team"]);
    fireEvent.click(within(question).getByRole("button", { name: "Close the settings" }));
    await waitFor(() => expect(way()).toBeNull());
  });
});

describe("a widget that is gone while one is inside", () => {
  it("leads up and says so, and says that what was changed in it cannot be saved", async () => {
    open({ theirs: withoutTheCard() });
    goInto("team");
    press("Take off orders");
    expect(screen.queryByTestId("lost-changes")).toBeNull();
    press("Somebody else saves");
    expect(way()).toBeNull();
    await said("“Team” is not on this page any more. You are back on “The page”.");
    expect(screen.getByTestId("lost-changes").textContent).toBe(
      "1 change cannot be saved: the widget it was made in is not on the page any more.",
    );
    expect(pending()).toBe("No changes yet.");
  });
});

describe("Save as a new version, of a page changed inside a widget too", () => {
  const WAYS = [
    ["Other ways to save", "save-as-new"],
    ["More actions", "view-save-as"],
  ] as const;
  const saveAs = async ([behind, testId]: (typeof WAYS)[number] = WAYS[0]) => {
    press(behind);
    fireEvent.click(await screen.findByTestId(testId));
    return screen.findByTestId("view-name");
  };
  const written = (onCommit: ReturnType<typeof vi.fn>, path: string) => getPath(onCommit.mock.calls[0]?.[0], path);

  it.each([
    ["me", "user", "userViewModels.pages.demo"],
    ["a role", { role: "qa" }, "viewModels.roles.qa.pages.demo"],
  ] as const)(
    "for %s keeps what was changed on both levels in the new one alone, and shows the page",
    async (_whom, target, entry) => {
      const onCommit = vi.fn();
      open({ target, onCommit });
      press("Take off visits");
      goInto("team");
      press("Take off orders");
      for (const from of WAYS) {
        await saveAs(from);
        fireEvent.click(screen.getByTestId("view-cancel"));
        expect([names(), pending()]).toEqual([["The page", "Team"], "2 changes, not saved yet."]);
      }
      fireEvent.change(await saveAs(), { target: { value: "short" } });
      fireEvent.click(screen.getByTestId("view-apply"));
      await said(/^Saved the version “short”/);
      expect([way(), screen.queryByTestId("edit-banner")]).toEqual([null, null]);
      expect(onCommit).toHaveBeenCalledTimes(1);
      const { templates, viewCells, cells } = written(onCommit, entry) as Record<string, Record<string, unknown>>;
      expect(Object.keys(templates ?? {})).toEqual(["short"]);
      expect(getPath(templates, "short.cells")).toMatchObject([{ id: "team" }]);
      expect([Object.keys(viewCells ?? {}), cells]).toEqual([["short"], undefined]);
      expect(getPath(viewCells, "short.team.settings.default.content.cells")).toMatchObject([{ id: "numbers" }]);
      // The page it was made from is as it was, inside the card too.
      const before = getPath(onCommit.mock.calls[0]?.[0], "viewModels.pages") ?? nestedCards().viewModels.pages;
      expect(before).toEqual(nestedCards().viewModels.pages);
      fireEvent.click(screen.getByTestId("page-edit"));
      expect(screen.queryByRole("button", { name: "Take off visits" })).toBeNull();
      goInto("team");
      expect(screen.queryByRole("button", { name: "Take off orders" })).toBeNull();
    },
  );

  /** Why it cannot be chosen; nothing where it can. */
  const locked = async ([behind, testId]: (typeof WAYS)[number]) => {
    press(behind);
    const entry = await screen.findByTestId(testId);
    press(behind);
    const isLocked = entry.closest("[role=menuitem]")?.getAttribute("aria-disabled") === "true";
    return isLocked ? screen.getByTestId(`${testId}-reason`).textContent : undefined;
  };

  it("for everyone is locked and says why, also back on the page: what is inside the card is every version's", async () => {
    open({ target: "base" });
    press("Take off visits");
    expect(await locked(WAYS[0])).toBeUndefined();
    goInto("team");
    press("Take off orders");
    for (const way of WAYS) {
      expect(await locked(way)).toBe("What is inside a card is the same in every version for everyone. Use Save.");
    }
    press("Back to The page");
    for (const way of WAYS) {
      expect(await locked(way)).toBe(
        "You changed what is inside a card. That is the same in every version for everyone. Use Save.",
      );
    }
    // Taken back, nothing inside is changed any more; what was changed on the page still is.
    press(/Undo/);
    press("Back to The page");
    expect(pending()).toBe("1 change, not saved yet.");
    expect(await locked(WAYS[0])).toBeUndefined();
  });

  it("regression: for everyone is locked, too, once a tab or a panel is taken away in the form of its widget", async () => {
    const trees = nestedCards();
    const holds = (id: string) => ({ engine: "list", cells: [placed(id)] });
    trees.viewModels.pages["demo"] = {
      default: { engine: "list", cells: [placed("visits"), { ...placed("lists"), widget: "panels" }] },
    };
    trees.viewModels.widgets["lists"] = {
      default: {
        panels: [
          { key: "runs", label: "Runs", content: holds("orders") },
          { key: "more", label: "More", content: holds("sum") },
        ],
      },
    };
    open({ target: "base", forms: true, trees });
    press("Edit lists");
    openStep("settings");
    fireEvent.change(screen.getByTestId(itemFieldId("panels", "label")), { target: { value: "All runs" } });
    expect(await locked(WAYS[0])).toBeUndefined();
    fireEvent.click(screen.getByTestId(itemFieldId("panels", "remove")));
    const why = "You took a tab or a panel away. It would be gone in every version for everyone. Use Save.";
    for (const way of WAYS) expect(await locked(way)).toBe(why);
    fireEvent.click(screen.getByTestId("widget-save"));
    for (const way of WAYS) expect(await locked(way)).toBe(why);
    press(/Undo/);
    press("Take off lists");
    expect(await locked(WAYS[0])).toBeUndefined();
  });

  it("leaves out what has no place any more, as Save does", async () => {
    const onCommit = vi.fn();
    open({ onCommit, theirs: withoutTheCard() });
    press("Take off visits");
    goInto("team");
    press("Take off orders");
    press("Somebody else saves");
    expect(pending()).toBe("1 change, not saved yet.");
    fireEvent.change(await saveAs(), { target: { value: "short" } });
    fireEvent.click(screen.getByTestId("view-apply"));
    await said("Saved the version “short”");
    expect([way(), screen.queryByTestId("edit-banner")]).toEqual([null, null]);
    expect(written(onCommit, "userViewModels.pages.demo")).toMatchObject({ templates: { short: { cells: [] } } });
    expect(written(onCommit, "userViewModels.pages.demo.viewCells")).toBeUndefined();
  });

  it("leads to a form that is not finished first, and stays inside", async () => {
    open({ forms: true, target: { role: "qa" } });
    goInto("team");
    press("Take off numbers");
    press("Edit orders");
    fireEvent.change(screen.getByTestId(reactionFieldId("changed", "set")), { target: { value: "" } });
    press("Other ways to save");
    fireEvent.click(await screen.findByTestId("save-as-new"));
    await waitFor(() => expect(document.activeElement).toBe(screen.getByTestId("widget-save-missing")));
    expect([names(), screen.queryByTestId("view-name")]).toEqual([["The page", "Team"], null]);
  });
});

describe("how many changes wait, with the strip scrolled away", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("is said by the line, which stays in sight", () => {
    const watching = new Set<(entries: { isIntersecting: boolean }[]) => void>();
    vi.stubGlobal(
      "IntersectionObserver",
      class {
        constructor(private readonly tell: (entries: { isIntersecting: boolean }[]) => void) {}
        observe(element: Element) {
          if (element === screen.queryByTestId("edit-banner")) watching.add(this.tell);
        }
        disconnect() {
          watching.delete(this.tell);
        }
      },
    );
    const scroll = (isIntersecting: boolean) => act(() => watching.forEach((tell) => tell([{ isIntersecting }])));
    open();
    goInto("team");
    press("Take off orders");
    expect(screen.queryByTestId("layout-way-changes")).toBeNull();
    scroll(false);
    expect(screen.getByTestId("layout-way-changes").textContent).toBe("1 change, not saved yet.");
    scroll(true);
    expect(screen.queryByTestId("layout-way-changes")).toBeNull();
  });
});
