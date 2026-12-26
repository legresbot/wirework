/**
 * Customizing a page from the first change to what is stored: the edit session, its text and the page's views as a
 * host puts them together, over trees that change when something is committed (doc/ADR/0026-customization-ux.md).
 */
import { act, renderHook } from "@testing-library/react";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import type { UserViewModels, WidgetBindings } from "@wirework/schema";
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
function customizing(given: EditableTrees, props: Props) {
  const committed = vi.fn<Commit>();
  const hook = renderHook(
    ({ target, roles, canEdit = true, at }: Props) => {
      const [trees, setTrees] = useState(given);
      const commit: Commit = (change) => {
        committed(change);
        setTrees((current) => ({ ...current, ...change }));
      };
      const page = { registry, layoutEngines, page: "demo", target, roles, trees, commit };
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
    expect(result.current.editing.wiringIsEveryones).toBe(true);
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
    expect(result.current.editing.wiringIsEveryones).toBe(false);
    saveWidget(result, "custom-1", wired("demo.newest"), {});
    expect(result.current.editing.reachesEveryone).toBe(false);
  });
});
