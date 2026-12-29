/**
 * ONE edit of a page and of every layout inside its widgets (doc/ADR/0009-containers.md): `usePageEditing`,
 * `usePageStructure` and `useLayoutNavigation` on one `at`, as a host composes them. Going in and out keeps the edit;
 * each layout is counted against itself as it is saved; Undo leads to where a change was made; a layout that is gone
 * leads up; and nobody may do more on two levels than on one.
 */
import { act, waitFor } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { getPath } from "@wirework/schema";
import type { EditableTrees } from "../use-commit";
import { cell } from "./fixtures";
import { count, host, list, nested, placed, rolesOf, TARGETS, type HostProps } from "./nested-host";

/** What the first Save wrote. */
const written = ({ commit }: ReturnType<typeof host>, path: string) => getPath(commit.mock.calls[0]?.[0], path);

describe("one edit of the page and all that is inside its widgets", () => {
  it.each(TARGETS)(
    "%s: goes in, further in and back up with every change kept, and one Save writes them all",
    (_, target) => {
      const { now, begin, into, up, change, save, waiting, names, commit } = host({ target, roles: rolesOf(target) });
      begin();
      into("outer");
      expect(now().at).toBe("outer");
      change(list(placed("deep", "box"), placed("middle")));
      into("deep");
      expect(now().at).toBe("outer/deep");
      change(list());
      up();
      up();
      expect(now().at).toBeUndefined();
      change(list(placed("outer", "box"), placed("top"), placed("shelf", "shelf")));
      expect(now().editing.editing).toBe(true);
      expect(waiting()).toBe(3);
      expect(names()).toEqual(["the page", "outer", "outer/deep"]);
      expect(commit).not.toHaveBeenCalled();
      expect(save()).toBe("committed");
      expect(commit).toHaveBeenCalledTimes(1);
    },
  );

  it("takes along what is typed in an open form, as a change of the layout it was typed in", () => {
    const { now, begin, into, up, waiting, names } = host();
    begin();
    into("outer");
    act(() => now().editing.selectCell("middle"));
    act(() =>
      now().editing.editingCell?.typed?.({
        bindings: { inputs: {}, on: {} },
        settings: { label: "Typed" },
        rewired: false,
      }),
    );
    expect(names()).toEqual(["outer"]);
    up();
    expect(now().at).toBeUndefined();
    expect(now().editing.editingCell).toBeUndefined();
    expect(waiting()).toBe(1);
    expect(names()).toEqual(["outer"]);
  });

  it.each(["up", "in"] as const)("stays with a form that is not finished, which is pointed at (%s)", (way) => {
    const { now, begin, into, up } = host();
    begin();
    into("outer");
    act(() => now().editing.selectCell("middle"));
    act(() => now().editing.editingCell?.typed?.("unfinished"));
    if (way === "up") up();
    else into("deep");
    expect(now().at).toBe("outer");
    expect(now().editing.editingCell?.asked).toBeDefined();
    expect(now().layout.held).toEqual({ because: "form" });
  });

  it("takes along what was changed in the text, and shows the text of the layout above", () => {
    const { now, begin, into, up, waiting, names } = host();
    begin();
    into("outer");
    act(() => now().structure.show());
    act(() => now().structure.change(JSON.stringify(list(placed("middle")))));
    expect(names()).toEqual(["outer"]);
    up();
    expect(now().at).toBeUndefined();
    expect(now().structure.open).toBe(true);
    expect(now().structure.changed).toBe(false);
    expect(JSON.parse(now().structure.text)).toEqual(nested().viewModels.pages["demo"]?.["default"]);
    expect(waiting()).toBe(1);
    expect(names()).toEqual(["outer"]);
  });

  it("stays with a text that has a mistake, and says that the text is why; nothing is asked twice", () => {
    const { now, begin, into, up } = host();
    begin();
    into("outer");
    act(() => now().structure.show());
    act(() => now().structure.change("{"));
    up();
    expect(now().at).toBe("outer");
    expect(now().structure.text).toBe("{");
    expect(now().layout.held).toEqual({ because: "text" });
    act(() => now().structure.undo());
    up();
    expect(now().at).toBeUndefined();
    expect(now().layout.held).toBeUndefined();
  });

  it("waits to be told before a text takes away the widget whose form is not finished", () => {
    const { now, begin, into, up, waiting } = host();
    begin();
    into("outer");
    act(() => now().editing.selectCell("middle"));
    act(() => now().editing.editingCell?.typed?.("unfinished"));
    act(() => now().structure.show());
    act(() => now().structure.change(JSON.stringify(list(placed("deep", "box")))));
    up();
    expect(now().at).toBe("outer");
    const held = now().layout.held;
    if (held?.because !== "form-lost") throw new Error("nothing says why it stays");
    act(() => held.goOn());
    expect(now().at).toBeUndefined();
    expect(now().editing.editingCell).toBeUndefined();
    expect(waiting()).toBe(1);
  });

  it.each(["up", "in"] as const)(
    "regression: waits to be told before a widget that is set up and not on the page yet is left behind (%s)",
    (way) => {
      const { now, begin, into, up } = host();
      const go = () => (way === "up" ? up() : into("deep"));
      begin();
      into("outer");
      act(() => now().editing.setUnplaced(true));
      go();
      expect(now().at).toBe("outer");
      const held = now().layout.held;
      if (held?.because !== "unplaced") throw new Error("nothing says why it stays");
      // Asked for again it is asked again: a new object each time.
      go();
      expect(now().layout.held).not.toBe(held);
      act(() => held.goOn());
      expect(now().at).toBe(way === "up" ? undefined : "outer/deep");
      expect(now().layout.held).toBeUndefined();
    },
  );

  it("asks one thing after the other: the widget that is left out, and the one the text takes away", () => {
    const { now, begin, into, up } = host();
    begin();
    into("outer");
    act(() => now().editing.selectCell("middle"));
    act(() => now().editing.editingCell?.typed?.("unfinished"));
    act(() => now().editing.setUnplaced(true));
    act(() => now().structure.show());
    act(() => now().structure.change(JSON.stringify(list(placed("deep", "box")))));
    up();
    const asked: string[] = [];
    for (let held = now().layout.held; held !== undefined; held = now().layout.held) {
      asked.push(held.because);
      if (!("goOn" in held)) break;
      act(held.goOn);
    }
    expect(asked).toEqual(["unplaced", "form-lost"]);
    expect(now().at).toBeUndefined();
  });

  it("begins an edit on going in where none is open, and leads nowhere up from the page", () => {
    const { now, into, up } = host();
    up();
    expect(now().at).toBeUndefined();
    into("outer");
    expect(now().editing.editing).toBe(true);
    expect(now().at).toBe("outer");
  });

  it("leads back to the widget one was inside of, on the layout it shows — until the next change", () => {
    const { now, begin, into, up } = host();
    begin();
    into("shelf", "tabs.1.content");
    up();
    expect(now().editing.arrived).toEqual({ cellId: "shelf", layoutPath: "tabs.1.content" });
    act(() => now().editing.removeCellById("top"));
    expect(now().editing.arrived).toBeUndefined();
  });

  it("leads back two levels at once, to the widget on the page", () => {
    const { now, begin, into } = host();
    begin();
    into("outer");
    into("deep");
    act(() => void now().layout.goTo(undefined));
    expect(now().editing.arrived).toEqual({ cellId: "outer", layoutPath: "content" });
  });
});

describe("what the changes of several layouts come to", () => {
  it.each(TARGETS)(
    "regression: %s, moved there and back inside is no change after going up either, and writes nothing",
    (_, target) => {
      const { begin, into, up, change, save, waiting, names, commit } = host({ target, roles: rolesOf(target) });
      begin();
      into("outer");
      change(list());
      change(list(placed("middle"), placed("deep", "box")));
      expect(waiting()).toBe(0);
      up();
      expect(waiting()).toBe(0);
      expect(names()).toEqual([]);
      expect(save()).toBe("unchanged");
      expect(commit).not.toHaveBeenCalled();
    },
  );

  it("regression: a change of the page is saved without what came to nothing inside: no layout of one's own is made there", () => {
    const { begin, into, up, change, save, waiting, commit } = host();
    begin();
    into("outer");
    change(list());
    change(list(placed("middle"), placed("deep", "box")));
    up();
    change(list(placed("outer", "box"), placed("shelf", "shelf")));
    expect(waiting()).toBe(1);
    save();
    const own = getPath(commit.mock.calls[0]?.[0], "userViewModels.pages.demo");
    expect(own).toMatchObject({ view: "my-own" });
    expect(own).not.toHaveProperty("viewCells");
  });

  it("the page put back by hand leaves what was changed inside", () => {
    const { begin, into, up, change, save, waiting, names, commit } = host({ target: "base" });
    begin();
    change(list());
    change(list(placed("top"), placed("outer", "box"), placed("shelf", "shelf")));
    into("outer");
    change(list(placed("middle")));
    up();
    expect(waiting()).toBe(1);
    expect(names()).toEqual(["outer"]);
    save();
    expect(getPath(commit.mock.calls[0]?.[0], "viewModels.widgets.team.outer.default.content")).toEqual(
      list(placed("middle")),
    );
    expect(getPath(commit.mock.calls[0]?.[0], "viewModels.pages")).toEqual(nested().viewModels.pages);
  });

  it("what was done inside a widget that this edit added and took away again is nobody's", () => {
    const { now, begin, into, up, waiting, save, commit } = host({ target: "base" });
    begin();
    act(() => void now().editing.placeWidget("box", { inputs: {}, on: {} }, {}));
    into("custom-1");
    act(() => void now().editing.placeWidget("counter", { inputs: {}, on: {} }, { label: "New" }));
    expect(waiting()).toBe(2);
    up();
    act(() => now().editing.removeCellById("custom-1"));
    expect(waiting()).toBe(0);
    expect(save()).toBe("unchanged");
    expect(commit).not.toHaveBeenCalled();
  });

  it("… nor are the words given to a widget in there: nothing of it is left behind", () => {
    const { now, begin, into, up, waiting, save, commit } = host({ target: "base" });
    begin();
    act(() => void now().editing.placeWidget("box", { inputs: {}, on: {} }, {}));
    into("custom-1");
    act(() => void now().editing.placeWidget("counter", { inputs: {}, on: {} }, { label: "New" }));
    act(() => now().editing.selectCell("custom-2"));
    const open = now().editing.editingCell;
    if (open === undefined) throw new Error("no form is open");
    act(() => now().editing.saveWidget(open, { inputs: {}, on: {} }, { label: "Said" }));
    up();
    act(() => now().editing.removeCellById("custom-1"));
    expect(waiting()).toBe(0);
    expect(save()).toBe("unchanged");
    expect(commit).not.toHaveBeenCalled();
  });

  it("settings of a widget inside stay a change when the layouts are the saved ones again", () => {
    const { now, begin, into, up, waiting, save, commit } = host();
    begin();
    into("outer");
    act(() => now().editing.selectCell("middle"));
    const open = now().editing.editingCell;
    if (open === undefined) throw new Error("no form is open");
    act(() => now().editing.saveWidget(open, { inputs: {}, on: {} }, { label: "Mine" }));
    up();
    expect(waiting()).toBe(1);
    save();
    expect(getPath(commit.mock.calls[0]?.[0], "userViewModels")).toEqual({
      pages: { demo: { cells: { "outer/middle": { settings: { default: { label: "Mine" } } } } } },
    });
  });
});

describe("what Save writes is the page that is shown", () => {
  /** A widget's form filled in and taken into the edit. */
  const say = ({ now }: ReturnType<typeof host>, cellId: string, settings: Record<string, unknown>) => {
    act(() => now().editing.selectCell(cellId));
    const open = now().editing.editingCell;
    if (open === undefined) throw new Error("no form is open");
    act(() => now().editing.saveWidget(open, { inputs: {}, on: {} }, settings));
  };
  const add = ({ now }: ReturnType<typeof host>, widget: string, settings: Record<string, unknown> = {}) =>
    act(() => void now().editing.placeWidget(widget, { inputs: {}, on: {} }, settings));
  /** A page with one shelf, and the tabs it is saved with. */
  const withTabs = (...labels: string[]): EditableTrees => {
    const trees = nested();
    const tabs = labels.map((label) => ({ label, content: list() }));
    Object.assign(trees.viewModels.widgets["team"] as object, { shelf: { default: { tabs } } });
    return trees;
  };

  it("regression: a widget added in one tab is saved when the tab before it is taken away", () => {
    const page = host({ target: "base", trees: withTabs("Runs", "History", "More") });
    page.begin();
    page.into("shelf", "tabs.1.content");
    add(page, "counter", { label: "New" });
    page.up();
    say(page, "shelf", {
      tabs: [
        { label: "History", content: list(cell()) },
        { label: "More", content: list() },
      ],
    });
    expect(page.waiting()).toBe(2);
    expect(page.names()).toEqual(["the page", "shelf/tabs.1.content"]);
    expect(page.save()).toBe("committed");
    expect(written(page, "viewModels.widgets.team.shelf.default.tabs.0.content")).toEqual(list(cell()));
    expect(written(page, "viewModels.widgets.custom.custom-1.default")).toMatchObject({ label: "New" });
  });

  it("… and what came to nothing in another widget is no change all the same", () => {
    const page = host({ target: "base", trees: withTabs("Runs", "History", "More") });
    page.begin();
    page.into("outer");
    page.change(list());
    page.change(list(placed("middle"), placed("deep", "box")));
    page.up();
    page.into("shelf", "tabs.1.content");
    add(page, "counter");
    page.up();
    say(page, "shelf", {
      tabs: [
        { label: "History", content: list(cell()) },
        { label: "More", content: list() },
      ],
    });
    expect(page.waiting()).toBe(2);
    expect(page.names()).toEqual(["the page", "shelf/tabs.1.content"]);
  });

  it("regression: … and one taken out again, once its tab has another number, is not", () => {
    const page = host({ target: "base", trees: withTabs("Runs", "History", "More") });
    page.begin();
    page.into("shelf", "tabs.2.content");
    add(page, "counter");
    page.up();
    say(page, "shelf", {
      tabs: [
        { label: "Runs", content: list() },
        { label: "More", content: list(cell()) },
      ],
    });
    page.into("shelf", "tabs.1.content");
    act(() => page.now().editing.removeCellById("custom-1"));
    page.save();
    expect(written(page, "viewModels.widgets.team.shelf.default.tabs")).toEqual([
      { label: "Runs", content: list() },
      { label: "More", content: list() },
    ]);
  });

  it("regression: what is inside a card added in this edit stays in it when that card is wrapped in another", () => {
    const page = host({ target: "base" });
    page.begin();
    page.into("outer");
    add(page, "box");
    page.into("custom-1");
    add(page, "counter", { label: "Kept" });
    page.up();
    act(() => page.now().editing.wrapCell("custom-1", "box"));
    expect(page.waiting()).toBe(3);
    page.save();
    const inside = (id: string) => getPath(written(page, `viewModels.widgets.custom.${id}.default`), "content.cells");
    expect(inside("custom-3")).toMatchObject([{ id: "custom-1" }]);
    expect(inside("custom-1")).toMatchObject([{ id: "custom-2" }]);
    expect(written(page, "viewModels.widgets.custom.custom-2.default")).toMatchObject({ label: "Kept" });
  });

  it.each(["taken to the page", "still in the text"])(
    "regression: a card reset to the original, and its own inside put back by text (%s), is saved with that inside",
    (when) => {
      const own = host();
      own.begin();
      own.into("outer");
      own.change(list(placed("middle")));
      own.save();
      own.begin();
      act(() => own.now().editing.resetLayout("outer"));
      own.into("outer");
      expect(own.now().editing.cells).toHaveLength(2);
      act(() => own.now().structure.show());
      const text = own.now().structure.savedText;
      act(() => own.now().structure.change(when === "still in the text" ? `${text} ` : text));
      if (when !== "still in the text") act(() => own.now().structure.goBack());
      // The page is the saved one again: nothing waits, and Save has nothing to write.
      expect(own.waiting()).toBe(0);
      expect(own.save()).toBe("unchanged");
      own.begin();
      own.into("outer");
      expect(own.now().editing.cells.map(({ key }) => key)).toEqual(["middle"]);
    },
  );

  describe.each(["added", "wrapped around another"])("a widget %s after one was taken out", (how) => {
    it.each(["by its button", "in the text"])(
      "regression: does not bring that one back (taken out %s), on whatever level it was",
      (way) => {
        const trees = nested();
        Object.assign(trees.viewModels.widgets["team"] as object, {
          outer: { default: { title: "Outer", content: list(placed("middle"), cell()) } },
        });
        trees.viewModels.widgets["custom"] = { "custom-1": count("Old") };
        const page = host({ target: "base", trees });
        const { now } = page;
        page.begin();
        page.into("outer");
        if (way === "by its button") act(() => now().editing.removeCellById("custom-1"));
        else {
          act(() => now().structure.show());
          act(() => now().structure.change(JSON.stringify(list(placed("middle")))));
        }
        page.up();
        if (way !== "by its button") act(() => now().structure.goBack());
        if (how === "added") add(page, "counter", { label: "New" });
        else act(() => now().editing.wrapCell("top", "box"));
        expect(page.names()).toEqual(["the page", "outer"]);
        page.save();
        expect(written(page, "viewModels.widgets.team.outer.default.content")).toEqual(list(placed("middle")));
        expect(Object.keys(written(page, "viewModels.widgets.custom") as object)).toEqual(["custom-2"]);
      },
    );
  });

  it("a new widget gets no id that a text gave a cell", () => {
    const page = host({ target: "base" });
    page.begin();
    page.into("outer");
    act(() => page.now().structure.show());
    const brought = cell({ model: "widgets.team.run" });
    act(() => page.now().structure.change(JSON.stringify(list(placed("middle"), placed("deep", "box"), brought))));
    act(() => page.now().structure.goBack());
    add(page, "counter");
    expect(page.now().editing.cells.map(({ key }) => key)).toEqual(["middle", "deep", "custom-1", "custom-2"]);
  });

  it("an id is given once in an edit, also when its widget is taken away again", () => {
    const page = host({ target: "base" });
    page.begin();
    add(page, "box");
    act(() => page.now().editing.removeCellById("custom-1"));
    add(page, "box");
    expect(page.now().editing.cells.at(-1)?.key).toBe("custom-2");
  });

  it("changes that come to nothing together are none: made inside a card, then the card reset", () => {
    const { now, begin, into, up, change, waiting, names, save, commit } = host();
    begin();
    into("outer");
    change(list(placed("middle")));
    up();
    act(() => now().editing.resetLayout("outer"));
    expect(waiting()).toBe(0);
    expect(names()).toEqual([]);
    // … also beside another change, which is the only one that is counted.
    act(() => now().editing.removeCellById("top"));
    expect(waiting()).toBe(1);
    expect(names()).toEqual(["the page"]);
    act(() => now().structure.undo());
    expect(save()).toBe("unchanged");
    expect(commit).not.toHaveBeenCalled();
  });
});

describe("Undo and Redo over several layouts", () => {
  it("each leads to the layout the change was made in, and does it there", () => {
    const { now, begin, into, up, change, waiting } = host();
    begin();
    into("outer");
    change(list(placed("middle")));
    up();
    change(list(placed("top"), placed("outer", "box")));
    act(() => now().structure.undo());
    expect(now().at).toBeUndefined();
    expect(now().editing.cells).toHaveLength(3);
    act(() => now().structure.undo());
    expect(now().at).toBe("outer");
    expect(now().editing.cells).toHaveLength(2);
    expect(waiting()).toBe(0);
    act(() => now().structure.redo());
    expect(now().at).toBe("outer");
    expect(now().editing.cells).toHaveLength(1);
    act(() => now().structure.redo());
    expect(now().at).toBeUndefined();
    expect(now().editing.cells).toHaveLength(2);
    expect(now().structure.place.gone).toBeUndefined();
  });

  it("what is typed in a form here goes first: nobody is led away from it", () => {
    const { now, begin, into, change } = host();
    begin();
    change(list(placed("top"), placed("outer", "box")));
    into("outer");
    act(() => now().editing.selectCell("middle"));
    act(() =>
      now().editing.editingCell?.typed?.({
        bindings: { inputs: {}, on: {} },
        settings: { label: "Typed" },
        rewired: false,
      }),
    );
    act(() => now().structure.undo());
    expect(now().at).toBe("outer");
    act(() => now().structure.undo());
    expect(now().at).toBeUndefined();
  });

  it("regression: taking back the widget one is inside of leads up to where it was, and says which one is gone", () => {
    const { now, begin, into } = host({ target: "base" });
    begin();
    act(() => void now().editing.placeWidget("box", { inputs: {}, on: {} }, { title: "New" }));
    into("custom-1");
    act(() => now().structure.undo());
    expect(now().at).toBeUndefined();
    expect(now().editing.plan.problem).toBeUndefined();
    expect(now().structure.place.gone?.level.cell?.viewModel).toMatchObject({ title: "New" });
    // … and Redo brings it to the layout it belongs to.
    act(() => now().structure.redo());
    expect(now().at).toBeUndefined();
    expect(now().editing.cells.map(({ key }) => key)).toContain("custom-1");
  });

  it("a text taken back on one layout is not brought to another that says the same", () => {
    const trees = nested();
    const same = list(placed("middle"));
    Object.assign(trees.viewModels.widgets["team"] as object, {
      outer: { default: { title: "Outer", content: same } },
      shelf: { default: { tabs: [{ label: "Runs", content: same }] } },
    });
    const { now, begin, into, up } = host({ trees });
    begin();
    into("outer");
    act(() => now().structure.show());
    act(() => now().structure.change(JSON.stringify(list())));
    act(() => now().structure.undo());
    expect(now().structure.canRedo).toBe(true);
    up();
    act(() => now().structure.goBack());
    into("shelf", "tabs.0.content");
    expect(now().structure.canRedo).toBe(false);
  });
});

/** The stored page as somebody else saved it: without a widget, or with other widgets. */
const without = (id: string): EditableTrees => {
  const trees = nested();
  const page = trees.viewModels.pages["demo"];
  if (page !== undefined)
    page["default"] = list(
      ...[placed("top"), placed("outer", "box"), placed("shelf", "shelf")].filter((one) => one.id !== id),
    );
  return trees;
};

describe("a layout that is not there any more", () => {
  it.each(TARGETS)(
    "regression: %s, somebody else takes the widget off the page: one is led up, and its changes are said to be lost",
    (_, target) => {
      const { now, begin, into, change, given, waiting, save, commit } = host({ target, roles: rolesOf(target) });
      begin();
      into("outer");
      into("deep");
      change(list());
      given({ target, roles: rolesOf(target), trees: without("outer") });
      expect(now().at).toBeUndefined();
      expect(now().editing.plan.problem).toBeUndefined();
      const { gone, lost, changedIn } = now().structure.place;
      expect(gone?.level.cell?.viewModel).toMatchObject({ title: "Deep" });
      expect(lost).toBe(1);
      expect(changedIn).toEqual([]);
      expect(waiting()).toBe(0);
      expect(save()).toBe("unchanged");
      expect(commit).not.toHaveBeenCalled();
    },
  );

  it("the other changes are saved without them", () => {
    const { now, begin, into, up, change, given, waiting, save, commit } = host({ target: "base" });
    begin();
    into("outer");
    change(list());
    up();
    into("shelf", "tabs.0.content");
    change(list());
    given({ target: "base", trees: without("outer") });
    expect(now().at).toBe("shelf/tabs.0.content");
    expect(now().structure.place.gone).toBeUndefined();
    expect(now().structure.place.lost).toBe(1);
    expect(waiting()).toBe(1);
    expect(save()).toBe("committed");
    expect(getPath(commit.mock.calls[0]?.[0], "viewModels.widgets.team.shelf.default.tabs.0.content")).toEqual(list());
    expect(getPath(commit.mock.calls[0]?.[0], "viewModels.widgets.team.outer.default.content.cells")).toHaveLength(2);
  });

  it("regression: only what would have been saved is lost, not what came to nothing before", () => {
    const { now, begin, into, change, given, waiting } = host();
    begin();
    into("outer");
    change(list(placed("deep", "box"), placed("middle")));
    into("deep");
    change(list());
    change(list(placed("bottom")));
    expect(waiting()).toBe(1);
    given({ trees: without("outer") });
    expect(now().structure.place.lost).toBe(1);
    // … and so it stays, whatever is done next.
    change(list(placed("top")));
    expect(now().structure.place.lost).toBe(1);
    expect(waiting()).toBe(1);
  });

  it("a text typed inside it counts as lost, too", () => {
    const { now, begin, into, given } = host();
    begin();
    into("outer");
    act(() => now().structure.show());
    act(() => now().structure.change(JSON.stringify(list())));
    given({ trees: without("outer") });
    expect(now().at).toBeUndefined();
    expect(now().structure.changed).toBe(false);
    expect(now().structure.place.lost).toBe(1);
  });

  it("regression: another version chosen for a role hides the widget one is in: its inside is left", () => {
    const trees = nested();
    const page = trees.viewModels.pages["demo"];
    if (page !== undefined) page["short"] = list(placed("top"));
    const { now, begin, into } = host({ trees, target: { role: "qa" }, roles: ["qa"] });
    begin();
    into("outer");
    act(() => now().editing.chooseView("short"));
    expect(now().at).toBeUndefined();
    expect(now().editing.cells.map(({ key }) => key)).toEqual(["top"]);
    expect(now().structure.place.gone?.level.at).toBe("outer");
  });

  it("a tab somebody else took away leads to the page as well", () => {
    const { now, begin, into, given } = host();
    begin();
    into("shelf", "tabs.1.content");
    const trees = nested();
    Object.assign(trees.viewModels.widgets["team"] as object, {
      shelf: { default: { tabs: [{ label: "Runs", content: list(placed("run")) }] } },
    });
    given({ trees });
    expect(now().at).toBeUndefined();
  });
});

describe("somebody else saves while a widget is out, or was put back by the text", () => {
  /** "Top" and the card "Boxed" with a counter in it, all three a builder's: what is taken out for everyone is gone with its words. */
  const built = (title = "Boxed", ...inside: string[]): EditableTrees => ({
    viewModels: {
      pages: { demo: { default: list(own("custom-3"), own("custom-2", "box")) } },
      widgets: {
        custom: {
          "custom-3": count("Top"),
          "custom-2": { default: { title, content: list(...inside.map((id) => own(id))) } },
          ...Object.fromEntries(inside.map((id) => [id, count(`${title} ${id}`)])),
        },
      },
    },
    userViewModels: {},
  });
  const own = (id: string, widget = "counter") => cell({ id, widget, model: `widgets.custom.${id}` });
  const text = ({ now }: ReturnType<typeof host>, layout: string | object) => {
    act(() => now().structure.show());
    act(() => now().structure.change(typeof layout === "string" ? layout : JSON.stringify(layout)));
  };
  const back = ({ now }: ReturnType<typeof host>) => act(() => now().structure.goBack());
  const widgets = (page: ReturnType<typeof host>) => written(page, "viewModels.widgets.custom");

  it("regression: a widget taken out and put back is no change, and what they called it stays", () => {
    const page = host({ target: "base", trees: built("Boxed", "custom-1") });
    const { now, begin, given, waiting, save } = page;
    begin();
    act(() => now().editing.removeCellById("custom-2"));
    text(page, now().structure.savedText);
    back(page);
    expect(waiting()).toBe(0);
    given({ target: "base", trees: built("Theirs", "custom-1") });
    expect(waiting()).toBe(0);
    expect(now().editing.cells.at(-1)?.viewModel).toMatchObject({ title: "Theirs" });
    expect(save()).toBe("unchanged");
  });

  it.each(["taken to the page", "still in the text"])(
    "regression: beside another change it comes back as they saved it, with what they put inside (%s)",
    (when) => {
      const page = host({ target: "base", trees: built("Boxed", "custom-1") });
      const { now, begin, given, save } = page;
      begin();
      act(() => now().editing.removeCellById("custom-2"));
      text(page, list(own("custom-2", "box")));
      if (when === "taken to the page") back(page);
      given({ target: "base", trees: built("Theirs", "custom-1", "custom-4") });
      expect(save()).toBe("committed");
      const { "custom-3": _out, ...rest } = built("Theirs", "custom-1", "custom-4").viewModels.widgets[
        "custom"
      ] as Record<string, unknown>;
      expect(widgets(page)).toEqual(rest);
    },
  );

  it("… and without what they took out of it: nothing of that is left behind", () => {
    const page = host({ target: "base", trees: built("Boxed", "custom-1") });
    page.begin();
    act(() => page.now().editing.removeCellById("custom-2"));
    text(page, list(own("custom-2", "box")));
    back(page);
    page.given({ target: "base", trees: built("Theirs") });
    page.save();
    expect(widgets(page)).toEqual({ "custom-2": { default: { title: "Theirs", content: list() } } });
  });

  it("… with the words this edit gave it before", () => {
    const page = host({ target: "base", trees: built("Boxed", "custom-1") });
    const { now } = page;
    page.begin();
    act(() => now().editing.selectCell("custom-2"));
    const open = now().editing.editingCell;
    act(() => open && now().editing.saveWidget(open, { inputs: {}, on: {} }, { title: "Mine" }));
    act(() => now().editing.removeCellById("custom-2"));
    text(page, list(own("custom-2", "box")));
    back(page);
    page.given({ target: "base", trees: built("Theirs", "custom-1") });
    page.save();
    expect(written(page, "viewModels.widgets.custom.custom-2.default.title")).toBe("Mine");
    expect(written(page, "viewModels.widgets.custom.custom-1.default.label")).toBe("Theirs custom-1");
  });

  it("one that they took off the page is whole when the text has it: nothing of theirs is written over", () => {
    const page = host({ target: "base", trees: built("Boxed", "custom-1") });
    page.begin();
    text(page, list(own("custom-2", "box")));
    back(page);
    const { "custom-3": top } = built().viewModels.widgets["custom"] as Record<string, unknown>;
    page.given({
      target: "base",
      trees: {
        viewModels: { pages: { demo: { default: list(own("custom-3")) } }, widgets: { custom: { "custom-3": top } } },
        userViewModels: {},
      },
    });
    page.save();
    const { "custom-3": _out, ...rest } = built("Boxed", "custom-1").viewModels.widgets["custom"] as Record<
      string,
      unknown
    >;
    expect(widgets(page)).toEqual(rest);
  });

  it.each(TARGETS)(
    "regression: %s, a layout put back to the saved one is the one THEY saved since, on the page and inside a widget",
    (_, target) => {
      const roles = rolesOf(target);
      const page = host({ target, roles });
      const { now, begin, into, given, waiting, save } = page;
      begin();
      act(() => now().editing.removeCellById("top"));
      text(page, now().structure.savedText);
      back(page);
      into("outer");
      act(() => now().editing.removeCellById("middle"));
      text(page, now().structure.savedText);
      back(page);
      expect(waiting()).toBe(0);
      const trees = nested();
      trees.viewModels.pages["demo"] = {
        default: list(placed("outer", "box"), placed("shelf", "shelf"), placed("top")),
      };
      Object.assign(trees.viewModels.widgets["team"] as object, {
        outer: { default: { title: "Outer", content: list(placed("deep", "box"), placed("middle"), placed("run")) } },
      });
      given({ target, roles, trees });
      expect(waiting()).toBe(0);
      expect(now().editing.cells.map(({ key }) => key)).toEqual(["deep", "middle", "run"]);
      act(() => void now().layout.goUp());
      expect(now().editing.cells.map(({ key }) => key)).toEqual(["outer", "shelf", "top"]);
      expect(save()).toBe("unchanged");
    },
  );
});

describe("the text of the whole page, on whatever level somebody is", () => {
  const page = async (props: Partial<HostProps> = {}) => {
    const one = host({ target: "base", wholePage: true, rewires: true, ...props });
    one.begin();
    await waitFor(() => expect(one.now().structure.wholePage).toBe("offered"));
    return one;
  };
  type Page = Awaited<ReturnType<typeof page>>;
  const type = ({ now }: Page, from: string, to: string) => {
    act(() => now().structure.showView("page"));
    expect(now().structure.text).toContain(from);
    act(() => now().structure.change(now().structure.text.replace(from, to)));
    expect(now().structure.problem).toBeUndefined();
  };

  it("is a change of the page: said to be there, also while it is typed, and Undo and Redo lead there", async () => {
    const one = await page();
    one.into("outer");
    one.change(list(placed("middle")));
    type(one, '"label": "Top"', '"label": "Typed"');
    expect([one.waiting(), one.names()]).toEqual([2, ["the page", "outer"]]);
    act(() => one.now().structure.showView("layout"));
    expect([one.waiting(), one.names(), one.now().at]).toEqual([2, ["the page", "outer"], "outer"]);
    act(() => one.now().structure.undo());
    expect([one.waiting(), one.names(), one.now().at]).toEqual([1, ["outer"], undefined]);
    one.into("outer");
    act(() => one.now().structure.redo());
    expect([one.waiting(), one.now().at]).toEqual([2, undefined]);
  });

  it("goes along to another level, and a change that it undoes there is none any more", async () => {
    const one = await page();
    one.into("outer");
    one.change(list(placed("middle")));
    act(() => one.now().structure.showView("page"));
    act(() => one.now().structure.change(` ${one.now().structure.savedText}`));
    expect([one.waiting(), one.names()]).toEqual([0, []]);
    one.up();
    expect([one.now().structure.view, one.now().at, one.waiting()]).toEqual(["page", undefined, 0]);
    expect(one.save()).toBe("unchanged");
  });

  /** Another version of the page, everybody's or a role's own, has the box too: what is inside is the same for both. */
  const inTwoVersions = (own = false): EditableTrees => {
    const { viewModels, userViewModels } = nested();
    const short = { short: list(placed("outer", "box")) };
    const boss = { pages: { demo: { view: "short", ...(own ? { templates: short } : {}) } } };
    const pages = { demo: { ...viewModels.pages["demo"], ...(own ? {} : short) } };
    return { viewModels: { ...viewModels, pages, roles: { boss } }, userViewModels };
  };
  const inOuter = (one: Page) => {
    const held = getPath(one.now().stored.viewModels, "widgets.team.outer.default.content.cells");
    return (held as { id: string }[]).map(({ id }) => id);
  };

  /** The two widgets in the box change places in the text of the whole page, and are put back in the box itself. */
  const thereAndBack = async (own = false) => {
    const one = await page({ trees: inTwoVersions(own) });
    act(() => one.now().structure.showView("page"));
    const said = JSON.parse(one.now().structure.text) as object;
    (getPath(said, "templates.default.cells.1.templates.default.content.cells") as unknown[]).reverse();
    act(() => one.now().structure.change(JSON.stringify(said)));
    act(() => one.now().structure.goBack());
    expect(one.waiting()).toBe(1);
    one.into("outer");
    one.change(list(placed("middle"), placed("deep", "box")));
    expect(one.waiting()).toBe(0);
    one.up();
    return one;
  };

  it.each([
    ["everybody's", false],
    ["a role's own", true],
  ])(
    "regression: what was put back after it is as it was in another version, %s, when the widget it is in is taken off this one",
    async (_, own) => {
      const one = await thereAndBack(own);
      const before = inOuter(one);
      one.change(list(placed("top"), placed("shelf", "shelf")));
      expect(one.save()).toBe("committed");
      expect(inOuter(one)).toEqual(before);
    },
  );

  it("regression: … nor is it a change again when somebody else takes that widget off this version", async () => {
    const one = await thereAndBack();
    const before = inOuter(one);
    const theirs = inTwoVersions();
    const { short = list() } = theirs.viewModels.pages["demo"] ?? {};
    theirs.viewModels.pages["demo"] = { default: list(placed("top"), placed("shelf", "shelf")), short };
    one.given({ target: "base", wholePage: true, rewires: true, trees: theirs });
    expect([one.waiting(), one.now().structure.place.lost]).toEqual([0, 0]);
    one.save();
    expect(inOuter(one)).toEqual(before);
  });

  /** Somebody else takes the box "Outer" off the page. */
  const withoutOuter = (one: Page) => {
    const theirs = nested();
    theirs.viewModels.pages["demo"] = { default: list(placed("top"), placed("shelf", "shelf")) };
    one.given({ target: "base", wholePage: true, rewires: true, trees: theirs });
  };

  it("with a mistake it is of the page too, and stays there when somebody else takes away the widget one is in", async () => {
    const one = await page();
    one.into("outer");
    act(() => one.now().structure.showView("page"));
    act(() => one.now().structure.change("{"));
    expect([one.waiting(), one.names()]).toEqual([1, ["the page"]]);
    withoutOuter(one);
    expect([one.now().at, one.now().structure.text, one.now().structure.place.lost]).toEqual([undefined, "{", 0]);
    expect(one.now().structure.problem).toEqual({ kind: "page-changed" });
  });

  it("is not lost with the widget it was typed in: somebody else took that off the page", async () => {
    const one = await page();
    one.into("outer");
    type(one, '"label": "Top"', '"label": "Typed"');
    act(() => one.now().structure.goBack());
    withoutOuter(one);
    expect([one.now().at, one.now().structure.place.lost, one.waiting()]).toEqual([undefined, 0, 1]);
    expect(one.save()).toBe("committed");
    expect(getPath(one.now().stored.viewModels, "widgets.team.top.default.label")).toBe("Typed");
  });
});

describe("what every version of the shared page has, and no new one can have alone", () => {
  type Page = ReturnType<typeof host>;
  const why = ({ now }: Page) => now().structure.place.everyVersion;
  const begun = (target: HostProps["target"] = "base") => {
    const page = host({ target, roles: rolesOf(target) });
    page.begin();
    return page;
  };
  const wrap = ({ now }: Page, cellId: string) => act(() => now().editing.wrapCell(cellId, "box"));
  const tabs = ({ now }: Page, change: (tabs: unknown[]) => unknown[], typed = false) => {
    act(() => now().editing.selectCell("shelf"));
    const open = now().editing.editingCell;
    const settings = { tabs: change(getPath(open?.viewModel, "tabs") as unknown[]) };
    const bindings = { inputs: {}, on: {} };
    act(() => {
      if (typed) open?.typed?.({ bindings, settings, rewired: false });
      else if (open !== undefined) now().editing.saveWidget(open, bindings, settings);
    });
  };

  it("is what is inside a widget: there, and on the page once it was changed — until that is taken back", () => {
    const page = begun();
    expect(why(page)).toBeUndefined();
    page.change(list(placed("outer", "box"), placed("shelf", "shelf")));
    expect(why(page)).toBeUndefined();
    page.into("outer");
    expect(why(page)).toBe("here");
    page.up();
    expect(why(page)).toBeUndefined();
    page.into("outer");
    page.change(list(placed("middle")));
    page.up();
    expect(why(page)).toBe("inside");
    act(() => page.now().structure.undo());
    page.up();
    expect(why(page)).toBeUndefined();
    page.save();
    expect(why(page)).toBeUndefined();
  });

  it.each<[string, (tabs: unknown[]) => unknown[], "taken" | undefined]>([
    ["taken away", (all) => all.slice(1), "taken"],
    ["taken away, an empty one", (all) => all.slice(0, 1), "taken"],
    ["in another order", (all) => [...all].reverse(), "taken"],
    ["added", (all) => [...all, { label: "More" }], undefined],
    ["called something else", ([first, ...others]) => [{ ...(first as object), label: "Said" }, ...others], undefined],
  ])("regression: is what is in a tab, on the page itself: a tab %s", (_, change, said) => {
    const page = begun();
    tabs(page, change);
    expect(page.names()).toEqual(["the page"]);
    expect(why(page)).toBe(said);
    act(() => page.now().structure.undo());
    expect(why(page)).toBeUndefined();
    // … and while it is only typed in the form.
    tabs(page, change, true);
    expect(why(page)).toBe(said);
  });

  it("is not a widget that is taken off the page with all that is in it: another version keeps it", () => {
    const page = begun();
    act(() => page.now().editing.removeCellById("shelf"));
    expect(why(page)).toBeUndefined();
  });

  it("is not what is inside a card this edit made, for no other version has that", () => {
    const page = begun();
    wrap(page, "top");
    page.into("custom-1");
    expect(why(page)).toBeUndefined();
    page.change(list());
    expect(why(page)).toBeUndefined();
    page.up();
    expect(page.names()).toEqual(["the page", "custom-1"]);
    expect(why(page)).toBeUndefined();
  });

  it("… but it is what is inside a widget that was there before, wherever this edit put it, and a tab that is new in one", () => {
    const page = begun();
    wrap(page, "outer");
    page.into("custom-1");
    page.into("outer");
    expect(why(page)).toBe("here");
    page.change(list());
    page.up();
    expect(why(page)).toBe("inside");
    const added = begun();
    tabs(added, (all) => [...all, { label: "More" }]);
    added.into("shelf", "tabs.2.content");
    expect(why(added)).toBe("here");
    const within = begun();
    within.into("outer");
    wrap(within, "middle");
    within.into("custom-1");
    expect(why(within)).toBe("inside");
  });

  it.each(TARGETS.filter(([, target]) => target !== "base"))(
    "is nothing %s: each version keeps its own",
    (_, target) => {
      const page = begun(target);
      page.into("outer");
      page.change(list());
      expect(why(page)).toBeUndefined();
      page.up();
      expect(why(page)).toBeUndefined();
    },
  );
});

describe("the end of the edit shows the page", () => {
  const inside = (props: Partial<HostProps> = {}) => {
    const all = host(props);
    all.begin();
    all.into("outer");
    all.change(list(placed("middle")));
    return all;
  };

  it("however it ends: saved, let go, or with nothing changed", () => {
    const saved = inside();
    expect(saved.save()).toBe("committed");
    expect(saved.now().at).toBeUndefined();
    // Nothing leads there again: the edit is over.
    expect(saved.now().editing.arrived).toBeUndefined();
    expect(saved.now().structure.place.gone).toBeUndefined();

    const discarded = inside();
    act(() => discarded.now().editing.cancel());
    expect(discarded.now().at).toBeUndefined();

    const untouched = host();
    untouched.begin();
    untouched.into("outer");
    expect(untouched.save()).toBe("unchanged");
    expect(untouched.now().at).toBeUndefined();
  });

  it("a Save that is refused, or waits for a form, stays where the changes are", () => {
    const refused = inside();
    refused.commit.mockReturnValue(false);
    expect(refused.save()).toBe("refused");
    expect(refused.now().at).toBe("outer");
    expect(refused.waiting()).toBe(1);

    const waits = inside();
    act(() => waits.now().editing.selectCell("middle"));
    act(() => waits.now().editing.editingCell?.typed?.("unfinished"));
    expect(waits.save()).toBe("invalid");
    expect(waits.now().at).toBe("outer");
  });

  it("where widgets are added inside with no edit open one stays inside — under the id the widget is saved with", () => {
    const { now, begin, into, change, given, save } = host({ target: "base", staysInside: true });
    begin();
    act(() => void now().editing.placeWidget("box", { inputs: {}, on: {} }, {}));
    into("custom-1");
    change({ engine: "list", cells: [placed("top")] });
    // Somebody else saves a widget under the same id meanwhile.
    const trees = nested();
    const page = trees.viewModels.pages["demo"];
    if (page !== undefined) page["default"] = list(cell({ id: "custom-1" }), placed("outer", "box"));
    trees.viewModels.widgets["custom"] = { "custom-1": count("Theirs") };
    given({ target: "base", staysInside: true, trees });
    expect(save()).toBe("committed");
    expect(now().at).toBe("custom-2");
    begin();
    act(() => now().editing.cancel());
    expect(now().at).toBe("custom-2");
  });
});

describe("the names on the way", () => {
  const titles = (levels: readonly { cell?: { viewModel?: unknown }; part?: unknown }[]) =>
    levels.map(({ cell: container, part }) => ({ says: getPath(container?.viewModel, "title"), part }));

  it("are the widgets' as the page shows them, a tab with its label or its number", () => {
    const { now, begin, into, up } = host();
    begin();
    into("outer");
    into("deep");
    expect(titles(now().editing.place.levels)).toEqual([
      { says: undefined, part: undefined },
      { says: "Outer", part: undefined },
      { says: "Deep", part: undefined },
    ]);
    act(() => void now().layout.goTo(undefined));
    into("shelf", "tabs.0.content");
    expect(now().editing.place.levels.at(-1)?.part).toEqual({ number: 1, label: "Runs" });
    up();
    into("shelf", "tabs.1.content");
    expect(now().editing.place.levels.at(-1)?.part).toEqual({ number: 2 });
  });

  it("follow a widget that is renamed in the same edit", () => {
    const { now, begin, into } = host();
    begin();
    act(() => now().editing.selectCell("outer"));
    const open = now().editing.editingCell;
    if (open === undefined) throw new Error("no form is open");
    act(() => now().editing.saveWidget(open, { inputs: {}, on: {} }, { title: "Renamed" }));
    into("outer");
    expect(titles(now().editing.place.levels).at(-1)?.says).toBe("Renamed");
  });

  it("say when the page is seen with another form of the widget than the one whose inside is shown", () => {
    const trees = nested();
    Object.assign((trees.viewModels.widgets["team"] as Record<string, object>)["outer"] ?? {}, {
      wide: { title: "Wide", content: list() },
    });
    trees.viewModels.roles = { qa: { pages: { demo: { cells: { outer: { view: "wide" } } } } } };
    const forRole = host({ trees, target: { role: "qa" }, roles: ["qa"] });
    forRole.begin();
    forRole.into("outer");
    expect(forRole.now().editing.place.levels.at(-1)?.otherTemplate).toBe(true);
    const forEveryone = host({ trees, target: "base" });
    forEveryone.begin();
    forEveryone.into("outer");
    expect(forEveryone.now().editing.place.levels.at(-1)?.otherTemplate).toBeUndefined();
  });
});

describe("nobody may do more on two levels than on one (doc/ADR/0019-security.md)", () => {
  it("a person's edit over two levels writes their own document and nothing else", () => {
    const { begin, into, up, change, save, commit } = host();
    begin();
    into("outer");
    change(list(placed("middle")));
    into("deep");
    up();
    up();
    change(list(placed("outer", "box")));
    save();
    const written = commit.mock.calls[0]?.[0];
    expect(Object.keys(written ?? {})).toEqual(["userViewModels"]);
    expect(getPath(written, "userViewModels.pages.demo")).toEqual({
      view: "my-own",
      templates: { "my-own": list(placed("outer", "box")) },
      viewCells: { "my-own": { outer: { settings: { default: { content: list(placed("middle")) } } } } },
    });
  });

  it("a role's edit over two levels writes the role's entry, and leaves everyone's page and widgets", () => {
    const { begin, into, up, change, save, commit } = host({ target: { role: "qa" }, roles: ["qa"] });
    begin();
    into("outer");
    into("deep");
    change(list());
    up();
    up();
    change(list(placed("outer", "box")));
    save();
    const written = commit.mock.calls[0]?.[0];
    expect(Object.keys(written ?? {})).toEqual(["viewModels"]);
    expect(getPath(written, "viewModels.pages")).toEqual(nested().viewModels.pages);
    expect(getPath(written, "viewModels.widgets")).toEqual(nested().viewModels.widgets);
    expect(getPath(written, "viewModels.roles.qa.pages.demo.templates.qa")).toEqual(list(placed("outer", "box")));
  });

  it("a person adds no widget inside, and rewires none there, having come from the page", () => {
    const { now, begin, into } = host();
    begin();
    into("outer");
    act(() => expect(now().editing.placeWidget("counter", { inputs: {}, on: {} }, {})).toBeUndefined());
    act(() => now().editing.selectCell("middle"));
    expect(now().editing.editingCell?.wiring).toBe("locked");
    expect(now().layout.adding).toBe(false);
  });

  it("a person's text inside takes no widget the page does not have there, though the page above has it", () => {
    const { now, begin, into } = host();
    begin();
    into("outer");
    act(() => now().structure.show());
    act(() => now().structure.change(JSON.stringify(list(placed("middle"), placed("top")))));
    expect(now().structure.problem).toEqual({ kind: "foreign-cell", cell: "top" });
  });

  it.each([
    ["in", "outer"],
    ["back up", undefined],
  ])("whom the edit is for stays fixed on the way %s, whatever is asked for meanwhile", (_, at) => {
    const { now, begin, into, up, change, given, save, commit } = host({ target: "user", roles: ["qa"] });
    begin();
    if (at === undefined) into("outer");
    given({ target: "base", roles: [] });
    if (at === undefined) up();
    else into(at);
    expect(now().at).toBe(at);
    expect(now().editing.context).toMatchObject({ target: "user", roles: ["qa"] });
    change(list());
    save();
    expect(Object.keys(commit.mock.calls[0]?.[0] ?? {})).toEqual(["userViewModels"]);
  });

  it("the permission that goes while one is inside keeps Save from writing anything of any level", () => {
    const { begin, into, change, given, save, waiting, commit } = host({ target: "base" });
    begin();
    change(list(placed("outer", "box")));
    into("outer");
    change(list());
    given({ target: "base", canEdit: false });
    expect(waiting()).toBe(2);
    expect(save()).toBe("refused");
    expect(commit).not.toHaveBeenCalled();
  });
});
