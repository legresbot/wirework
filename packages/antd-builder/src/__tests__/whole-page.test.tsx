/**
 * The switch between the layout and the whole page, on live hooks and the real editor (doc/ADR/0033-page-structure-as-text.md):
 * who has it, that the two are one edit, what is asked before a text is left, the names in the text, where it opens,
 * and that a mistake is said at its line in the bar's own words.
 */
import type { ReactNode } from "react";
import { act, configure, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { EditorView } from "@codemirror/view";
import { ConfigProvider } from "antd";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { reactionFieldId } from "../widget-form";
import { Customized, store, twoCounters, type CustomizedProps } from "./customized";
import { findQuestion, isAsked } from "./in-dialog";

// The bar, the text editor and the widgets' forms, all of them live: on a busy machine a test takes longer than others.
vi.setConfig({ testTimeout: 30_000 });
configure({ asyncUtilTimeout: 10_000 });
beforeAll(() =>
  Promise.all([import("../structure-editor"), import("../customize-dialogs"), import("../widget-editor")]),
);

/** Without motions: jsdom never says that one has ended, and a question is gone only then. */
const unmoved = ({ children }: { children: ReactNode }) => (
  <ConfigProvider theme={{ token: { motion: false } }}>{children}</ConfigProvider>
);

const placed = (id: string) => ({ id, widget: "counter", model: `widgets.${id}`, template: "default" });
/** Two versions for everyone, and one that the role "admin" sees. */
const versions = () => {
  const trees = twoCounters();
  trees.viewModels.pages["demo"] = {
    ...trees.viewModels.pages["demo"],
    small: { engine: "list", cells: [placed("orders")] },
  };
  const admin = { engine: "list", cells: [placed("visits"), placed("orders")] };
  trees.viewModels.roles = { admin: { pages: { demo: { view: "admin", templates: { admin } } } } };
  return trees;
};

function shownText() {
  const view = EditorView.findFromDOM(screen.getByTestId("page-structure-text"));
  if (view === null) throw new Error("no editor in the page");
  return view;
}
const text = () => shownText().state.doc.toString();
const strip = () => screen.getByTestId("edit-banner").textContent;
const pending = () => screen.getByTestId("pending-changes").textContent;
const button = (name: string | RegExp) => screen.getByRole<HTMLButtonElement>("button", { name });
const press = (name: string | RegExp) => fireEvent.click(button(name));
const choice = (name: string) => screen.getByRole<HTMLInputElement>("radio", { name });
const show = (name: "Layout" | "Whole page") => act(() => choice(name).click());
/** What the person puts in the place of some words of the text. */
const write = (was: string, is: string, after = "") => {
  const from = text().indexOf(was, text().indexOf(after));
  if (from < 0) throw new Error(`the text has no ${was}`);
  act(() =>
    shownText().dispatch({
      changes: { from, to: from + was.length, insert: is },
      selection: { anchor: from },
      userEvent: "input.type",
    }),
  );
};
const names = () => screen.queryAllByTestId("structure-name").map((name) => name.textContent);
const atLine = () => screen.queryByTestId("structure-problem-at-line");
/** What the strip says of a mistake for whoever sees it: without the words that are at its line. */
const seenOfMistake = () => screen.getByTestId("page-structure-problem").firstChild?.textContent;
/** Only the lines in sight are drawn: to where some words stand. */
const goTo = (words: string) => {
  const at = text().indexOf(words);
  act(() => shownText().dispatch({ selection: { anchor: at }, effects: EditorView.scrollIntoView(at) }));
};
/** The line the caret is in. */
const line = () => {
  const { doc, selection } = shownText().state;
  return doc.lineAt(selection.main.head).text.trim();
};

async function open(props: CustomizedProps = {}) {
  const drawn = render(<Customized text wholePage target="base" trees={versions()} {...props} />, { wrapper: unmoved });
  fireEvent.click(screen.getByTestId("page-edit"));
  await screen.findByTestId("page-structure-text");
  // The code of the whole page's text is a file of its own.
  if (props.wholePage !== false && props.target !== "user")
    await waitFor(() => expect(choice("Whole page").disabled).toBe(false));
  return drawn;
}

describe("the switch", () => {
  it("is not there for who is no administrator, whomever the page is changed for", async () => {
    for (const target of ["user", "base"] as const) {
      const { unmount } = await open({ wholePage: false, target });
      expect(screen.queryByTestId("structure-view")).toBeNull();
      unmount();
    }
  });

  it("is there and locked in an administrator's edit for themselves, with the reason", async () => {
    await open({ target: "user", trees: twoCounters() });
    expect(choice("Whole page").disabled).toBe(true);
    expect(screen.getByTestId("structure-view-hint").textContent).toMatch(
      /what a widget reads and does is the same for/,
    );
    show("Whole page");
    expect(text()).not.toContain('"wirework-page"');
  });

  it("opens on the layout, and shows the whole page and the layout again", async () => {
    await open();
    expect(choice("Layout").checked).toBe(true);
    const layout = text();
    expect(layout).not.toContain("Visits");
    expect(screen.queryByTestId("structure-find-open")).toBeNull();
    show("Whole page");
    expect(text()).toContain('"label": "Visits"');
    expect(screen.getByRole("textbox", { name: "The whole page" })).toBeDefined();
    expect(screen.getByTestId("structure-differences").textContent).toBe("Nothing differs from the saved page");
    show("Layout");
    expect(text()).toBe(layout);
    expect(screen.getByTestId("structure-differences").textContent).toBe("Nothing differs from the saved layout");
    expect(pending()).toBe("No changes yet.");
  });

  it("says in the strip what can be done in the text that is shown", async () => {
    await open();
    expect(strip()).toContain("To move, resize or set up its widgets, choose “Visual editor”.");
    show("Whole page");
    expect(strip()).toContain("Below is the whole page, with what its widgets are set to.");
    expect(strip()).not.toContain("set up its widgets");
  });

  it("is of the page also where somebody is inside a widget, and leads back to the text of what is in there", async () => {
    await open({ cards: true, trees: undefined });
    press(/Visual editor/);
    press("Edit content of team");
    press(/Text editor/);
    expect(strip()).toContain("You are changing what is inside “Team” for everyone.");
    expect(strip()).toContain("Below is what is inside “Team”.");
    show("Whole page");
    expect(strip()).toContain("You are changing this page for everyone.");
    expect(strip()).not.toContain("“Team”");
    expect(text()).toContain('"label": "Visits"');
    write('"label": "Visits"', '"label": "Guests"');
    show("Layout");
    expect(strip()).toContain("Below is what is inside “Team”.");
    press(/Undo/);
    expect(strip()).toContain("Below is what the page is made of.");
    expect(screen.queryByTestId("layout-way")).toBeNull();
  });

  it("has a name for a screen reader", async () => {
    await open();
    expect(screen.getByRole("radiogroup", { name: "What the text shows" })).toBeDefined();
  });
});

describe("two texts of one edit", () => {
  it("add up, and Save keeps both", async () => {
    const onCommit = vi.fn();
    await open({ onCommit });
    write('"id": "visits"', '"id": "visitors"');
    show("Whole page");
    expect(text()).toContain('"id": "visitors"');
    write('"label": "Orders"', '"label": "Sales"');
    show("Layout");
    expect(text()).toContain('"id": "visitors"');
    press("Save for everyone");
    await waitFor(() => expect(onCommit).toHaveBeenCalledTimes(1));
    const written = JSON.stringify(onCommit.mock.calls);
    expect(written).toContain('"id":"visitors"');
    expect(written).toContain('"label":"Sales"');
  });

  it("ask before a text that the page cannot take is dropped, in the words that say what is wrong", async () => {
    await open();
    show("Whole page");
    write('"widget": "counter"', '"widget": "countre"');
    show("Layout");
    const question = await screen.findByRole("dialog");
    expect(question.textContent).toContain("Discard what you changed in the text?");
    expect(question.textContent).toContain("There is no kind of widget called “countre”.");
    fireEvent.click(within(question).getByRole("button", { name: "Keep editing" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(choice("Whole page").checked).toBe(true);
    expect(text()).toContain("countre");

    show("Layout");
    fireEvent.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Discard the text" }));
    await waitFor(() => expect(choice("Layout").checked).toBe(true));
    expect(pending()).toBe("No changes yet.");
  });

  it("ask before settings that are not finished go with the widget that the text takes away", async () => {
    await open({ forms: true, trees: twoCounters() });
    press(/Visual editor/);
    press("Edit visits");
    fireEvent.change(screen.getByTestId(reactionFieldId("changed", "set")), { target: { value: "" } });
    press(/Text editor/);
    show("Whole page");
    // Nothing goes with a text that leaves the widget where it is.
    expect(isAsked()).toBe(false);
    const cells = text().indexOf('"cells": [') + '"cells": ['.length;
    write(text().slice(cells, text().indexOf('"id": "orders"')), "{ ");
    show("Layout");
    const question = await findQuestion();
    expect(question.textContent).toContain("Close the settings of “Visits”?");
    fireEvent.click(within(question).getByRole("button", { name: "Close the settings" }));
    await waitFor(() => expect(choice("Layout").checked).toBe(true));
    expect(text()).not.toContain("visits");
    expect(text()).toContain('"orders"');
  });
});

describe("the whole page", () => {
  it("has the widgets' names in it and puts away what is not changed", async () => {
    await open();
    show("Whole page");
    expect(names()).toEqual(["Original page", "Visits Counter", "Orders Counter"]);
    goTo('"small"');
    expect(names()).toEqual(expect.arrayContaining(["small", "What the admin role sees"]));
    const folds = [...shownText().contentDOM.querySelectorAll(".cm-foldPlaceholder")];
    expect(folds.map((fold) => `${fold.closest(".cm-line")?.textContent.trim()}`)).toEqual([
      '"small": {small1 widget}',
      '"admin": {What the admin role sees2 widgets}',
    ]);
    // … and none of it is in the text.
    expect(text()).not.toContain("Original page");
  });

  it("puts away everything but the role's own part in an edit for the role", async () => {
    await open({ target: { role: "admin" }, rewires: true });
    show("Whole page");
    expect(names()).toEqual(["What the admin role sees", "Page of the admin role", "Visits Counter", "Orders Counter"]);
    goTo('"small"');
    expect(names()).toEqual(expect.arrayContaining(["Original page", "small"]));
    const folds = [...shownText().contentDOM.querySelectorAll(".cm-foldPlaceholder")];
    expect(folds.map((fold) => fold.textContent)).toEqual(["2 widgets", "1 widget"]);
  });

  it("keeps the names while a text is no page for a moment, and says the new ones after", async () => {
    await open();
    show("Whole page");
    write('"label": "Visits"', '"label": Visits"');
    expect(names()).toContain("Visits Counter");
    write('"label": Visits"', '"label": "Guests"');
    expect(names()).toContain("Guests Counter");
  });

  it("opens at the widget that was in hand on the page", async () => {
    await open({ forms: true, rewires: true });
    press(/Visual editor/);
    press("Edit orders");
    press(/Text editor/);
    show("Whole page");
    const { doc } = shownText().state;
    const { number } = doc.lineAt(shownText().state.selection.main.head);
    expect(`${line()} ${doc.line(number + 1).text.trim()}`).toBe('{ "id": "orders",');
  });

  it("opens at the widget that the caret was in under Layout, and not where only the text had put it", async () => {
    await open();
    show("Whole page");
    expect(line()).toBe("{");
    expect(shownText().state.selection.main.head).toBe(0);
    show("Layout");
    act(() => shownText().dispatch({ selection: { anchor: text().indexOf('"orders"') } }));
    show("Whole page");
    const { doc, selection } = shownText().state;
    expect(doc.line(doc.lineAt(selection.main.head).number + 1).text.trim()).toBe('"id": "orders",');
  });

  it("does not open where only a difference had put the caret, but at the widget last in hand", async () => {
    await open({ forms: true, trees: twoCounters() });
    write('"id": "orders"', '"id": "sales"');
    press(/Visual editor/);
    press("Edit visits");
    press(/Text editor/);
    expect(line()).toBe('"id": "sales",');
    show("Whole page");
    const { doc, selection } = shownText().state;
    expect(doc.line(doc.lineAt(selection.main.head).number + 1).text.trim()).toBe('"id": "visits",');
  });

  it("is found in with the button, in the version that is changed first", async () => {
    await open({ target: { role: "admin" }, rewires: true });
    show("Whole page");
    goTo('"small"');
    fireEvent.click(screen.getByTestId("structure-find-open"));
    const field = await screen.findByRole("textbox", { name: "Find" });
    expect(document.activeElement).toBe(field);
    act(() => void fireEvent.input(field, { target: { value: '"orders"' } }));
    act(() => void fireEvent.keyDown(field, { key: "Enter" }));
    expect(shownText().state.selection.main.from).toBe(text().indexOf('"orders"'));
    expect(text().indexOf('"orders"')).toBeLessThan(text().indexOf('"small"'));
  });
});

describe("whom Save reaches", () => {
  const toast = async (words: string) => expect(await screen.findByText(words)).toBeDefined();
  const saveAs = async () => {
    press("Other ways to save");
    return screen.findByTestId("save-as-new");
  };
  const locked = (item: HTMLElement) => item.closest("[role=menuitem]")?.getAttribute("aria-disabled") === "true";
  /** Two roles with a version each, beside the ones for everyone. */
  const twoRoles = () => {
    const trees = versions();
    const admin = trees.viewModels.roles?.["admin"] ?? {};
    trees.viewModels.roles = { admin, qa: structuredClone(admin) };
    return trees;
  };
  /** The page with a card: the counter "Visits" stands inside it, and "Orders" beside it. */
  const withCard = () => {
    const trees = twoCounters();
    const card = { id: "card", widget: "panels", model: "widgets.card", template: "default" };
    trees.viewModels.pages["demo"] = {
      ...trees.viewModels.pages["demo"],
      default: { engine: "list", cells: [placed("orders"), card] },
    };
    const content = { engine: "list", cells: [placed("visits")] };
    trees.viewModels.widgets["card"] = { default: { panels: [{ key: "first", label: "First", content }] } };
    return trees;
  };

  it("names a role whose part was changed too: in the strip, on Save and after it", async () => {
    await open();
    show("Whole page");
    write('"label": "Orders"', '"label": "Sales"');
    expect(button("Save for everyone")).toBeDefined();
    write('"id": "visits"', '"id": "guests"', '"admin": {');
    expect(strip()).toContain("You also changed what these roles see: admin.");
    press("Save for everyone and the admin role");
    await toast("Saved. This is now everyone's page. What these roles see is changed too: admin.");
  });

  it("… and each of them, where there are several", async () => {
    await open({ trees: twoRoles() });
    show("Whole page");
    write('"id": "visits"', '"id": "guests"', '"admin": {');
    write('"id": "visits"', '"id": "guests"', '"qa": {');
    expect(strip()).toContain("You also changed what these roles see: admin, qa.");
    expect(button("Save for everyone and the roles admin, qa")).toBeDefined();
  });

  it("… where the edit is saved as a new version as well, before and after it", async () => {
    await open();
    show("Whole page");
    write('"id": "visits"', '"id": "guests"');
    write('"id": "visits"', '"id": "guests"', '"admin": {');
    fireEvent.click(await saveAs());
    fireEvent.change(await screen.findByTestId("view-name"), { target: { value: "guests" } });
    expect(screen.getByTestId("view-also").textContent).toContain("You also changed what these roles see: admin.");
    fireEvent.click(screen.getByTestId("view-apply"));
    expect(await screen.findByText(/What these roles see is changed too: admin\./)).toBeDefined();
  });

  it("names the other pages that show a widget which was changed, as the application calls them", async () => {
    const trees = twoCounters();
    trees.viewModels.pages["runs"] = { default: { engine: "list", cells: [placed("orders")] } };
    trees.viewModels.pages["spare"] = { default: { engine: "list", cells: [placed("orders")] } };
    const pageTitle = (page: string) => (page === "runs" ? "All runs" : undefined);
    await open({ trees, bar: { pageTitle } });
    show("Whole page");
    write('"label": "Visits"', '"label": "Guests"');
    expect(strip()).not.toContain("other pages");
    write('"label": "Orders"', '"label": "Sales"');
    expect(strip()).toContain("A widget you changed is on other pages too and changes there: All runs, spare.");
  });

  it("is every version, for what is inside a card: the strip says so, and there is no new version of it", async () => {
    await open({ trees: withCard(), cards: true });
    show("Whole page");
    write('"label": "Orders"', '"label": "Sales"');
    expect(strip()).not.toContain("inside a card");
    write('"id": "visits"', '"id": "guests"');
    expect(strip()).toContain("What you changed inside a card changes in every version.");
    const item = await saveAs();
    expect(item.textContent).toContain("That is the same in every version for everyone. Use Save.");
    expect(locked(item)).toBe(true);
  });
});

describe("the place the caret is in", () => {
  const said = () => screen.getByTestId("structure-said").textContent;
  const part = () => screen.queryByTestId("structure-said-part")?.textContent;
  const caretTo = (words: string) =>
    act(() => shownText().dispatch({ selection: { anchor: text().indexOf(words) + 1 }, userEvent: "select" }));

  it("is said above the text: the widget, and what stands at the caret", async () => {
    await open();
    expect(screen.queryByTestId("structure-said")).toBeNull();
    show("Whole page");
    expect(said()).toContain("The page Its versions");
    // A screen reader says it as it changes, and what does not fit is scrolled to with the keys.
    expect(screen.getByTestId("structure-said").getAttribute("role")).toBe("status");
    expect(screen.getByTestId("structure-said").tabIndex).toBe(0);
    caretTo('"id": "orders"');
    expect(said()).toContain("Orders Counter Reads demo.count. When changed: writes demo.count.");
    expect(part()).toBe("id What the page, its roles and people's own versions know this widget by.");
    caretTo('"label": "Orders"');
    expect(part()).toBe('label Shown above the number. Without it: "Count".');
  });

  it("says what stands at a store path now, and says it anew when that changes", async () => {
    store.set("demo.count", 1);
    await open();
    show("Whole page");
    caretTo('"value": "demo.count"');
    expect(part()).toBe("value A number. At demo.count there is now 1.");
    act(() => store.set("demo.count", 7));
    expect(part()).toBe("value A number. At demo.count there is now 7.");
    caretTo('"label": "Visits"');
    expect(part()).not.toContain("there is now");
  });

  it("says a store path once it is one, and holds while it is typed", async () => {
    store.set("demo.count", 1);
    await open();
    show("Whole page");
    let was = "demo.count";
    for (const [is, stands] of [
      ["demo.coun", " At demo.coun there is now nothing."],
      ["demo.", ""],
      ["demo", " At demo there is now an object with count."],
      ["", ""],
      ["demo..count", ""],
      ["de mo", ""],
      ["__proto__", ""],
      ["demo.count", " At demo.count there is now 1."],
    ] as const) {
      write(`"value": "${was}"`, `"value": "${is}"`);
      caretTo(`"value": "${is}"`);
      expect(part()).toBe(`value A number.${stands}`);
      was = is;
    }
  });

  it("follows what is typed", async () => {
    await open();
    show("Whole page");
    write('"label": "Visits"', '"label": "Guests"');
    expect(said()).toContain("Guests Counter");
  });
});

describe("what could be written", () => {
  /** Asked for with the key, with the caret behind some words. */
  const askedAt = async (words: string) => {
    act(() => {
      shownText().focus();
      shownText().dispatch({ selection: { anchor: text().indexOf(words) + words.length } });
      fireEvent.keyDown(shownText().contentDOM, { key: " ", code: "Space", keyCode: 32, ctrlKey: true });
    });
    return (await screen.findAllByRole("option")).map((option) => option.textContent);
  };

  it("is offered at the caret from what the application has, and what is chosen is a change like any other", async () => {
    store.set("demo.count", 1);
    await open();
    show("Whole page");
    write('"value": "demo.count"', '"value": ""');
    expect(await askedAt('"value": "')).toEqual(["demoan object with count", "demo.count1"]);
    const option = screen.getByRole("option", { name: /demo\.count/ });
    // The list takes no choice in the moment it opens: a press meant for the text is none for the list.
    await act(() => new Promise((resolve) => setTimeout(resolve, 100)));
    fireEvent.mouseDown(option);
    await waitFor(() => expect(text()).toContain('"value": "demo.count"'));
    expect(pending()).toBe("No changes yet.");
  });

  it("is a key of what a widget is set to", async () => {
    await open();
    show("Whole page");
    write('"label": "Orders"', '""');
    expect(await askedAt('"changed": [{ "set": "demo.count" }] },\n              "')).toContain(
      "labelShown above the number.",
    );
  });
});

describe("a mistake in the whole page", () => {
  it("is said at its line, the strip says which line it is, and Save waits", async () => {
    await open();
    show("Whole page");
    write('"widget": "counter"', '"widget": "countre"');
    const words = "There is no kind of widget called “countre”. Did you mean “counter”?";
    expect(atLine()?.textContent).toBe(words);
    expect(atLine()?.previousElementSibling?.textContent).toContain("countre");
    const number = shownText().state.doc.lineAt(text().indexOf("countre")).number;
    expect(seenOfMistake()).toBe(`A mistake in line ${number}.`);
    // Who hears the page and does not see the line is told all of it, with the field and with Save.
    expect(screen.getByTestId("page-structure-problem").textContent).toContain(words);
    expect(button("Save for everyone").disabled).toBe(true);
    write('"engine": "list"', '"engine":\n"list"');
    expect(seenOfMistake()).toBe(`A mistake in line ${number + 1}.`);
    write("countre", "counter");
    expect(atLine()).toBeNull();
    expect(screen.getByTestId("page-structure-problem").textContent).toBe("");
  });

  it("is not said a second time in the words about the caret's place, which still say what was wrong before", async () => {
    const trees = versions();
    trees.viewModels["widgets"] = {
      ...(trees.viewModels["widgets"] as object),
      orders: { default: { label: "Orders", on: { gone: [] } } },
    };
    await open({ trees });
    show("Whole page");
    goTo("gone");
    expect(screen.getByTestId("structure-said-part").textContent).toBe("gone Counter has no “gone”.");
    write("gone", "lost");
    expect(atLine()?.textContent).toBe("This widget never tells “lost”.");
    expect(screen.getByTestId("structure-said-part").textContent.trim()).toBe("lost");
  });

  it("is asked about with its line before the text is left", async () => {
    await open();
    show("Whole page");
    write('"widget": "counter"', '"widget": "countre"');
    press(/Visual editor/);
    const question = await screen.findByRole("dialog");
    expect(question.textContent).toMatch(/Line \d+: There is no kind of widget called “countre”/);
  });

  it("is a name that is empty: something has to stand there", async () => {
    await open();
    show("Whole page");
    write('"id": "orders"', '"id": ""');
    expect(atLine()?.textContent).toBe("Something has to stand between the quotes here.");
  });

  it("is half a path: what a path is, in plain words", async () => {
    await open();
    show("Whole page");
    write('"value": "demo.count"', '"value": "demo."');
    expect(atLine()?.textContent).toBe("A path is names with a dot between them, such as “demo.counter”.");
  });

  it("is what a copied widget says otherwise than the one it is copied from, and what to do", async () => {
    await open();
    show("Whole page");
    write(
      '"id": "orders"',
      '"id": "third", "widget": "counter", "model": "widgets.visits", "template": "default", "templates": {}}, {"id": "orders"',
    );
    expect(strip()).toContain("Give the new one a “model” of its own.");
  });

  it("is a key that stands twice, too: one of the two would be lost", async () => {
    await open();
    show("Whole page");
    write('"label": "Visits"', '"label": "Visits", "on": {}');
    expect(atLine()?.textContent).toBe("“on” stands twice here. Take one of the two out.");
    expect(button("Save for everyone").disabled).toBe(true);
  });

  it("is a version or a role that is not there, though Import only warns about one", async () => {
    await open({ knownRoles: ["admin"] });
    show("Whole page");
    write('"view": "admin"', '"view": "admn"');
    expect(strip()).toContain("This page has no version “admn”. Did you mean “admin”?");
    write('"view": "admn"', '"view": "admin"');
    write('"admin": {', '"admni": {', '"roles"');
    expect(strip()).toContain("There is no role “admni”. Did you mean “admin”?");
    expect(button("Save for everyone").disabled).toBe(true);
  });

  it("is a widget or an action that another page made for itself", async () => {
    const scopeOf = (sort: string, name: string) =>
      sort === "widgets" && name === "panels" ? { page: "runs" } : undefined;
    await open({ cards: true, pieces: { entries: [], scopeOf } });
    show("Whole page");
    write('"widget": "counter"', '"widget": "panels"');
    expect(atLine()?.textContent).toBe("“panels” is only for the page “runs”.");
    expect(button("Save for everyone").disabled).toBe(true);
  });

  it("is where the text stops being JSON", async () => {
    await open();
    show("Whole page");
    write('"id": "orders"', '"id": orders"');
    expect(atLine()?.textContent).toBe(
      "The text is not complete here: a comma, a colon, a quote or a bracket is missing, or there is one too many.",
    );
    expect(strip()).not.toMatch(/JSON|position/);
    expect(atLine()?.previousElementSibling?.textContent).toContain('orders"');
  });

  it("names who sees another role's part, and where it is changed", async () => {
    const trees = versions();
    const holder = trees.viewModels.roles?.["admin"];
    trees.viewModels.roles = { ...trees.viewModels.roles, qa: structuredClone(holder ?? {}) };
    await open({ trees, target: { role: "admin" }, rewires: true });
    show("Whole page");
    goTo('"qa"');
    const from = text().indexOf('"qa"');
    const id = text().indexOf('"id": "visits"', from);
    act(() =>
      shownText().dispatch({
        changes: { from: id, to: id + '"id": "visits"'.length, insert: '"id": "guests"' },
        selection: { anchor: id },
        effects: EditorView.scrollIntoView(id),
        userEvent: "input.type",
      }),
    );
    expect(atLine()?.textContent).toBe(
      "People with the qa role see this. To change it, save or discard first, then choose “Customize for the qa role”.",
    );
  });
});
