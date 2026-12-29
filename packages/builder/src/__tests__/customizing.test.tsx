/**
 * Customizing a page from the first change to what is stored: the edit session, its text and the page's views as a
 * host puts them together, over trees that change when something is committed (doc/ADR/0026-customization-ux.md).
 */
import { act, renderHook } from "@testing-library/react";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import {
  getPath,
  type AnyLayoutEngine,
  type CellBase,
  type NewCellPlace,
  type PageViewModel,
  type UserViewModels,
  type WidgetBindings,
} from "@wirework/schema";
import { DEFAULT_BUILDER_NAMING } from "../use-builder";
import type { Commit, EditableTrees } from "../use-commit";
import type { EditTarget } from "../page-edits";
import { usePageEditing } from "../use-page-editing";
import { usePageStructure } from "../use-page-structure";
import { usePageViews } from "../use-page-views";
import { actions, box, cell, counter, enginesWith, gridEngine, listEngine, registryWith } from "./fixtures";

const wired = (path: string): WidgetBindings => ({ inputs: { value: path }, on: { changed: [{ set: path }] } });
const list = (...cells: unknown[]) => ({ engine: "list", cells });
const placed = (id: string, widget = "counter") => cell({ id, widget, model: `widgets.app.${id}` });

/** The page "demo" as a developer wrote it: two counters, and a card with a third. */
const treesOf = (own: UserViewModels = {}): EditableTrees => ({
  viewModels: {
    pages: { demo: { default: list(placed("a"), placed("b"), placed("card", "box")) } },
    widgets: {
      app: {
        a: { default: { label: "A", ...wired("demo.a") } },
        b: { default: { label: "B", ...wired("demo.b") } },
        card: { default: { title: "Card", content: list(placed("inside")) } },
        inside: { default: { label: "Inside", ...wired("demo.inside") } },
      },
    },
  },
  userViewModels: own,
});

const registry = registryWith(counter, box);
const layoutEngines = enginesWith(listEngine, gridEngine);
const registered = actions();

interface Props {
  target: EditTarget;
  roles?: readonly string[] | undefined;
  canEdit?: boolean;
  at?: string | undefined;
}

/** The hooks as a host composes them; its administrators may rewire a widget. */
function customizing(given: EditableTrees, props: Props, engines = layoutEngines) {
  const committed = vi.fn<Commit>();
  const hook = renderHook(
    ({ target, roles, canEdit = true, at }: Props) => {
      const [trees, setTrees] = useState(given);
      const commit: Commit = (change) => {
        committed(change);
        setTrees((current) => ({ ...current, ...change }));
      };
      const page = { registry, layoutEngines: engines, page: "demo", target, roles, trees, commit };
      const editing = usePageEditing({
        ...page,
        at,
        canEdit,
        actions: registered,
        naming: DEFAULT_BUILDER_NAMING,
        rewires: true,
      });
      const structure = usePageStructure(editing);
      const views = usePageViews({
        ...page,
        editLock: canEdit ? undefined : "permission",
        shownTrees: structure.shownTrees,
        shown: editing.pageView,
        beganWith: editing.beganWith,
        chooseForRole: editing.chooseView,
        cancelEditing: editing.cancel,
      });
      return { trees, setTrees, editing, structure, views };
    },
    { initialProps: props },
  );
  return { committed, ...hook };
}
type Customizing = ReturnType<typeof customizing>["result"];

/** What the widget editor saves for a widget: what it reads and does, and what is set in it. */
const saveWidget = (result: Customizing, id: string, bindings: WidgetBindings, settings: Record<string, unknown>) => {
  act(() => result.current.editing.selectCell(id));
  const { editingCell } = result.current.editing;
  if (editingCell === undefined) throw new Error(`the editor did not open on "${id}"`);
  act(() => result.current.editing.saveWidget(editingCell, bindings, settings));
};

const admin = { role: "admin" } as const;

describe("an edit for oneself never changes what everybody's widgets are made from", () => {
  it.each<[string, string | undefined, string]>([
    ["a widget of the page", undefined, "a"],
    ["a widget inside a card", "card", "inside"],
  ])("regression: %s keeps what it reads and does for everyone, also when an administrator edits", (_what, at, id) => {
    const { result, committed } = customizing(treesOf(), { target: "user", roles: ["admin"], at });
    const { viewModels } = result.current.trees;
    act(() => result.current.editing.startEditing());
    saveWidget(result, id, wired("demo.elsewhere"), { label: "Mine" });
    expect(result.current.editing.cells.find((shown) => shown.key === id)?.viewModel).toMatchObject({
      label: "Mine",
      inputs: { value: id === "a" ? "demo.a" : "demo.inside" },
    });
    act(() => void result.current.structure.save());
    expect(result.current.trees.viewModels).toBe(viewModels);
    expect(committed.mock.calls.map(([change]) => Object.keys(change))).toEqual([["userViewModels"]]);
  });

  it("regression: the widget opened in the editor says itself that its wiring is locked — no host has to", () => {
    const { result, rerender } = customizing(treesOf(), { target: "user", roles: ["admin"] });
    const opened = () => {
      act(() => result.current.editing.startEditing());
      act(() => result.current.editing.selectCell("a"));
      const { editingCell } = result.current.editing;
      act(() => result.current.editing.cancel());
      return editingCell;
    };
    expect(opened()?.wiring).toBe("locked");
    // On the shared page it is changed with the rest.
    rerender({ target: "base" });
    expect(opened()?.key).toBe("a");
    expect(opened()?.wiring).toBeUndefined();
  });
});

/** What a widget of the shown page says, by its cell; undefined where the page does not show it, or shows a problem. */
const says = (result: Customizing, id: string) =>
  getPath(result.current.editing.cells.find((shown) => shown.key === id)?.viewModel, "label");

const saveAs = (result: Customizing, name: string) => {
  act(() => result.current.views.openSaveAs());
  act(() => result.current.views.setName(name));
  act(() => result.current.views.submit());
  expect(result.current.views.done).toMatchObject({ kind: "save-as", name });
  expect(result.current.editing.editing).toBe(false);
};

describe("“Save as a new version” from an open edit keeps everything the edit holds, and leaves the view it was of", () => {
  const stored = {
    view: "mine",
    templates: { mine: list(placed("a"), placed("b"), placed("card", "box")) },
    cells: { b: { settings: { default: { label: "Kept" } } } },
  };
  const own = { pages: { demo: stored } };
  const admins = { ...treesOf().viewModels, roles: { admin: own } };

  it.each<[string, EditableTrees, Props, (trees: EditableTrees) => UserViewModels | undefined]>([
    ["oneself", treesOf(own), { target: "user" }, (trees) => trees.userViewModels],
    [
      "a role",
      { viewModels: admins, userViewModels: {} },
      { target: admin, roles: ["admin"] },
      (trees) => trees.viewModels.roles?.["admin"],
    ],
  ])("regression: for %s the words set in a widget go along", (_whose, given, props, entryOf) => {
    const { result, rerender } = customizing(given, props);
    act(() => result.current.editing.startEditing());
    saveWidget(result, "a", wired("demo.a"), { label: "My words" });
    act(() => result.current.editing.removeCellById("b"));
    act(() => result.current.editing.cancel());
    expect(says(result, "b")).toBe("Kept");

    act(() => result.current.editing.startEditing());
    rerender({ ...props, at: "card" });
    saveWidget(result, "inside", wired("demo.inside"), { label: "In the card" });
    rerender(props);
    saveWidget(result, "a", wired("demo.a"), { label: "My words" });
    act(() => result.current.editing.removeCellById("b"));
    saveAs(result, "other");
    expect(says(result, "a")).toBe("My words");
    rerender({ ...props, at: "card" });
    expect(says(result, "inside")).toBe("In the card");
    rerender(props);
    expect(result.current.editing.cells.map((shown) => shown.key)).toEqual(["a", "card"]);
    // The version the edit was of stays as it was, with what was set in the widget that the copy leaves out.
    const page = entryOf(result.current.trees)?.pages?.["demo"];
    expect(page?.templates?.["mine"]).toEqual(stored.templates.mine);
    expect(page?.cells).toMatchObject(stored.cells);
  });

  it.each<[string, Props]>([
    ["a role", { target: admin, roles: ["admin"] }],
    ["everyone", { target: "base" }],
  ])(
    "regression: for %s an added widget is in the copy with its template — no “Dangling model path”",
    (_whose, props) => {
      const { result } = customizing(treesOf(), props);
      const { pages } = result.current.trees.viewModels;
      act(() => result.current.editing.startEditing());
      act(() => void result.current.editing.placeWidget("counter", wired("demo.new"), { label: "New" }));
      saveAs(result, "other");
      expect(result.current.trees.viewModels.widgets["custom"]).toMatchObject({
        "custom-1": { default: { label: "New", inputs: { value: "demo.new" } } },
      });
      expect(result.current.trees.viewModels.pages["demo"]?.["default"]).toBe(pages["demo"]?.["default"]);
      if (props.target !== "base") expect(says(result, "custom-1")).toBe("New");
    },
  );

  it("regression: for everyone a widget the edit removed stays in the views that still show it, with its template", () => {
    const { result } = customizing(treesOf(), { target: "base" });
    act(() => result.current.editing.startEditing());
    act(() => void result.current.editing.placeWidget("counter", wired("demo.new"), { label: "New" }));
    act(() => void result.current.structure.save());
    act(() => result.current.editing.startEditing());
    act(() => result.current.editing.removeCellById("custom-1"));
    saveAs(result, "without");
    expect(says(result, "custom-1")).toBe("New");
    expect(result.current.trees.viewModels.pages["demo"]?.["without"]).toEqual(
      list(placed("a"), placed("b"), placed("card", "box")),
    );
  });

  it.each<[string, Props, (result: Customizing) => void, boolean]>([
    [
      "words set in one of its widgets",
      { target: "base" },
      (result) => saveWidget(result, "a", wired("demo.a"), { label: "New words" }),
      true,
    ],
    [
      "a widget taken off, and one added",
      { target: "base" },
      (result) => {
        act(() => result.current.editing.removeCellById("b"));
        act(() => void result.current.editing.placeWidget("counter", wired("demo.new"), { label: "New" }));
      },
      false,
    ],
    [
      "words set for a role",
      { target: admin, roles: ["admin"] },
      (result) => saveWidget(result, "a", wired("demo.a"), { label: "New words" }),
      false,
    ],
  ])("regression: knows whether it changes the page everybody has, too: %s", (_what, props, change, reaches) => {
    const { result } = customizing(treesOf(), props);
    const label = () => getPath(result.current.trees.viewModels, "widgets.app.a.default.label");
    act(() => result.current.editing.startEditing());
    act(() => result.current.views.openSaveAs());
    expect(result.current.views.copyReachesPage).toBe(false);
    change(result);
    expect(result.current.views.copyReachesPage).toBe(reaches);
    act(() => result.current.views.submit());
    expect(result.current.views.done?.kind).toBe("save-as");
    expect(label()).toBe(reaches ? "New words" : "A");
  });
});

describe("an added widget keeps its own place when somebody else's is saved under its id meanwhile", () => {
  /** What another administrator saved on the shared page while the edit was open: a widget of theirs, under the first free id — and one more. */
  const saveTheirs = (result: Customizing, oneMore = false) =>
    act(() =>
      result.current.setTrees((now) => {
        const { pages, widgets } = now.viewModels;
        const second = cell({ id: "custom-2", widget: "counter", model: "widgets.custom.custom-2" });
        const cells = [placed("a"), placed("b"), placed("card", "box"), theirCell, ...(oneMore ? [second] : [])];
        const custom = {
          "custom-1": { default: { label: "Theirs", ...wired("demo.custom-1.value") } },
          ...(oneMore ? { "custom-2": { default: { label: "Second", ...wired("demo.second") } } } : {}),
        };
        return {
          ...now,
          viewModels: {
            ...now.viewModels,
            pages: { ...pages, demo: { default: list(...cells) } },
            widgets: { ...widgets, custom },
          },
        };
      }),
    );
  const theirCell = cell({ id: "custom-1", widget: "counter", model: "widgets.custom.custom-1" });

  it.each<[string, Props]>([
    ["a role", { target: admin, roles: ["admin"] }],
    ["everyone, inside a card", { target: "base", at: "card" }],
  ])(
    "regression: for %s both widgets are there, each with what it says — before Save and after it",
    (_whose, props) => {
      const { result, rerender } = customizing(treesOf(), props);
      act(() => result.current.editing.startEditing());
      act(() => void result.current.editing.placeWidget("counter", wired("demo.custom-1.value"), { label: "Mine" }));
      saveWidget(result, "custom-1", wired("demo.custom-1.value"), { label: "Mine, changed" });
      saveTheirs(result);
      // The edit goes on: the widget is called by the id it was added under, whatever else has it by now.
      expect(says(result, "custom-1")).toBe("Mine, changed");
      saveWidget(result, "custom-1", wired("demo.custom-1.value"), { label: "Mine, changed again" });
      act(() => void result.current.editing.placeWidget("counter", wired("demo.more"), { label: "One more" }));
      act(() => void result.current.structure.save());

      const { viewModels } = result.current.trees;
      expect(viewModels.pages["demo"]?.["default"]).toEqual(
        list(placed("a"), placed("b"), placed("card", "box"), theirCell),
      );
      expect(viewModels.widgets["custom"]).toMatchObject({
        "custom-1": { default: { label: "Theirs", ...wired("demo.custom-1.value") } },
      });
      const labels = () => result.current.editing.cells.map((shown) => says(result, shown.key));
      const mine = ["Mine, changed again", "One more"];
      expect(labels().slice(-2)).toEqual(mine);
      // Whose data it reads is its own, too: the place made of its id goes with the id.
      const added = result.current.editing.cells.find((shown) => says(result, shown.key) === mine[0]);
      expect(getPath(added?.viewModel, "inputs.value")).toBe(`demo.${added?.key}.value`);
      expect(added?.key).not.toBe("custom-1");
      rerender({ target: "base" });
      expect(labels()).toEqual(["A", "B", undefined, "Theirs"]);
    },
  );

  it("regression: a card put around a widget is the one that is changed next, not theirs", () => {
    const { result } = customizing(treesOf(), { target: "base" });
    act(() => result.current.editing.startEditing());
    act(() => result.current.editing.wrapCell("a", "box"));
    saveWidget(result, "custom-1", { inputs: {}, on: {} }, { title: "Mine" });
    saveTheirs(result);
    // "Edit content" saves on its way, and must lead into the card it was pressed on.
    const saved = result.current.editing.savedId("custom-1");
    expect(saved).not.toBe("custom-1");
    act(() => void result.current.structure.save());
    expect(result.current.trees.viewModels.widgets["custom"]).toMatchObject({
      "custom-1": { default: { label: "Theirs" } },
      [saved]: { default: { title: "Mine", content: list(placed("a")) } },
    });
  });

  it("regression: what was done to theirs stays done to that one, also when they save one more", () => {
    const { result } = customizing(treesOf(), { target: "base" });
    act(() => result.current.editing.startEditing());
    act(() => void result.current.editing.placeWidget("counter", wired("demo.new"), { label: "Mine" }));
    saveTheirs(result);
    const labels = () => result.current.editing.cells.map((shown) => says(result, shown.key));
    const [first] = result.current.editing.cells.filter((shown) => says(result, shown.key) === "Theirs");
    act(() => result.current.editing.removeCellById(first?.key ?? ""));
    expect(labels()).toEqual(["A", "B", undefined, "Mine"]);

    saveTheirs(result, true);
    expect(labels()).toEqual(["A", "B", undefined, "Second", "Mine"]);
    act(() => void result.current.structure.save());
    expect(labels()).toEqual(["A", "B", undefined, "Second", "Mine"]);
    expect(Object.keys(result.current.trees.viewModels.widgets["custom"] ?? {})).toEqual(["custom-2", "custom-3"]);
  });

  it("copies the page under a new name with both", () => {
    const { result } = customizing(treesOf(), { target: admin, roles: ["admin"] });
    act(() => result.current.editing.startEditing());
    act(() => void result.current.editing.placeWidget("counter", wired("demo.new"), { label: "Mine" }));
    saveTheirs(result);
    saveAs(result, "other");
    expect(result.current.editing.cells.map((shown) => says(result, shown.key))).toEqual([
      "A",
      "B",
      undefined,
      "Theirs",
      "Mine",
    ]);
    expect(says(result, "custom-1")).toBe("Theirs");
  });
});

describe("an edit stays for whom it was begun", () => {
  it.each<[string, Props, Props, string]>([
    ["a role's", { target: admin, roles: ["admin"] }, { target: "user", roles: ["qa"] }, "viewModels"],
    ["one's own", { target: "user", roles: ["admin"] }, { target: "base", roles: [] }, "userViewModels"],
  ])(
    "regression: %s is saved there, though the host says another audience meanwhile — the next edit is for that one",
    (_whose, begun, later, writes) => {
      const { result, committed, rerender } = customizing(treesOf(), begun);
      act(() => result.current.editing.startEditing());
      act(() => result.current.editing.removeCellById("b"));
      rerender(later);
      expect(result.current.editing).toMatchObject({ context: begun, editing: true, pendingChanges: 1 });
      act(() => result.current.editing.removeCellById("a"));
      let outcome;
      act(() => {
        outcome = result.current.structure.save();
      });
      expect(outcome).toBe("committed");
      expect(committed.mock.calls.map(([change]) => Object.keys(change))).toEqual([[writes]]);
      const page =
        begun.target === "user"
          ? result.current.trees.userViewModels.pages?.["demo"]
          : result.current.trees.viewModels.roles?.["admin"]?.pages?.["demo"];
      expect(Object.values(page?.templates ?? {})).toEqual([list(placed("card", "box"))]);
      expect(result.current.editing).toMatchObject({ context: later, editing: false });
      act(() => result.current.editing.startEditing());
      expect(result.current.editing).toMatchObject({ context: later, editing: true });
    },
  );

  it("is for the audience picked in the same press that begins it", () => {
    const { result, rerender } = customizing(treesOf(), { target: "user" });
    act(() => {
      result.current.editing.startEditing();
      rerender({ target: admin, roles: ["admin"] });
    });
    expect(result.current.editing).toMatchObject({ context: { target: admin }, editing: true });
  });
});

describe("the view a role sees is chosen in an edit for the role", () => {
  const layouts = { full: list(placed("a"), placed("b")), short: list(placed("a")) };
  const given: EditableTrees = {
    viewModels: {
      ...treesOf().viewModels,
      roles: { admin: { pages: { demo: { view: "full", templates: layouts } } } },
    },
    userViewModels: {},
  };
  const forAdmin: Props = { target: admin, roles: ["admin"] };
  const keys = (result: Customizing) => result.current.editing.cells.map((shown) => shown.key);
  const kept = (result: Customizing) => result.current.trees.viewModels.roles?.["admin"]?.pages?.["demo"];

  it("regression: choosing begins the edit and waits for Save, as one change that Undo takes back and Discard drops", () => {
    const { result, committed } = customizing(given, forAdmin);
    act(() => result.current.views.select("short"));
    expect(result.current.editing).toMatchObject({ editing: true, pendingChanges: 1 });
    expect(keys(result)).toEqual(["a"]);
    expect(result.current.views.shown).toMatchObject({ name: "short" });
    act(() => result.current.editing.undo());
    expect(keys(result)).toEqual(["a", "b"]);
    act(() => result.current.editing.redo());
    act(() => result.current.editing.cancel());
    expect(keys(result)).toEqual(["a", "b"]);
    expect(committed).not.toHaveBeenCalled();

    act(() => result.current.views.select("short"));
    let outcome;
    act(() => {
      outcome = result.current.structure.save();
    });
    expect(outcome).toBe("committed");
    expect(committed.mock.calls.map(([change]) => Object.keys(change))).toEqual([["viewModels"]]);
    expect(kept(result)).toEqual({ view: "short", templates: layouts });
  });

  it("goes on in the edit that is open, and what is changed next is changed in the view that was chosen", () => {
    const { result } = customizing(given, forAdmin);
    act(() => result.current.editing.startEditing());
    act(() => result.current.editing.removeCellById("b"));
    act(() => result.current.views.select("short"));
    act(() => result.current.editing.removeCellById("a"));
    expect(result.current.editing.pendingChanges).toBe(3);
    act(() => void result.current.structure.save());
    expect(kept(result)).toEqual({ view: "short", templates: { full: list(placed("a")), short: list() } });
  });

  it("regression: a version that is not kept yet starts from the view that was chosen in the edit", () => {
    const { result } = customizing(given, forAdmin);
    act(() => result.current.views.select("default"));
    expect(result.current.views.shown).toEqual({ name: "default", kind: "base" });
    act(() => result.current.editing.removeCellById("b"));
    expect(result.current.editing.pageView).not.toBe("default");
    expect(result.current.views.shown).toEqual({ name: "default", kind: "base" });
  });

  it("is only looked at by who may not edit", () => {
    const { result, committed } = customizing(given, { ...forAdmin, canEdit: false });
    expect(result.current.views.viewsLock).toBe("look-only");
    act(() => result.current.views.select("short"));
    act(() => result.current.editing.chooseView("short"));
    expect(result.current.editing.editing).toBe(false);
    expect(keys(result)).toEqual(["a", "b"]);
    expect(committed).not.toHaveBeenCalled();
  });
});

describe("the view that is being changed keeps its name until Save", () => {
  const mine = { pages: { demo: { view: "mine", templates: { mine: list(placed("a"), placed("b")) } } } };
  const admins = { ...treesOf().viewModels, roles: { admin: mine } };

  it.each<[string, EditableTrees, Props]>([
    ["one's own", treesOf(mine), { target: "user" }],
    ["a role's", { viewModels: admins, userViewModels: {} }, { target: admin, roles: ["admin"] }],
  ])(
    "regression: %s is not renamed while an edit of it holds changes — they would be dropped",
    (_whose, given, props) => {
      const { result, committed } = customizing(given, props);
      act(() => result.current.editing.startEditing());
      expect(result.current.views.canRename).toBe(true);
      act(() => result.current.views.openRename());
      act(() => result.current.views.setName("other"));
      act(() => result.current.editing.removeCellById("a"));
      expect(result.current.views).toMatchObject({ canRename: false, canRemove: true, unsaved: true });
      act(() => result.current.views.submit());
      expect(result.current.views.panel?.problem).toEqual({ kind: "unsaved-changes" });
      expect(committed).not.toHaveBeenCalled();
      act(() => void result.current.structure.save());
      expect(result.current.editing.cells.map((shown) => shown.key)).toEqual(["b"]);
      expect(result.current.views.canRename).toBe(true);
    },
  );
});

describe("an administrator's edit for a role: what a widget reads or does is everyone's, and the session knows it", () => {
  const forAdmin = { target: admin, roles: ["admin"] };

  it("reaches everyone once the wiring of a widget everybody has is changed — not by its settings, and no more once undone", () => {
    const { result } = customizing(treesOf(), forAdmin);
    act(() => result.current.editing.startEditing());
    act(() => result.current.editing.selectCell("a"));
    expect(result.current.editing.editingCell?.wiring).toBe("everyones");
    saveWidget(result, "a", wired("demo.a"), { label: "Admin's" });
    expect(result.current.editing.reachesEveryone).toBe(false);
    saveWidget(result, "b", wired("demo.elsewhere"), {});
    expect(result.current.editing.reachesEveryone).toBe(true);
    act(() => result.current.editing.undo());
    expect(result.current.editing.reachesEveryone).toBe(false);
    act(() => result.current.editing.redo());
    act(() => void result.current.structure.save());
    expect(result.current.trees.viewModels.widgets["app"]).toMatchObject({
      a: { default: { label: "A", inputs: { value: "demo.a" } } },
      b: { default: { label: "B", inputs: { value: "demo.elsewhere" } } },
    });
  });

  it("writes no wiring when told that it was left alone, though the form says it in other words", () => {
    const { result } = customizing(treesOf(), forAdmin);
    const { widgets } = result.current.trees.viewModels;
    act(() => result.current.editing.startEditing());
    act(() => result.current.editing.selectCell("a"));
    const { editingCell } = result.current.editing;
    if (editingCell === undefined) throw new Error("the editor did not open");
    act(() => result.current.editing.saveWidget(editingCell, { inputs: {}, on: {} }, { label: "Admin's" }, false));
    expect(result.current.editing.reachesEveryone).toBe(false);
    act(() => void result.current.structure.save());
    expect(result.current.trees.viewModels.widgets).toBe(widgets);
  });

  it("is the role's alone for a widget added for the role: nobody else has it", () => {
    const { result } = customizing(treesOf(), forAdmin);
    act(() => result.current.editing.startEditing());
    act(() => void result.current.editing.placeWidget("counter", wired("demo.new"), {}));
    saveWidget(result, "custom-1", wired("demo.newer"), {});
    expect(result.current.editing.reachesEveryone).toBe(false);
    act(() => void result.current.structure.save());
    // The same once it is kept: its template stands among everyone's, and only the role's page has it.
    act(() => result.current.editing.startEditing());
    act(() => result.current.editing.selectCell("custom-1"));
    expect(result.current.editing.editingCell).toBeDefined();
    expect(result.current.editing.editingCell?.wiring).toBeUndefined();
    saveWidget(result, "custom-1", wired("demo.newest"), {});
    expect(result.current.editing.reachesEveryone).toBe(false);
  });

  it("is everyone's for a widget made in the builder that somebody else's page has too", () => {
    const { result, rerender } = customizing(treesOf(), { target: "base" });
    act(() => result.current.editing.startEditing());
    act(() => void result.current.editing.placeWidget("counter", wired("demo.new"), {}));
    act(() => void result.current.structure.save());
    rerender(forAdmin);
    act(() => result.current.editing.startEditing());
    act(() => result.current.editing.selectCell("custom-1"));
    expect(result.current.editing.editingCell?.wiring).toBe("everyones");
    saveWidget(result, "custom-1", wired("demo.newer"), {});
    expect(result.current.editing.reachesEveryone).toBe(true);
  });
});

describe("a new widget at a place somebody pointed at", () => {
  /** An engine whose places are the numbers of its rows. */
  const inRows: AnyLayoutEngine = {
    ...listEngine,
    appendCell: (template: PageViewModel, cell: CellBase, _size?: unknown, place?: NewCellPlace) => {
      const row = place?.["row"];
      const cells = [...listEngine.cells(template)];
      cells.splice(typeof row === "number" ? row : cells.length, 0, cell);
      return { ...template, cells };
    },
    spotFor: (_template: PageViewModel, place?: NewCellPlace) =>
      place === undefined ? undefined : `row ${String(place["row"])}`,
  };
  const shown = (result: Customizing) => result.current.editing.cells.map(({ key }) => key);

  it("goes there, under the name the layout has for it, and is one change that Undo takes back", () => {
    const { result } = customizing(treesOf(), { target: "base" }, enginesWith(inRows));
    act(() => result.current.editing.startEditing());
    expect(result.current.editing.spotFor({ row: 1 })).toBe("row 1");
    act(() => void result.current.editing.placeWidget("counter", wired("demo.new"), { label: "New" }, { row: 1 }));
    expect(shown(result)).toEqual(["a", "custom-1", "b", "card"]);
    act(() => result.current.structure.undo());
    expect(shown(result)).toEqual(["a", "b", "card"]);
    expect(result.current.editing.pendingChanges).toBe(0);
  });

  it("goes to the end where nobody pointed anywhere, or the layout has no places", () => {
    const { result } = customizing(treesOf(), { target: "base" });
    act(() => result.current.editing.startEditing());
    expect(result.current.editing.spotFor()).toBeUndefined();
    act(() => void result.current.editing.placeWidget("counter", wired("demo.new"), {}, { row: 1 }));
    expect(shown(result)).toEqual(["a", "b", "card", "custom-1"]);
  });
});
