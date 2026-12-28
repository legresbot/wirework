/**
 * The page's two texts in one edit (doc/ADR/0033-page-structure-as-text.md, "The whole page"): the shown layout, and the
 * page with every widget's details. What is typed in either is a change of the same session, and switching loses nothing.
 * What a text may say is page-text.test.ts.
 */
import { act, fireEvent, renderHook, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { exportPageFile, pageFile } from "@wirework/engine";
import type { UserViewModels, ViewModels } from "@wirework/schema";
import { DEFAULT_BUILDER_NAMING } from "../use-builder";
import type { Commit, EditableTrees } from "../use-commit";
import type { EditTarget } from "../page-edits";
import { usePageEditing } from "../use-page-editing";
import { usePageStructure } from "../use-page-structure";
import { usePageViews } from "../use-page-views";
import { actions, box, cell, counter, dial, enginesWith, gridEngine, listEngine, registryWith } from "./fixtures";

/** What a text or a tree says, of whatever shape. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Loose = any;

const counting = (label: string) => ({
  label,
  inputs: { value: "demo.count" },
  on: { changed: [{ set: "demo.count" }] },
});
const boxed = cell({ id: "inside", model: "widgets.demo.inside" });
const trees = (): EditableTrees => ({
  viewModels: {
    pages: {
      demo: {
        default: {
          engine: "list",
          cells: [
            cell({ id: "one", model: "widgets.demo.one" }),
            cell({ id: "card", widget: "box", model: "widgets.demo.card" }),
          ],
        },
      },
    },
    widgets: {
      demo: {
        one: { default: counting("One") },
        inside: { default: counting("Inside") },
        card: { default: { title: "Card", content: { engine: "list", cells: [boxed] } } },
      },
    },
    roles: {
      admin: {
        pages: {
          demo: {
            view: "admin",
            templates: { admin: { engine: "list", cells: [cell({ id: "one", model: "widgets.demo.one" })] } },
          },
        },
      },
    },
  } as unknown as ViewModels,
  userViewModels: {},
});

/** The same page with every widget a builder's: one that is on no page goes with what it says. */
const built = (): EditableTrees =>
  JSON.parse(
    JSON.stringify(trees())
      .replaceAll("widgets.demo.", "widgets.custom.")
      .replace('"widgets":{"demo":', '"widgets":{"custom":'),
  ) as EditableTrees;

interface Props {
  target: EditTarget;
  trees: EditableTrees;
  roles?: readonly string[] | undefined;
  rewires?: boolean;
  wholePage?: boolean;
}

function setup(overrides: Partial<Props> = {}) {
  const commit = vi.fn<Commit>();
  const registry = registryWith(counter, dial, box);
  const layoutEngines = enginesWith(listEngine, gridEngine);
  const props: Props = { target: "base", trees: trees(), rewires: true, wholePage: true, ...overrides };
  const hook = renderHook(
    (given: Props) => {
      const editing = usePageEditing({
        commit,
        canEdit: true,
        registry,
        layoutEngines,
        actions: actions(),
        page: "demo",
        naming: DEFAULT_BUILDER_NAMING,
        ...given,
      });
      const structure = usePageStructure(editing);
      const views = usePageViews({
        commit,
        editLock: undefined,
        registry,
        layoutEngines,
        page: "demo",
        trees: given.trees,
        shownTrees: structure.shownTrees,
        target: given.target,
        roles: given.roles,
        shown: editing.pageView,
        cancelEditing: editing.cancel,
      });
      return { editing, structure, views };
    },
    { initialProps: props },
  );
  const structure = () => hook.result.current.structure;
  const editing = () => hook.result.current.editing;
  /** The code of the whole page's text is there, where an edit asked for it. */
  const arrived = () => waitFor(() => expect(structure().wholePage).not.toBe("loading"));
  return {
    ...hook,
    commit,
    /** "Save as a new version", with a name. */
    saveAs: (name: string) => {
      act(() => hook.result.current.views.openSaveAs());
      act(() => hook.result.current.views.setName(name));
      act(() => hook.result.current.views.submit());
    },
    props,
    registry,
    layoutEngines,
    structure,
    editing,
    arrived,
    begin: async (view: "layout" | "page" = "page") => {
      act(() => structure().edit());
      await arrived();
      if (view === "page") act(() => structure().showView("page"));
    },
    /** Something typed: what the text says, changed. */
    type: (edit: (said: Loose) => void) => {
      const said = JSON.parse(structure().text) as Loose;
      edit(said);
      act(() => structure().change(JSON.stringify(said, null, 2)));
    },
    committed: () => (commit.mock.calls.at(-1)?.[0] as Loose).viewModels as Loose,
  };
}
const ADMIN: Partial<Props> = { target: { role: "admin" }, roles: ["admin"] };
const labelOf = (said: Loose, index = 0) => said.templates.default.cells[index].templates.default;

describe("to whom the whole page is offered", () => {
  it("whoever administers, in an edit for everyone and for a role; for oneself it says why not", async () => {
    const offered = async (overrides: Partial<Props>) => {
      const { begin, structure } = setup(overrides);
      await begin("layout");
      return structure().wholePage;
    };
    expect(await offered({})).toBe("offered");
    expect(await offered(ADMIN)).toBe("offered");
    expect(await offered({ target: "user" })).toBe("own");
    // Who does not administer hears nothing of it — and what is everybody's is not changed where wiring is locked.
    expect(await offered({ wholePage: false })).toBeUndefined();
    expect(await offered({ wholePage: false, target: "user" })).toBeUndefined();
    expect(await offered({ ...ADMIN, rewires: false })).toBeUndefined();
  });

  it("an edit for oneself stays with its layout, also when the whole page is asked for", async () => {
    const { begin, structure, editing } = setup({ target: "user" });
    await begin("page");
    expect(structure().view).toBe("layout");
    expect(structure().text).toBe(editing().layoutText);
  });
});

it("asked for before its code is there, it does not take the place of what is typed in the layout", async () => {
  const { structure, type, arrived } = setup();
  act(() => structure().edit());
  expect(structure().wholePage).toBe("loading");
  act(() => structure().showView("page"));
  type((said) => said.cells.reverse());
  const typed = structure().text;
  await arrived();
  expect(structure()).toMatchObject({ wholePage: "offered", view: "layout", text: typed, pendingChanges: 1 });
});

describe("two texts of one edit", () => {
  it("opens on the layout, and shows the whole page when it is asked for — until the edit ends", async () => {
    const { begin, structure, editing } = setup();
    await begin("layout");
    expect([structure().view, structure().version]).toEqual(["layout", undefined]);
    act(() => structure().showView("page"));
    expect([structure().view, structure().version]).toEqual(["page", ["templates", "default"]]);
    expect(JSON.parse(structure().text)).toMatchObject({ kind: "wirework-page", page: "demo" });
    expect(structure().text).toBe(structure().savedText);
    // From the page back to the text it is the one that was shown.
    act(() => structure().goBack());
    act(() => structure().show());
    expect(structure().view).toBe("page");
    act(() => editing().cancel());
    act(() => structure().edit());
    expect(structure().view).toBe("layout");
  });

  it("adds up what is changed in both; Undo takes it back one by one and Redo brings it again", async () => {
    const { begin, type, structure, commit, committed } = setup();
    await begin();
    type((said) => (labelOf(said).label = "First"));
    expect(structure().pendingChanges).toBe(1);
    act(() => structure().showView("layout"));
    expect(structure().pendingChanges).toBe(1);
    type((said) => said.cells.reverse());
    act(() => structure().showView("page"));
    expect(structure().pendingChanges).toBe(2);
    expect(JSON.parse(structure().text).templates.default.cells[1].templates.default.label).toBe("First");

    act(() => structure().undo());
    expect(labelOf(JSON.parse(structure().text)).label).toBe("First");
    act(() => structure().undo());
    expect(structure().text).toBe(structure().savedText);
    expect(structure().pendingChanges).toBe(0);
    act(() => structure().redo());
    act(() => structure().redo());
    act(() => expect(structure().save()).toBe("committed"));
    expect(commit).toHaveBeenCalledTimes(1);
    const expected = trees().viewModels as Loose;
    expected.widgets.demo.one.default.label = "First";
    expected.pages.demo.default.cells.reverse();
    expect(committed()).toEqual(expected);
  });

  it("keeps what a widget reads and does when the layout is put back to the saved one", async () => {
    const { begin, type, structure, committed } = setup();
    await begin();
    type((said) => {
      labelOf(said).label = "Kept";
      said.templates.default.cells.reverse();
    });
    act(() => structure().showView("layout"));
    type((said) => said.cells.reverse());
    expect(structure().text).toBe(structure().savedText);
    expect(structure().pendingChanges).toBe(1);
    act(() => expect(structure().save()).toBe("committed"));
    const expected = trees().viewModels as Loose;
    expected.widgets.demo.one.default.label = "Kept";
    expect(committed()).toEqual(expected);
  });

  it("… for a role too: nothing is left of the copy of the page that a widget moved there and back would make", async () => {
    const { begin, type, structure, committed } = setup({ target: { role: "guest" }, roles: ["guest"] });
    await begin("layout");
    type((said) => said.cells.reverse());
    act(() => structure().showView("page"));
    expect(JSON.parse(structure().text).roles.guest.templates.guest.cells).toHaveLength(2);
    act(() => structure().showView("layout"));
    type((said) => said.cells.reverse());
    act(() => structure().showView("page"));
    expect(JSON.parse(structure().text).roles.guest).toBeUndefined();
    type((said) => (labelOf(said).label = "Kept"));
    act(() => expect(structure().save()).toBe("committed"));
    expect(committed().roles.guest).toBeUndefined();
    expect(committed().widgets.demo.one.default.label).toBe("Kept");
  });

  it("is no change when the text says the saved page again, in whatever spacing", async () => {
    const { begin, type, structure, commit } = setup();
    await begin();
    type((said) => (labelOf(said).label = "x"));
    act(() => structure().showView("layout"));
    act(() => structure().showView("page"));
    type((said) => (labelOf(said).label = "One"));
    expect(structure().changed).toBe(true);
    expect(structure().pendingChanges).toBe(0);
    act(() => expect(structure().save()).toBe("unchanged"));
    expect(commit).not.toHaveBeenCalled();
  });

  it("is the saved page at once when it is that to the letter", async () => {
    const { begin, type, structure } = setup();
    await begin();
    type((said) => (labelOf(said).label = "x"));
    act(() => structure().showView("layout"));
    act(() => structure().showView("page"));
    act(() => structure().change(structure().savedText));
    expect(structure().changed).toBe(false);
    expect(structure().text).toBe(structure().savedText);
    expect(structure().pendingChanges).toBe(0);
  });

  it("a mistake is said, saved by nobody, and dropped by going to the other text", async () => {
    const { begin, type, structure, commit } = setup();
    await begin();
    type((said) => (labelOf(said).lable = "x"));
    expect(structure().problem).toMatchObject({ kind: "in-page", fault: { name: "lable" }, cell: "one" });
    act(() => expect(structure().save()).toBe("invalid"));
    expect(commit).not.toHaveBeenCalled();
    act(() => structure().showView("layout"));
    act(() => structure().showView("page"));
    expect(structure().problem).toBeUndefined();
    expect(structure().text).toBe(structure().savedText);
  });

  it("a text that Undo took back comes again with Redo, and shows where it was typed", async () => {
    const { begin, type, structure } = setup();
    await begin();
    type((said) => (labelOf(said).label = "Typed"));
    const typed = structure().text;
    act(() => structure().undo());
    act(() => structure().showView("layout"));
    expect(structure().canRedo).toBe(true);
    act(() => structure().redo());
    expect([structure().view, structure().text]).toEqual(["page", typed]);
  });

  it("does not save over a page that somebody else changed after the text was begun; what is a change already stays", async () => {
    const { begin, type, structure, rerender, props, committed } = setup();
    await begin();
    type((said) => (labelOf(said).label = "Mine"));
    act(() => structure().showView("layout"));
    act(() => structure().showView("page"));
    type((said) => (labelOf(said, 1).title = "Also mine"));
    const theirs = trees();
    (theirs.viewModels as Loose).widgets.demo.inside.default.label = "Theirs";
    rerender({ ...props, trees: theirs });
    expect(structure().problem).toEqual({ kind: "page-changed" });
    act(() => structure().undo());
    act(() => expect(structure().save()).toBe("committed"));
    const { one, inside } = committed().widgets.demo;
    expect([one.default.label, inside.default.label]).toEqual(["Mine", "Theirs"]);
  });

  it("regression: what a text puts back is as it is stored by now, not as it was when it was typed", async () => {
    const theirs = built();
    const { one, card } = (theirs.viewModels as Loose).widgets.custom;
    one.default.label = "Theirs";
    card.default.content.cells.push(cell({ id: "again", model: "widgets.custom.inside" }));
    /** What is saved once each of these was typed, taken to the page, and then somebody else saved theirs. */
    const saved = async (
      first: ((page: ReturnType<typeof setup>) => void) | undefined,
      ...texts: ((said: Loose) => void)[]
    ) => {
      const page = setup({ trees: built() });
      await page.begin();
      first?.(page);
      for (const text of texts) {
        page.type(text);
        expect(page.structure().problem).toBeUndefined();
        act(() => page.structure().goBack());
        act(() => page.structure().show());
      }
      page.rerender({ ...page.props, trees: theirs });
      act(() => expect(page.structure().save()).toBe("committed"));
      return page.committed().widgets.custom;
    };
    const cells = (said: Loose) => said.templates.default.cells;
    let out: Loose;
    const takeOut = (index: number) => (said: Loose) => ([out] = cells(said).splice(index, 1));
    const putBack = (index: number) => (said: Loose) => cells(said).splice(index, 0, out);
    const other = (said: Loose) => (labelOf(said, 1).title = "Mine");

    // A word changed and changed back; a widget taken out and in again.
    const word = (label: string) => (said: Loose) => (labelOf(said).label = label);
    const typed = await saved(undefined, word("x"), (said) => [word("One")(said), other(said)]);
    expect([typed.one.default.label, typed.card.default.title]).toEqual(["Theirs", "Mine"]);
    const again = await saved(undefined, takeOut(0), (said) => [putBack(0)(said), other(said)]);
    expect([again.one.default.label, again.card.default.title]).toEqual(["Theirs", "Mine"]);
    // … and one that this edit had set something in before: with that, and with what they did.
    const named = await saved(
      ({ editing }) => {
        act(() => editing().selectCell("card"));
        const { editingCell } = editing();
        if (editingCell === undefined) throw new Error("no form");
        act(() => editing().saveWidget(editingCell, { inputs: {}, on: {} }, { title: "Mine" }));
      },
      takeOut(1),
      putBack(1),
    );
    expect(named.card.default.title).toBe("Mine");
    expect(named.card.default.content.cells.map(({ id }: Loose) => id)).toEqual(["inside", "again"]);
  });

  it("regression: writes nothing about a widget that somebody else took off the page meanwhile", async () => {
    const { begin, type, structure, rerender, props, committed } = setup({ trees: built() });
    await begin();
    type((said) => [(labelOf(said).label = "Mine"), (labelOf(said, 1).title = "Mine")]);
    act(() => structure().goBack());
    const theirs = built();
    const { pages, roles, widgets } = theirs.viewModels as Loose;
    pages.demo.default.cells.shift();
    roles.admin.pages.demo.templates.admin.cells = [];
    delete widgets.custom.one;
    rerender({ ...props, trees: theirs });
    act(() => expect(structure().save()).toBe("committed"));
    const { card, one } = committed().widgets.custom;
    expect([card.default.title, one]).toEqual(["Mine", undefined]);
  });

  it("regression: what they set in a widget stays where the text changed another setting of it, or moved what is inside", async () => {
    const { begin, type, structure, rerender, props, committed } = setup();
    await begin();
    const more = cell({ id: "more", model: "widgets.demo.one" });
    type((said) => {
      labelOf(said).label = "Mine";
      labelOf(said, 1).content.cells.unshift(more);
    });
    act(() => structure().goBack());
    const theirs = trees();
    const { one, card } = (theirs.viewModels as Loose).widgets.demo;
    one.default.on.changed = [{ set: "demo.theirs" }];
    card.default.title = "Theirs";
    rerender({ ...props, trees: theirs });
    act(() => expect(structure().save()).toBe("committed"));
    const saved = committed().widgets.demo;
    expect([saved.one.default.label, saved.one.default.on.changed]).toEqual(["Mine", [{ set: "demo.theirs" }]]);
    expect([saved.card.default.title, saved.card.default.content.cells.length]).toEqual(["Theirs", 2]);
  });

  it.each([
    ["and what it says", true],
    ["alone", false],
  ])("a widget that they took off the page, and the text moved %s, is on it whole", async (_, says) => {
    const { begin, type, structure, rerender, props, committed } = setup({ trees: built() });
    await begin();
    type((said) => {
      if (says) labelOf(said).label = "Mine";
      said.templates.default.cells.reverse();
    });
    act(() => structure().goBack());
    const theirs = built();
    const { pages, roles, widgets } = theirs.viewModels as Loose;
    pages.demo.default.cells.shift();
    roles.admin.pages.demo.templates.admin.cells = [];
    delete widgets.custom.one;
    rerender({ ...props, trees: theirs });
    act(() => expect(structure().save()).toBe("committed"));
    const { pages: saved, widgets: details } = committed();
    expect(saved.demo.default.cells.map(({ id }: Loose) => id)).toEqual(["card", "one"]);
    expect(details.custom.one).toEqual({ default: counting(says ? "Mine" : "One") });
  });

  it("… and so is one form of a widget that they took away, of which the text changed a word", async () => {
    const given = trees();
    (given.viewModels as Loose).widgets.demo.one.big = counting("Big");
    const { begin, type, structure, rerender, props, committed } = setup({ trees: given });
    await begin();
    type((said) => (said.templates.default.cells[0].templates.big.label = "Bigger"));
    act(() => structure().goBack());
    rerender({ ...props, trees: trees() });
    act(() => expect(structure().save()).toBe("committed"));
    expect(committed().widgets.demo.one).toEqual({ default: counting("One"), big: counting("Bigger") });
  });

  it("a widget that the text adds goes by another id when somebody else took that one meanwhile", async () => {
    const { begin, type, structure, rerender, props, committed } = setup();
    await begin();
    const added = cell({ id: "custom-1", model: "widgets.custom.custom-1" });
    type((said) => said.templates.default.cells.push({ ...added, templates: { default: counting("Mine") } }));
    act(() => structure().showView("layout"));
    const theirs = trees();
    (theirs.viewModels as Loose).widgets.custom = { "custom-1": { default: counting("Theirs") } };
    (theirs.viewModels as Loose).pages.other = { default: { engine: "list", cells: [added] } };
    rerender({ ...props, trees: theirs });
    act(() => expect(structure().save()).toBe("committed"));
    const labels = Object.entries(committed().widgets.custom as Record<string, Loose>).map(([id, held]) => [
      id,
      held.default.label,
    ]);
    expect(labels).toEqual([
      ["custom-1", "Theirs"],
      ["custom-2", "Mine"],
    ]);
  });

  it("an exported file put over everything is the same page in this text's form", async () => {
    const { begin, structure, registry, layoutEngines } = setup();
    await begin();
    const viewModels = trees().viewModels;
    (viewModels as Loose).widgets.demo.one.default.label = "From the file";
    const file = pageFile({ viewModels, registry, layoutEngines }, "demo");
    if (file === undefined) throw new Error("no page");
    act(() => structure().change(exportPageFile(file)));
    expect(structure().problem).toBeUndefined();
    expect(structure().text).toBe(structure().savedText.replace('"One"', '"From the file"'));
    act(() => structure().undo());
    expect(structure().text).toBe(structure().savedText);
  });

  it("details typed apart by hand stay where they are typed", async () => {
    const { begin, structure } = setup();
    await begin();
    const said = JSON.parse(structure().text) as Loose;
    said.widgets["widgets.demo.one"] = said.templates.default.cells[0].templates;
    delete said.templates.default.cells[0].templates;
    // The last letter of it, typed.
    const typed = JSON.stringify(said, null, 2);
    act(() => structure().change(typed.replace('"widgets.demo.one": {', '"widgets.demo.on": {')));
    act(() => structure().change(typed));
    expect(structure().text).toBe(typed);
  });
});

describe("a widget's form under the text", () => {
  it("asks for an unfinished one whose widget the text set up otherwise, and not for another", async () => {
    const { type, structure, editing, arrived, begin } = setup();
    act(() => editing().startEditing());
    await arrived();
    act(() => editing().selectCell("one"));
    act(() => editing().editingCell?.typed?.("unfinished"));
    act(() => structure().showView("page"));
    type((said) => (labelOf(said, 1).title = "Another"));
    expect(structure().formLost).toBeUndefined();
    type((said) => (labelOf(said).label = "Other words"));
    expect(structure().formLost).toBe("one");
    act(() => structure().showView("layout"));
    expect(editing().editingCell).toBeUndefined();
    await begin("layout");
  });
});

describe("where the whole page opens", () => {
  const card = ["templates", "default", "cells", 1];

  it("at the widget whose settings were opened last, and at none when there was none", async () => {
    const { structure, editing, arrived } = setup();
    act(() => editing().startEditing());
    await arrived();
    act(() => structure().showView("page"));
    expect(structure().opensAt).toBeUndefined();
    act(() => structure().goBack());
    act(() => editing().selectCell("card"));
    act(() => structure().show());
    expect(structure().opensAt).toEqual(card);
  });

  it("at the widget the caret was in, in the text before — or that was worked on after that", async () => {
    const { begin, structure, editing } = setup();
    await begin("layout");
    act(() => structure().caretAt(["cells", 1, "widget"]));
    act(() => structure().showView("page"));
    expect(structure().opensAt).toEqual(card);
    // Its caret is in the widget inside the card by now.
    act(() => structure().caretAt([...card, "templates", "default", "content", "cells", 0, "id"]));
    act(() => structure().goBack());
    act(() => structure().show());
    expect(structure().opensAt).toEqual([...card, "templates", "default", "content", "cells", 0]);
    act(() => structure().goBack());
    act(() => editing().selectCell("one"));
    act(() => structure().show());
    expect(structure().opensAt).toEqual(["templates", "default", "cells", 0]);
  });

  it("at the widget that was added, or dragged", async () => {
    const { structure, editing, arrived } = setup();
    act(() => editing().startEditing());
    await arrived();
    act(() => void editing().placeWidget("dial", { inputs: { value: "demo.count" }, on: {} }, {}));
    act(() => structure().showView("page"));
    expect(structure().opensAt).toEqual(["templates", "default", "cells", 2]);
    act(() => structure().goBack());

    document.body.innerHTML = '<div data-cell="card"><p data-cell="inside">x</p></div>';
    const pressed = document.querySelector("p");
    if (pressed === null) throw new Error("no page");
    fireEvent.pointerDown(pressed);
    const layout = JSON.parse(editing().layoutText ?? "") as Loose;
    act(() => editing().changeLayout({ ...layout, cells: [...layout.cells].reverse() }));
    act(() => structure().show());
    expect(structure().opensAt).toEqual(["templates", "default", "cells", 1]);
    document.body.innerHTML = "";
  });
});

describe("whom Save reaches", () => {
  it("names a role while its part is typed, and everybody while a role's edit sets up what they have too", async () => {
    const { begin, type, structure } = setup();
    await begin();
    expect(structure().reach).toEqual({ everyone: false, roles: [], pages: [] });
    type((said) => (said.roles.admin.view = "default"));
    expect(structure().reach.roles).toEqual(["admin"]);

    const forAdmin = setup(ADMIN);
    await forAdmin.begin();
    forAdmin.type((said) => said.roles.admin.templates.admin.cells.pop());
    expect(forAdmin.structure().reach.everyone).toBe(false);
    act(() => forAdmin.structure().undo());
    forAdmin.type((said) => (said.roles.admin.templates.admin.cells[0].templates.default.label = "For all"));
    expect(forAdmin.structure().problem).toBeUndefined();
    expect(forAdmin.structure().reach.everyone).toBe(true);
    act(() => forAdmin.structure().showView("layout"));
    expect(forAdmin.editing().reachesEveryone).toBe(true);
  });

  it("the version a role sees, chosen in its text, is the one the layout is of from then on", async () => {
    const { begin, type, structure, committed } = setup(ADMIN);
    await begin();
    type((said) => (said.roles.admin.view = "default"));
    act(() => structure().showView("layout"));
    expect(JSON.parse(structure().text).cells).toHaveLength(2);
    expect(structure().differs).toBe(false);
    act(() => expect(structure().save()).toBe("committed"));
    expect(committed().roles.admin.pages.demo.view).toBe("default");
  });

  it("nothing of it is somebody's own document", async () => {
    const { begin, type, structure, commit } = setup({ trees: { ...trees(), userViewModels: {} as UserViewModels } });
    await begin();
    type((said) => (labelOf(said).label = "x"));
    act(() => void structure().save());
    expect(Object.keys(commit.mock.calls[0]?.[0] ?? {})).toEqual(["viewModels"]);
  });
});

describe("saved as a new version", () => {
  /** What is inside the card of the page's text; the page's own cells are said before it. */
  const inCard = (said: Loose) => said.templates.default.cells[1].templates.default.content;

  it("tells what is inside a card, which every version has, from what a version has for itself", async () => {
    const { begin, type, structure, editing } = setup();
    const shared = () => structure().place.everyVersion;
    await begin();
    expect(shared()).toBeUndefined();
    type((said) => (labelOf(said).label = "Two"));
    expect(shared()).toBeUndefined();
    type((said) => (inCard(said).cells[0].templates.default.label = "Said inside"));
    expect(shared()).toBeUndefined();
    type((said) => inCard(said).cells.push(cell({ id: "again", model: "widgets.demo.inside" })));
    expect(structure().problem).toBeUndefined();
    expect(shared()).toBe("inside");
    type((said) => said.templates.default.cells.reverse());
    expect(shared()).toBe("inside");
    // … and so it is once it is a change of the edit, until that is taken back.
    act(() => structure().showView("layout"));
    expect(editing().place.everyVersion).toBe("inside");
    act(() => structure().undo());
    expect(shared()).toBeUndefined();
  });

  it("… and a card that is new or taken off is the version's own, with what is in it", async () => {
    // A card that the builder made goes with its details.
    const { viewModels, userViewModels } = JSON.parse(
      JSON.stringify(trees()).replaceAll("widgets.demo.card", "widgets.custom.card"),
    ) as { viewModels: Loose; userViewModels: EditableTrees["userViewModels"] };
    viewModels.widgets.custom = { card: viewModels.widgets.demo.card };
    const taken = setup({ trees: { viewModels, userViewModels } });
    await taken.begin();
    taken.type((said) => said.templates.default.cells.pop());
    expect(taken.structure().problem).toBeUndefined();
    expect((taken.structure().shownTrees?.viewModels.widgets as Loose).custom?.card).toBeUndefined();
    expect(taken.structure().place.everyVersion).toBeUndefined();
    const added = setup();
    await added.begin();
    added.type((said) =>
      said.templates.default.cells.push({
        ...cell({ id: "other", widget: "box", model: "widgets.demo.other" }),
        templates: { default: { title: "Other", content: { engine: "list", cells: [boxed] } } },
      }),
    );
    expect(added.structure().problem).toBeUndefined();
    expect(added.structure().place.everyVersion).toBeUndefined();
  });

  it("… for a role: what it has inside a card for itself is its version's, what everybody has is not", async () => {
    const stored = trees();
    const page = (stored.viewModels as Loose).roles.admin.pages.demo;
    page.templates.admin.cells.push(cell({ id: "card", widget: "box", model: "widgets.demo.card" }));
    const empty = { engine: "list", cells: [] };
    page.viewCells = { admin: { card: { settings: { default: { content: { engine: "list", cells: [boxed] } } } } } };
    const own = setup({ ...ADMIN, trees: stored });
    await own.begin();
    own.type((said) => (said.roles.admin.viewCells.admin.card.settings.default.content = empty));
    expect(own.structure().problem).toBeUndefined();
    expect(own.structure().place.everyVersion).toBeUndefined();
    const all = setup({ ...ADMIN, trees: stored });
    await all.begin();
    all.type((said) => (said.roles.admin.templates.admin.cells[1].templates.default.content = empty));
    expect(all.structure().problem).toBeUndefined();
    expect(all.structure().place.everyVersion).toBe("inside");
    all.type((said) => (said.roles.admin.viewCells.admin.card.settings.default.content = empty));
    expect(all.structure().place.everyVersion).toBe("inside");
  });

  it("keeps what the text changed in other versions and roles; the version it was of stays as it was", async () => {
    const stored = trees();
    const [one] = (stored.viewModels as Loose).pages.demo.default.cells;
    (stored.viewModels as Loose).pages.demo.compact = { engine: "list", cells: [one] };
    (stored.viewModels as Loose).pages.demo.old = { engine: "list", cells: [] };
    const { begin, type, structure, saveAs, committed, editing } = setup({ trees: stored });
    await begin();
    type((said) => {
      said.templates.default.cells.reverse();
      said.templates.compact.cells = [];
      delete said.templates.old;
      said.roles.admin.view = "compact";
    });
    expect(structure().problem).toBeUndefined();
    saveAs("mine");
    const { pages, roles, widgets } = committed();
    const { default: original } = (stored.viewModels as Loose).pages.demo;
    expect(pages.demo).toEqual({
      default: original,
      compact: { engine: "list", cells: [] },
      mine: { ...original, cells: [...original.cells].reverse() },
    });
    expect(roles.admin.pages.demo.view).toBe("compact");
    expect(widgets).toEqual(stored.viewModels.widgets);
    // The edit is over, and the page is shown.
    expect([editing().editing, structure().open]).toEqual([false, false]);
  });

  it("… for a role: its other versions, and none of the one the edit made on the way", async () => {
    const stored = trees();
    const page = (stored.viewModels as Loose).roles.admin.pages.demo;
    page.templates.spare = page.templates.admin;
    const { begin, type, saveAs, committed } = setup({ ...ADMIN, trees: stored });
    await begin();
    type((said) => {
      said.roles.admin.templates.admin.cells = [cell({ id: "card", widget: "box", model: "widgets.demo.card" })];
      said.roles.admin.templates.spare = { engine: "list", cells: [] };
    });
    saveAs("mine");
    const { templates, view } = committed().roles.admin.pages.demo;
    expect(templates.admin).toEqual(page.templates.admin);
    expect(templates.spare.cells).toEqual([]);
    expect(templates.mine.cells).toHaveLength(1);
    expect(view).toBe("mine");

    const guest = setup({ target: { role: "guest" }, roles: ["guest"] });
    await guest.begin("layout");
    guest.type((said) => said.cells.reverse());
    guest.saveAs("mine");
    expect(Object.keys(guest.committed().roles.guest.pages.demo.templates)).toEqual(["mine"]);
  });
});
