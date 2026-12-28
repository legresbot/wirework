/**
 * usePageEditing — one edit session per page: nothing changes outside a
 * session or without the permission; a session replays its ops on the
 * shown page and commits them on Save (`committed`), commits nothing when
 * untouched (`unchanged`), and is refused when the permission went away
 * (`refused`: it stays open); Cancel drops everything. Edits route to the shared page or
 * the user's own overlay by `target`.
 */
import { act, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { exportPageFile, importPageFile, pageFile, validateViewModels } from "@wirework/engine";
import { getPath, setPath, type PageUserViewModel } from "@wirework/schema";
import { DEFAULT_BUILDER_NAMING } from "../use-builder";
import type { Commit, EditableTrees } from "../use-commit";
import type { EditTarget } from "../page-edits";
import { usePageEditing } from "../use-page-editing";
import type { FinishedWidget } from "../use-widget-editor";
import {
  actions,
  box,
  cell,
  counter,
  enginesWith,
  gridEngine,
  listEngine,
  registryWith,
  treesWithBoxedCounter,
  treesWithCounter,
} from "./fixtures";

interface Props {
  canEdit: boolean;
  target: EditTarget;
  roles?: readonly string[] | undefined;
  trees: EditableTrees;
  at?: string | undefined;
  registry?: ReturnType<typeof registryWith>;
  layoutEngines?: ReturnType<typeof enginesWith>;
}

/**
 * An overlay's entry for the demo page after an edit INSIDE the box emptied
 * it: the page's layout copied as the overlay's own view, shown, and the
 * box's layout held FOR THAT VIEW (doc/ADR/0006-page-views.md) — plus what
 * the overlay holds for the cells in every view.
 */
const boxedOwn = (view: string, cells?: PageUserViewModel["cells"]): PageUserViewModel => ({
  view,
  templates: { [view]: treesWithBoxedCounter().viewModels.pages["demo"]?.["default"] ?? emptyList },
  viewCells: { [view]: { "custom-2": { settings: { default: { content: emptyList } } } } },
  ...(cells === undefined ? {} : { cells }),
});

function setup(overrides: Partial<Props> = {}) {
  const commit = vi.fn<Commit>();
  const initialProps: Props = {
    canEdit: true,
    target: "base",
    trees: treesWithCounter(),
    ...overrides,
  };
  const hook = renderHook(
    (props: Props) =>
      usePageEditing({
        commit,
        registry: registryWith(counter, box),
        layoutEngines: enginesWith(listEngine, gridEngine),
        actions: actions(),
        page: "demo",
        naming: DEFAULT_BUILDER_NAMING,
        ...props,
      }),
    { initialProps },
  );
  return { commit, initialProps, ...hook };
}

const emptyList = { engine: "list", cells: [] };

afterEach(() => vi.restoreAllMocks());

describe("usePageEditing — the session", () => {
  it("saves nothing without a session, and nothing from a session that changed nothing", () => {
    const { result, commit } = setup();
    expect(result.current.editing).toBe(false);
    expect(result.current.save()).toBe("unchanged");

    act(() => result.current.startEditing());
    expect(result.current.editing).toBe(true);
    expect(result.current.pendingChanges).toBe(0);
    let outcome;
    act(() => {
      outcome = result.current.save();
    });
    expect(outcome).toBe("unchanged");
    expect(result.current.editing).toBe(false);
    expect(commit).not.toHaveBeenCalled();
  });

  it("does not open without the permission", () => {
    const { result } = setup({ canEdit: false });
    act(() => result.current.startEditing());
    expect(result.current.editing).toBe(false);
  });

  it("replays a layout change on the shown page and commits it on Save", () => {
    const { result, commit, initialProps } = setup();
    act(() => result.current.startEditing());
    act(() => result.current.changeLayout(emptyList));
    expect(result.current.pendingChanges).toBe(1);
    expect(result.current.cells).toEqual([]);
    expect(result.current.shownViewModels.pages?.["demo"]?.["default"]).toEqual(emptyList);

    let outcome;
    act(() => {
      outcome = result.current.save();
    });
    expect(outcome).toBe("committed");
    expect(commit).toHaveBeenCalledTimes(1);
    // The tree it writes and no other: the person's own views are none of an edit for everyone.
    expect(commit.mock.calls[0]?.[0]).toEqual({
      viewModels: { ...initialProps.trees.viewModels, pages: { demo: { default: emptyList } } },
    });
    expect(result.current.editing).toBe(false);
  });

  it("regression: says “committed” only of what was written — not of a change that comes to nothing, nor when the write path refuses", () => {
    const saved = (commits: Commit, change: unknown) => {
      const { result, commit } = setup();
      commit.mockImplementation(commits);
      let outcome;
      act(() => result.current.startEditing());
      act(() => result.current.changeLayout(change));
      expect(result.current.pendingChanges).toBe(change === asItIs ? 0 : 1);
      act(() => {
        outcome = result.current.save();
      });
      return { outcome, commits: commit.mock.calls.length, left: result.current.pendingChanges };
    };
    const asItIs = { engine: "list", cells: [cell()] };
    expect(saved(() => true, asItIs)).toEqual({ outcome: "unchanged", commits: 0, left: 0 });
    // Refused, the change is nowhere but in the session: it stays open with it.
    expect(saved(() => false, emptyList)).toEqual({ outcome: "refused", commits: 1, left: 1 });
    // A write path of before says nothing, and is taken to have written.
    expect(saved(() => undefined, emptyList)).toEqual({ outcome: "committed", commits: 1, left: 0 });
  });

  it("a change the engine refuses throws at the moment it is made, and counts nothing", () => {
    const { result } = setup();
    act(() => result.current.startEditing());
    expect(() => act(() => result.current.changeLayout({ engine: "list", cells: "nope" }))).toThrow();
    expect(result.current.pendingChanges).toBe(0);
    expect(result.current.cells).toHaveLength(1);
  });

  it("refuses to commit a session whose permission went away", () => {
    const { result, commit, rerender, initialProps } = setup();
    act(() => result.current.startEditing());
    act(() => result.current.changeLayout(emptyList));
    rerender({ ...initialProps, canEdit: false });

    let outcome;
    act(() => {
      outcome = result.current.save();
    });
    expect(outcome).toBe("refused");
    expect(commit).not.toHaveBeenCalled();
    // The session keeps what it could not save: back with the permission, it is saved after all.
    expect(result.current.pendingChanges).toBe(1);
    rerender(initialProps);
    act(() => {
      outcome = result.current.save();
    });
    expect(outcome).toBe("committed");
    expect(result.current.editing).toBe(false);
  });

  it("saves nothing of a session that ended in the same press", () => {
    const { result, commit } = setup();
    act(() => result.current.startEditing());
    act(() => result.current.changeLayout(emptyList));
    let outcome;
    act(() => {
      result.current.cancel();
      outcome = result.current.save();
    });
    expect(outcome).toBe("unchanged");
    expect(commit).not.toHaveBeenCalled();
  });

  it("drops every op on Cancel", () => {
    const { result, commit } = setup();
    act(() => result.current.startEditing());
    act(() => result.current.changeLayout(emptyList));
    act(() => result.current.cancel());
    expect(result.current.editing).toBe(false);
    expect(result.current.pendingChanges).toBe(0);
    expect(result.current.cells).toHaveLength(1);
    expect(commit).not.toHaveBeenCalled();
  });

  it("changes nothing outside a session", () => {
    const { result } = setup();
    act(() => result.current.changeLayout(emptyList));
    act(() => result.current.removeCellById("custom-1"));
    act(() => result.current.selectCell("custom-1"));
    expect(result.current.cells).toHaveLength(1);
    expect(result.current.pendingChanges).toBe(0);
    expect(result.current.editingCell).toBeUndefined();
  });
});

describe("usePageEditing — the ops", () => {
  it("removes a cell, and with it the builder-owned template nobody references any more", () => {
    const { result } = setup();
    act(() => result.current.startEditing());
    act(() => result.current.removeCellById("custom-1"));
    expect(result.current.cells).toEqual([]);
    expect(result.current.shownViewModels.widgets["custom"]).toEqual({});
  });

  it("keeps a template the page author owns when its cell is removed", () => {
    const trees = treesWithCounter();
    trees.viewModels.pages = { demo: { default: { engine: "list", cells: [cell({ model: "widgets.theirs" })] } } };
    trees.viewModels.widgets = {
      theirs: { default: { inputs: { value: "demo.count" }, on: { changed: [{ set: "demo.count" }] } } },
    };
    const { result } = setup({ trees });
    act(() => result.current.startEditing());
    act(() => result.current.removeCellById("custom-1"));
    expect(result.current.cells).toEqual([]);
    expect(result.current.shownViewModels.widgets["theirs"]).toBe(trees.viewModels.widgets["theirs"]);
  });

  it("rewrites a widget's inputs, reactions and settings on the shared page", () => {
    const { result } = setup();
    act(() => result.current.startEditing());
    act(() => result.current.selectCell("custom-1"));
    const editing = result.current.editingCell;
    expect(editing?.key).toBe("custom-1");
    if (!editing) throw new Error("no cell selected");

    const rewired = { inputs: { value: "demo.other" }, on: { changed: [{ set: "demo.other" }] } };
    act(() => result.current.saveWidget(editing, rewired, { label: "Total" }));
    expect(result.current.editingCell).toBeUndefined();
    expect(result.current.plan.problem === undefined && result.current.plan.cells[0]?.viewModel).toEqual({
      ...rewired,
      label: "Total",
    });
    expect(result.current.shownViewModels.widgets["custom"]).toEqual({
      "custom-1": { default: { ...rewired, label: "Total" } },
    });
  });

  it("writes settings only into the user's overlay, and leaves the shared page alone", () => {
    const { result, initialProps } = setup({ target: "user" });
    act(() => result.current.startEditing());
    act(() => result.current.selectCell("custom-1"));
    const editing = result.current.editingCell;
    if (!editing) throw new Error("no cell selected");

    const rewired = { inputs: { value: "demo.other" }, on: { changed: [{ set: "demo.other" }] } };
    act(() => result.current.saveWidget(editing, rewired, { label: "Mine" }));
    expect(result.current.shownViewModels).toBe(initialProps.trees.viewModels);
    expect(result.current.shownUserViewModels).toEqual({
      pages: { demo: { cells: { "custom-1": { settings: { default: { label: "Mine" } } } } } },
    });
    const shown = result.current.plan.problem === undefined ? result.current.plan.cells[0]?.viewModel : undefined;
    expect(shown).toEqual({ inputs: { value: "demo.count" }, on: { changed: [{ set: "demo.count" }] }, label: "Mine" });
  });

  it("copies a shown PREBUILT view into the user's own 'my-own' — numbered when that name is taken", () => {
    const { result } = setup({ target: "user" });
    act(() => result.current.startEditing());
    act(() => result.current.changeLayout(emptyList));
    expect(result.current.shownUserViewModels?.pages?.["demo"]).toEqual({
      view: "my-own",
      templates: { "my-own": emptyList },
    });

    const trees = treesWithCounter();
    trees.userViewModels = { pages: { demo: { view: "default", templates: { "my-own": emptyList } } } };
    const taken = setup({ target: "user", trees });
    act(() => taken.result.current.startEditing());
    act(() => taken.result.current.changeLayout(emptyList));
    expect(taken.result.current.shownUserViewModels?.pages?.["demo"]).toMatchObject({
      view: "my-own-2",
      templates: { "my-own": emptyList, "my-own-2": emptyList },
    });
  });

  it("edits a shown USER view in place", () => {
    const trees = treesWithCounter();
    const mine = { engine: "list", cells: [cell()] };
    trees.userViewModels = { pages: { demo: { view: "mine", templates: { mine } } } };
    const { result } = setup({ target: "user", trees });
    act(() => result.current.startEditing());
    act(() => result.current.removeCellById("custom-1"));
    expect(result.current.shownUserViewModels?.pages?.["demo"]).toMatchObject({
      view: "mine",
      templates: { mine: emptyList },
    });
    expect(Object.keys(result.current.shownUserViewModels?.pages?.["demo"]?.templates ?? {})).toEqual(["mine"]);
  });

  describe("for a ROLE (doc/ADR/0012-roles.md): the same ops, written into the role's entry", () => {
    const admin = { role: "admin" } as const;
    const withRole = () => {
      const trees = treesWithCounter();
      trees.viewModels.widgets["custom"] = {
        "custom-1": {
          default: { inputs: { value: "demo.count" }, on: { changed: [{ set: "demo.count" }] } },
          loud: { inputs: { value: "demo.count" }, on: { changed: [{ set: "demo.count" }] }, label: "LOUD" },
        },
      };
      return trees;
    };

    it("copies a shown prebuilt view into the role's own, named after the role, and shows the page as the role sees it", () => {
      const { result, initialProps } = setup({ target: admin, roles: ["admin"], trees: withRole() });
      act(() => result.current.startEditing());
      act(() => result.current.changeLayout(emptyList));
      expect(result.current.shownViewModels.roles).toEqual({
        admin: { pages: { demo: { view: "admin", templates: { admin: emptyList } } } },
      });
      expect(result.current.shownViewModels.pages).toEqual(initialProps.trees.viewModels.pages);
      expect(result.current.shownUserViewModels).toBeUndefined();
      expect(result.current.activeView).toBe("admin");
      expect(result.current.cells).toHaveLength(0);
    });

    it("writes a widget's settings and its chosen template into the role's entry, the shared page untouched", () => {
      const { result, initialProps } = setup({ target: admin, roles: ["admin"], trees: withRole() });
      act(() => result.current.startEditing());
      act(() => result.current.setCellView("custom-1", "loud"));
      expect(result.current.cells[0]?.template).toBe("loud");
      act(() => result.current.selectCell("custom-1"));
      const editing = result.current.editingCell;
      if (!editing) throw new Error("no cell selected");
      // Without `rewires` a role's edit writes no wiring either, and the editor is told.
      expect(editing.wiring).toBe("locked");
      act(() => result.current.saveWidget(editing, { inputs: { value: "demo.other" }, on: {} }, { label: "Admin" }));
      expect(result.current.shownViewModels.roles).toEqual({
        admin: { pages: { demo: { cells: { "custom-1": { view: "loud", settings: { loud: { label: "Admin" } } } } } } },
      });
      expect(result.current.shownViewModels.widgets).toEqual(initialProps.trees.viewModels.widgets);
      expect(result.current.cells[0]?.viewModel).toMatchObject({ inputs: { value: "demo.count" }, label: "Admin" });
    });

    it("a user's view beats the role's while both are shown; a shared-page target chooses no template", () => {
      const trees = withRole();
      trees.viewModels.roles = { admin: { pages: { demo: { cells: { "custom-1": { view: "loud" } } } } } };
      trees.userViewModels = { pages: { demo: { cells: { "custom-1": { view: "default" } } } } };
      const asUser = setup({ target: "user", roles: ["admin"], trees });
      expect(asUser.result.current.cells[0]?.template).toBe("default");
      const asAdmin = setup({ target: admin, roles: ["admin"], trees });
      expect(asAdmin.result.current.cells[0]?.template).toBe("loud");
      const { result } = setup({ trees });
      act(() => result.current.startEditing());
      act(() => result.current.setCellView("custom-1", "loud"));
      expect(result.current.pendingChanges).toBe(0);
    });
  });

  it("closes the editor when the location changes under it — and not when the host's audience does: the edit keeps its own", () => {
    const { result, rerender, initialProps } = setup({ trees: treesWithBoxedCounter(), at: "custom-2" });
    act(() => result.current.startEditing());
    act(() => result.current.selectCell("custom-1"));
    expect(result.current.editingCell).toBeDefined();

    rerender({ ...initialProps, target: "user" });
    expect(result.current.editingCell).toBeDefined();
    expect(result.current.context.target).toBe("base");
    rerender({ ...initialProps, at: undefined });
    expect(result.current.editingCell).toBeUndefined();
  });

  it("regression: a host that spreads what it returns beside a `target` and `roles` of its own keeps them, and builds", () => {
    const { result } = setup();
    // Returned under those names, the compiler would refuse this object, which hosts have.
    const host = { target: "the host's", roles: ["the host's"], ...result.current };
    expect(host).toMatchObject({ target: "the host's", roles: ["the host's"] });
  });

  it("a session survives a change of location: every op lands where it was made", () => {
    const { result, rerender, initialProps } = setup({ trees: treesWithBoxedCounter() });
    act(() => result.current.startEditing());
    const boxTwice = ["custom-2", "custom-3"].map((id) =>
      cell({ id, widget: "box", model: "widgets.custom.custom-2" }),
    );
    act(() => result.current.changeLayout({ engine: "list", cells: boxTwice }));
    rerender({ ...initialProps, at: "custom-2" });
    act(() => result.current.changeLayout(emptyList));
    expect(result.current.pendingChanges).toBe(2);
    expect(result.current.shownViewModels.pages["demo"]?.["default"]).toMatchObject({ cells: boxTwice });
    expect(result.current.shownViewModels.widgets["custom"]).toMatchObject({
      "custom-2": { default: { content: emptyList } },
    });
  });

  it("the role target: a role's own copy under a container, and the inner cell under its chain key — the commit carries them", () => {
    const admin = { role: "admin" } as const;
    const { result, commit } = setup({
      target: admin,
      roles: ["admin"],
      trees: treesWithBoxedCounter(),
      at: "custom-2",
    });
    act(() => result.current.startEditing());
    act(() => result.current.selectCell("custom-1"));
    const editing = result.current.editingCell;
    if (!editing) throw new Error("no cell selected");
    act(() => result.current.saveWidget(editing, { inputs: {}, on: {} }, { label: "Admin's" }));
    act(() => result.current.changeLayout(emptyList));
    act(() => result.current.save());
    const committed = commit.mock.calls[0]?.[0];
    expect(committed && "viewModels" in committed ? committed.viewModels.roles : undefined).toEqual({
      admin: {
        pages: { demo: boxedOwn("admin", { "custom-2/custom-1": { settings: { default: { label: "Admin's" } } } }) },
      },
    });
    expect(committed && "viewModels" in committed ? committed.viewModels.widgets : undefined).toEqual(
      treesWithBoxedCounter().viewModels.widgets,
    );
  });

  it("offers the editing cell's templates to a role's editor only, and choosing one is the role's view for the cell", () => {
    const trees = treesWithCounter();
    trees.viewModels.widgets["custom"] = {
      "custom-1": {
        default: { inputs: { value: "demo.count" }, on: { changed: [{ set: "demo.count" }] } },
        loud: { inputs: { value: "demo.count" }, on: { changed: [{ set: "demo.count" }] }, label: "LOUD" },
      },
    };
    const asAdmin = setup({ target: { role: "admin" }, roles: ["admin"], trees });
    act(() => asAdmin.result.current.startEditing());
    act(() => asAdmin.result.current.selectCell("custom-1"));
    expect(asAdmin.result.current.templateChoice).toMatchObject({ names: ["default", "loud"], chosen: "default" });
    act(() => asAdmin.result.current.templateChoice?.choose("loud"));
    expect(asAdmin.result.current.editingCell?.template).toBe("loud");
    expect(asAdmin.result.current.templateChoice?.chosen).toBe("loud");
    expect(asAdmin.result.current.shownViewModels.roles?.["admin"]?.pages?.["demo"]?.cells).toEqual({
      "custom-1": { view: "loud" },
    });
    // Not for the user's own view, nor on the shared page; nor for a widget with one template.
    for (const target of ["user", "base"] as const) {
      const other = setup({ target, roles: ["admin"], trees });
      act(() => other.result.current.startEditing());
      act(() => other.result.current.selectCell("custom-1"));
      expect(other.result.current.templateChoice).toBeUndefined();
    }
    const one = setup({ target: { role: "admin" }, roles: ["admin"], trees: treesWithCounter() });
    act(() => one.result.current.startEditing());
    act(() => one.result.current.selectCell("custom-1"));
    expect(one.result.current.templateChoice).toBeUndefined();
  });

  it("a role shown a lower role's view copies it under the role's own name", () => {
    const trees = treesWithCounter();
    trees.viewModels.roles = { qa: { pages: { demo: { view: "qa", templates: { qa: emptyList } } } } };
    const { result } = setup({ target: { role: "admin" }, roles: ["qa", "admin"], trees });
    expect(result.current.activeView).toBe("qa");
    act(() => result.current.startEditing());
    act(() => result.current.changeLayout({ engine: "list", cells: [cell()] }));
    expect(result.current.shownViewModels.roles).toEqual({
      qa: { pages: { demo: { view: "qa", templates: { qa: emptyList } } } },
      admin: { pages: { demo: { view: "admin", templates: { admin: { engine: "list", cells: [cell()] } } } } },
    });
  });
});

/** A page of three counters, one of them with words of its own; the engine may close the gaps a removed cell leaves. */
const treesWithThree = (): EditableTrees => {
  const trees = treesWithCounter();
  const wired = { inputs: { value: "demo.count" }, on: { changed: [{ set: "demo.count" }] } };
  trees.viewModels.pages = { demo: { default: list(...["one", "two", "three"].map((id) => page(id))) } };
  trees.viewModels.widgets = { page: { one: { default: wired }, two: { default: wired }, three: { default: wired } } };
  return trees;
};
const page = (id: string) => cell({ id, model: `widgets.page.${id}` });
const list = (...cells: unknown[]) => ({ engine: "list", cells });
/** A press of the person, as the window hears it before the page does. */
const press = (action: () => void) =>
  act(() => {
    window.dispatchEvent(new Event("pointerdown"));
    action();
  });
const keys = (session: { cells: readonly { key: string }[] }) => session.cells.map((shown) => shown.key);
const ids = (cells: readonly { id: string }[]) => cells.map(({ id }) => id);

describe("usePageEditing — Undo and Redo", () => {
  it("takes back the last of three changes and keeps the others, and Save writes what is left", () => {
    const { result, commit } = setup({ target: "user", trees: treesWithThree() });
    act(() => result.current.startEditing());
    press(() => result.current.removeCellById("one"));
    press(() => result.current.changeLayout(list(page("three"), page("two"))));
    press(() => result.current.removeCellById("three"));
    expect(result.current.pendingChanges).toBe(3);

    press(() => result.current.undo());
    expect(keys(result.current)).toEqual(["three", "two"]);
    expect(result.current.pendingChanges).toBe(2);
    press(() => result.current.redo());
    expect(keys(result.current)).toEqual(["two"]);
    press(() => result.current.undo());
    act(() => void result.current.save());
    expect(commit.mock.calls[0]?.[0]).toMatchObject({
      userViewModels: { pages: { demo: { templates: { "my-own": list(page("three"), page("two")) } } } },
    });
  });

  it("commits nothing once everything is taken back", () => {
    const { result, commit } = setup({ trees: treesWithThree() });
    act(() => result.current.startEditing());
    press(() => result.current.removeCellById("one"));
    press(() => result.current.undo());
    let outcome;
    act(() => {
      outcome = result.current.save();
    });
    expect(outcome).toBe("unchanged");
    expect(commit).not.toHaveBeenCalled();
  });

  it("counts a hidden widget and the gap the layout closes after it as one change", () => {
    const { result } = setup({ target: "user", trees: treesWithThree() });
    act(() => result.current.startEditing());
    press(() => result.current.removeCellById("one"));
    act(() => result.current.changeLayout(list(page("three"), page("two"))));
    expect(result.current.pendingChanges).toBe(1);
    press(() => result.current.undo());
    expect(keys(result.current)).toEqual(["one", "two", "three"]);
    expect(result.current.pendingChanges).toBe(0);
  });
});

describe("usePageEditing — a layout that is the saved one again", () => {
  const turned = list(page("three"), page("two"), page("one"));
  const asSaved = list(page("one"), page("two"), page("three"));
  const wired = { inputs: { value: "demo.count" }, on: { changed: [{ set: "demo.count" }] } };
  const giveWords = ({ result }: ReturnType<typeof setup>, id: string, label: string) => {
    press(() => result.current.selectCell(id));
    const { editingCell } = result.current;
    if (editingCell === undefined) throw new Error("the editor did not open");
    press(() => result.current.saveWidget(editingCell, wired, { label }));
  };
  const saved = ({ result }: ReturnType<typeof setup>) => {
    let outcome;
    act(() => {
      outcome = result.current.save();
    });
    return outcome;
  };

  it("is no change, though Undo still takes back what was done last; the next change is the only one", () => {
    const hook = setup({ target: "user", trees: treesWithThree() });
    act(() => hook.result.current.startEditing());
    press(() => hook.result.current.changeLayout(turned));
    press(() => hook.result.current.changeLayout(asSaved));
    expect(hook.result.current).toMatchObject({ pendingChanges: 0, canUndo: true });
    press(() => hook.result.current.undo());
    expect(keys(hook.result.current)).toEqual(["three", "two", "one"]);
    expect(hook.result.current.pendingChanges).toBe(1);
    press(() => hook.result.current.redo());
    press(() => hook.result.current.removeCellById("two"));
    expect(hook.result.current.pendingChanges).toBe(1);
    press(() => hook.result.current.undo());
    // No view of the person's own that is the shared one over again.
    expect(saved(hook)).toBe("unchanged");
    expect(hook.commit).not.toHaveBeenCalled();
  });

  it("leaves a widget's new words, which are saved alone — also where the layout answered to them", () => {
    const hook = setup({ target: "user", trees: treesWithThree() });
    act(() => hook.result.current.startEditing());
    giveWords(hook, "one", "Mine");
    // In the same press: the widget is taller now, say.
    act(() => hook.result.current.changeLayout(turned));
    press(() => hook.result.current.changeLayout(asSaved));
    expect(hook.result.current.pendingChanges).toBe(1);
    expect(hook.result.current).toMatchObject({ changesBeside: 1, settingsBeside: true });
    expect(saved(hook)).toBe("committed");
    expect(hook.commit.mock.calls[0]?.[0]).toEqual({
      userViewModels: { pages: { demo: { cells: { one: { settings: { default: { label: "Mine" } } } } } } },
    });
  });

  it("is told of the view that a role will see: what was moved in another one before it is a change still", () => {
    const trees = treesWithThree();
    const { default: full } = trees.viewModels.pages["demo"] ?? {};
    trees.viewModels.pages = { demo: { ...(full === undefined ? {} : { default: full }), short: list(page("one")) } };
    const hook = setup({ target: { role: "admin" }, roles: ["admin"], trees });
    act(() => hook.result.current.startEditing());
    press(() => hook.result.current.changeLayout(turned));
    press(() => hook.result.current.chooseView("short"));
    // The text is compared with the view it is of.
    expect(hook.result.current.savedLayoutText).toBe(hook.result.current.layoutText);
    expect(hook.result.current).toMatchObject({ pendingChanges: 2, changesBeside: 2, settingsBeside: false });
    press(() => hook.result.current.removeCellById("one"));
    expect(hook.result.current.pendingChanges).toBe(3);
    press(() => hook.result.current.undo());
    expect(saved(hook)).toBe("committed");
    expect(hook.commit.mock.calls[0]?.[0]).toMatchObject({
      viewModels: { roles: { admin: { pages: { demo: { view: "short", templates: { admin: turned } } } } } },
    });
  });

  it("regression: what the layout reports when somebody else saved the page is nobody's change here", () => {
    const hook = setup({ target: "user", trees: treesWithThree() });
    const { result, rerender, initialProps } = hook;
    /** Somebody took a widget off, and the layout closes the gap. */
    const theirs = (...left: string[]) => {
      const trees = treesWithThree();
      trees.viewModels.pages = { demo: { default: list(...left.map((id) => page(id))) } };
      return { ...initialProps, trees };
    };
    press(() => result.current.startEditing());
    rerender(theirs("three", "two"));
    act(() => result.current.changeLayout(list(page("two"), page("three"))));
    expect(result.current.pendingChanges).toBe(0);
    expect(saved(hook)).toBe("unchanged");

    // A widget held while they saved, and put down after it, is moved all the same.
    press(() => result.current.startEditing());
    rerender(theirs("one", "two"));
    act(() => {
      window.dispatchEvent(new Event("pointerup"));
      result.current.changeLayout(list(page("two"), page("one")));
    });
    expect(result.current.pendingChanges).toBe(1);
    expect(keys(result.current)).toEqual(["two", "one"]);
  });
});

/**
 * The editor's form is the UI's; what it holds it tells the session (`editingCell.typed`), as `useWidgetEditor` does:
 * here a new label, typed and not saved in the form.
 */
describe("usePageEditing — what is typed in an open widget's form", () => {
  type Hook = ReturnType<typeof setup>;
  const wired = { inputs: { value: "demo.count" }, on: { changed: [{ set: "demo.count" }] } };
  const type = ({ result }: Hook, label: string) =>
    act(() => result.current.editingCell?.typed?.({ bindings: wired, settings: { label }, rewired: false }));
  const typedIn = (id: string, label: string, props: Partial<Props> = {}) => {
    const hook = setup({ target: "user", trees: treesWithThree(), ...props });
    act(() => hook.result.current.startEditing());
    press(() => hook.result.current.selectCell(id));
    type(hook, label);
    return hook;
  };
  const labelOf = ({ result }: Hook, id: string) =>
    getPath(result.current.cells.find((shown) => shown.key === id)?.viewModel, "label");
  const saved = ({ result }: Hook) => {
    let outcome;
    act(() => {
      outcome = result.current.save();
    });
    return outcome;
  };

  it("regression: is saved with the page, and waits as a change until then", () => {
    const hook = typedIn("one", "Typed");
    expect(hook.result.current.pendingChanges).toBe(1);
    expect(hook.result.current.canUndo).toBe(true);
    // A copy of the shown view takes it along, too.
    expect(hook.result.current.shownTrees.userViewModels.pages?.["demo"]?.cells).toMatchObject({
      one: { settings: { default: { label: "Typed" } } },
    });
    expect(saved(hook)).toBe("committed");
    expect(hook.commit.mock.calls[0]?.[0]).toMatchObject({
      userViewModels: { pages: { demo: { cells: { one: { settings: { default: { label: "Typed" } } } } } } },
    });
  });

  it("is no change any more once it is typed back", () => {
    const hook = typedIn("one", "Typed");
    act(() => hook.result.current.editingCell?.typed?.(undefined));
    expect(hook.result.current.pendingChanges).toBe(0);
    expect(saved(hook)).toBe("unchanged");
  });

  it("regression: becomes a change when another widget is edited, or this one is hidden — and is let go by the form's own Cancel", () => {
    const hook = typedIn("one", "Typed");
    press(() => hook.result.current.selectCell("two"));
    expect(hook.result.current.editingCell?.key).toBe("two");
    expect(labelOf(hook, "one")).toBe("Typed");
    type(hook, "Two");
    press(() => hook.result.current.removeCellById("two"));
    press(() => hook.result.current.restoreCell("two"));
    expect(labelOf(hook, "two")).toBe("Two");
    press(() => hook.result.current.selectCell("three"));
    type(hook, "Three");
    press(() => hook.result.current.clearCell());
    expect(labelOf(hook, "three")).toBe("Count");
  });

  /** The form's own "Save widget", with these words in it. */
  const saveForm = ({ result }: Hook, label: string) =>
    press(() => {
      const { editingCell } = result.current;
      if (editingCell === undefined) throw new Error("the editor is not open");
      result.current.saveWidget(editingCell, wired, { label }, false);
    });

  it.each([
    ["the text was looked at", 1, (hook: Hook) => hook.result.current.takeTyped()],
    ["another widget was hidden", 2, (hook: Hook) => hook.result.current.removeCellById("two")],
  ])("regression: is one change, not two, when the form is saved after %s", (_what, changes, meanwhile) => {
    const hook = typedIn("one", "Typed");
    press(() => meanwhile(hook));
    saveForm(hook, "Typed");
    expect(hook.result.current.editingCell).toBeUndefined();
    expect(hook.result.current.pendingChanges).toBe(changes);
    for (let count = 0; count < changes; count += 1) press(() => hook.result.current.undo());
    expect(labelOf(hook, "one")).toBe("Count");
    expect(keys(hook.result.current)).toEqual(["one", "two", "three"]);
    expect(hook.result.current.canUndo).toBe(false);
  });

  it("is one more change when the form is saved with other words than were taken from it", () => {
    const hook = typedIn("one", "Typed");
    press(() => hook.result.current.takeTyped());
    saveForm(hook, "Typed again");
    expect(hook.result.current.pendingChanges).toBe(2);
    press(() => hook.result.current.undo());
    expect(labelOf(hook, "one")).toBe("Typed");
  });

  it("regression: goes with the form's own Cancel, also what another change took along — which stays", () => {
    const hook = typedIn("one", "Typed");
    press(() => hook.result.current.removeCellById("two"));
    type(hook, "Typed again");
    press(() => hook.result.current.removeCellById("three"));
    expect(hook.result.current.pendingChanges).toBe(4);
    press(() => hook.result.current.clearCell());
    expect(hook.result.current.editingCell).toBeUndefined();
    expect(labelOf(hook, "one")).toBe("Count");
    expect(keys(hook.result.current)).toEqual(["one"]);
    expect(hook.result.current.pendingChanges).toBe(2);
    // What was typed when it was open before is a change of its own by now, and no matter of this Cancel.
    press(() => hook.result.current.selectCell("one"));
    type(hook, "Kept");
    press(() => hook.result.current.leaveCell());
    press(() => hook.result.current.selectCell("one"));
    press(() => hook.result.current.clearCell());
    expect(labelOf(hook, "one")).toBe("Kept");
  });

  it("stays in the form when the widget it is open on is chosen again", () => {
    const hook = typedIn("one", "Typed");
    press(() => hook.result.current.selectCell("one"));
    expect(labelOf(hook, "one")).toBe("Count");
    expect(hook.result.current.pendingChanges).toBe(1);
  });

  it("regression: is what Undo takes back first, and Redo brings", () => {
    const hook = typedIn("one", "Typed");
    press(() => hook.result.current.undo());
    expect(hook.result.current.pendingChanges).toBe(0);
    expect(hook.result.current.editingCell).toBeUndefined();
    press(() => hook.result.current.redo());
    expect(labelOf(hook, "one")).toBe("Typed");
  });

  it("regression: not finished, the form stays and is pointed at: Save, and another widget, wait for it", () => {
    const hook = setup({ target: "base", trees: treesWithThree() });
    act(() => hook.result.current.startEditing());
    press(() => hook.result.current.selectCell("one"));
    act(() => hook.result.current.editingCell?.typed?.("unfinished"));
    expect(hook.result.current.pendingChanges).toBe(1);
    expect(hook.result.current.editingCell?.asked).toBeUndefined();
    expect(saved(hook)).toBe("invalid");
    expect(hook.commit).not.toHaveBeenCalled();
    const { asked } = hook.result.current.editingCell ?? {};
    expect(asked).toBeDefined();
    press(() => hook.result.current.selectCell("two"));
    press(() => hook.result.current.wrapCell("one", "box"));
    expect(hook.result.current.editingCell?.key).toBe("one");
    expect(hook.result.current.editingCell?.asked).not.toBe(asked);
    expect(keys(hook.result.current)).toEqual(["one", "two", "three"]);
    // A widget added beside it is no reason to close it.
    press(() => void hook.result.current.placeWidget("counter", wired, {}));
    expect(hook.result.current.editingCell?.key).toBe("one");
    expect(hook.result.current.cells).toHaveLength(4);
    // Added after it was typed, the widget is what Undo takes back first, and Redo brings; what is typed goes last.
    press(() => hook.result.current.undo());
    expect(hook.result.current.cells).toHaveLength(3);
    expect(hook.result.current.editingCell?.key).toBe("one");
    expect(hook.result.current.pendingChanges).toBe(1);
    press(() => hook.result.current.redo());
    expect(hook.result.current.cells).toHaveLength(4);
    press(() => hook.result.current.undo());
    press(() => hook.result.current.undo());
    expect(hook.result.current.editingCell).toBeUndefined();
    expect(hook.result.current.pendingChanges).toBe(0);
  });

  it("regression: typed before a widget is dragged, it is taken back after the drag, and the form goes on from it", () => {
    const hook = typedIn("one", "Typed");
    press(() => {
      // The layout reports the one drag twice before the page is drawn again.
      hook.result.current.changeLayout(list(page("three"), page("two"), page("one")));
      hook.result.current.changeLayout(list(page("three"), page("one"), page("two")));
    });
    expect(hook.result.current.pendingChanges).toBe(2);
    expect(hook.result.current.editingCell?.taken?.settings).toEqual({ label: "Typed" });
    press(() => hook.result.current.undo());
    expect(keys(hook.result.current)).toEqual(["one", "two", "three"]);
    expect(labelOf(hook, "one")).toBe("Typed");
    press(() => hook.result.current.undo());
    expect(labelOf(hook, "one")).toBe("Count");
    press(() => hook.result.current.redo());
    press(() => hook.result.current.redo());
    expect(keys(hook.result.current)).toEqual(["three", "one", "two"]);
    expect(labelOf(hook, "one")).toBe("Typed");
  });

  it.each([
    ["hidden", ["one", "two", "three"], (hook: Hook) => hook.result.current.removeCellById("two")],
    ["shown again", ["one", "two"], (hook: Hook) => hook.result.current.restoreCell("three")],
  ] as const)("regression: typed before another widget is %s, it is taken back after that", (_done, before, change) => {
    const hook = setup({ target: "user", trees: treesWithThree() });
    act(() => hook.result.current.startEditing());
    if (before.length === 2) press(() => hook.result.current.removeCellById("three"));
    press(() => hook.result.current.selectCell("one"));
    type(hook, "Typed");
    press(() => change(hook));
    expect(keys(hook.result.current)).not.toEqual(before);
    press(() => hook.result.current.undo());
    expect(keys(hook.result.current)).toEqual(before);
    expect(labelOf(hook, "one")).toBe("Typed");
    press(() => hook.result.current.undo());
    expect(labelOf(hook, "one")).toBe("Count");
  });

  it("regression: another view chosen for a role waits for an unfinished form, too, and takes along what a finished one holds", () => {
    const trees = treesWithThree();
    trees.viewModels.pages["demo"] = { ...trees.viewModels.pages["demo"], short: list(page("one")) };
    const hook = typedIn("one", "Typed", { target: { role: "admin" }, roles: ["admin"], trees });
    act(() => hook.result.current.editingCell?.typed?.("unfinished"));
    press(() => hook.result.current.chooseView("short"));
    expect(hook.result.current.editingCell?.key).toBe("one");
    expect(hook.result.current.editingCell?.asked).toBeDefined();
    expect(keys(hook.result.current)).toEqual(["one", "two", "three"]);
    type(hook, "Typed");
    press(() => hook.result.current.chooseView("short"));
    expect(keys(hook.result.current)).toEqual(["one"]);
    expect(labelOf(hook, "one")).toBe("Typed");
  });

  it("regression: says it reaches everyone when a role's form changes what the widget reads", () => {
    const trees = treesWithThree();
    const hook = renderHook(() =>
      usePageEditing({
        commit: vi.fn<Commit>(),
        registry: registryWith(counter, box),
        layoutEngines: enginesWith(listEngine),
        actions: actions(),
        page: "demo",
        naming: DEFAULT_BUILDER_NAMING,
        canEdit: true,
        target: { role: "admin" },
        roles: ["admin"],
        trees,
        rewires: true,
      }),
    );
    act(() => hook.result.current.startEditing());
    act(() => hook.result.current.selectCell("one"));
    const other = { ...wired, inputs: { value: "demo.other" } };
    act(() => hook.result.current.editingCell?.typed?.({ bindings: other, settings: {}, rewired: true }));
    expect(hook.result.current.reachesEveryone).toBe(true);
  });

  it("regression: stays with the template it was typed for when a role's editor chooses another", () => {
    const trees = treesWithThree();
    trees.viewModels.widgets["page"] = { one: { default: wired, loud: { ...wired, label: "LOUD" } } };
    const hook = typedIn("one", "Typed", { target: { role: "admin" }, roles: ["admin"], trees });
    press(() => hook.result.current.templateChoice?.choose("loud"));
    expect(hook.result.current.editingCell?.template).toBe("loud");
    const settings = () => hook.result.current.shownViewModels.roles?.["admin"]?.pages?.["demo"]?.cells;
    expect(settings()).toEqual({ one: { view: "loud", settings: { default: { label: "Typed" } } } });
    // The form is the other template's now: its Cancel lets go what is typed in it, and nothing that is out of sight.
    type(hook, "Louder");
    press(() => hook.result.current.takeTyped());
    press(() => hook.result.current.clearCell());
    expect(settings()).toEqual({ one: { view: "loud", settings: { default: { label: "Typed" } } } });
  });

  it("regression: a widget set up in the form for new ones is a change that waits, while an edit is open", () => {
    const { result } = setup();
    act(() => result.current.setUnplaced(true));
    expect([result.current.unplaced, result.current.pendingChanges]).toEqual([false, 0]);
    act(() => result.current.startEditing());
    expect([result.current.unplaced, result.current.pendingChanges]).toEqual([true, 1]);
    act(() => result.current.setUnplaced(false));
    expect(result.current.pendingChanges).toBe(0);
  });
});

describe("usePageEditing — what is hidden, and shown again", () => {
  it("lists what the page has and the view leaves out — hidden now or saved long ago — with what each widget says", () => {
    const trees = treesWithThree();
    trees.userViewModels = {
      pages: { demo: { view: "my-own", templates: { "my-own": list(page("one"), page("three")) } } },
    };
    const { result } = setup({ target: "user", trees });
    expect(result.current.hiddenCells).toEqual([]);
    act(() => result.current.startEditing());
    expect(ids(result.current.hiddenCells)).toEqual(["two"]);
    act(() => result.current.removeCellById("one"));
    expect(ids(result.current.hiddenCells)).toEqual(["one", "two"]);
    expect(result.current.hiddenCells[0]?.viewModel).toMatchObject({ inputs: { value: "demo.count" }, label: "Count" });
  });

  it("lists a hidden widget by the words the person had given it, also those they gave it in the same edit", () => {
    const { result } = setup({ target: "user", trees: treesWithThree() });
    act(() => result.current.startEditing());
    act(() => result.current.selectCell("two"));
    const { editingCell } = result.current;
    if (editingCell === undefined) throw new Error("the editor did not open");
    press(() =>
      result.current.saveWidget(
        editingCell,
        { inputs: { value: "demo.count" }, on: { changed: [{ set: "demo.count" }] } },
        { label: "Mine" },
      ),
    );
    press(() => result.current.removeCellById("two"));
    expect(result.current.hiddenCells.map((hidden) => hidden.viewModel)).toMatchObject([{ label: "Mine" }]);
  });

  it("shows a hidden widget again where it was, with the words the person gave it, and says which it is", () => {
    const mine = { settings: { default: { label: "Mine" } } };
    const trees = { ...treesWithThree(), userViewModels: { pages: { demo: { cells: { two: mine } } } } };
    const { result } = setup({ target: "user", trees });
    act(() => result.current.startEditing());
    press(() => result.current.removeCellById("two"));
    expect(result.current.shownUserViewModels?.pages?.["demo"]?.cells).toEqual({ two: mine });
    press(() => result.current.restoreCell("two"));
    expect(keys(result.current)).toEqual(["one", "two", "three"]);
    expect(result.current.shownUserViewModels?.pages?.["demo"]?.cells).toEqual({ two: mine });
    expect(result.current.arrived).toEqual({ cellId: "two" });
    expect(result.current.hiddenCells).toEqual([]);
    // The page is the saved one again: there is no change to save. Each press has its own Undo all the same.
    expect(result.current.pendingChanges).toBe(0);
    press(() => result.current.undo());
    expect(ids(result.current.hiddenCells)).toEqual(["two"]);
  });

  it("puts one that was hidden and saved where the page has it", () => {
    const trees = treesWithThree();
    trees.userViewModels = {
      pages: { demo: { view: "my-own", templates: { "my-own": list(page("one"), page("three")) } } },
    };
    const { result } = setup({ target: "user", trees });
    act(() => result.current.startEditing());
    act(() => result.current.restoreCell("two"));
    expect(keys(result.current)).toEqual(["one", "two", "three"]);
  });

  // This engine keeps no places, so only the layout itself says where a widget stood. Every engine: the playground's
  // host/hidden-cells.test.ts.
  it("regression: brings two back each to its own place, shown again in the order they were hidden", () => {
    const { result } = setup({ target: "user", trees: treesWithThree() });
    act(() => result.current.startEditing());
    press(() => result.current.removeCellById("one"));
    press(() => result.current.removeCellById("two"));
    press(() => result.current.restoreCell("one"));
    expect(keys(result.current)).toEqual(["one", "three"]);
    press(() => result.current.restoreCell("two"));
    expect(keys(result.current)).toEqual(["one", "two", "three"]);
  });

  it("regression: hidden and saved, a widget keeps the person's words in their other versions and for when it comes back", () => {
    const mine = { settings: { default: { label: "Mine" } } };
    const trees = treesWithThree();
    const weekly = list(page("two"), page("one"));
    trees.userViewModels = { pages: { demo: { templates: { weekly }, cells: { two: mine } } } };
    const { result, commit } = setup({ target: "user", trees });
    act(() => result.current.startEditing());
    press(() => result.current.removeCellById("two"));
    act(() => void result.current.save());
    const after: EditableTrees = { ...trees, ...commit.mock.calls[0]?.[0] };
    expect(after.userViewModels.pages?.["demo"]?.cells).toEqual({ two: mine });

    // What is kept for a widget no version shows is no problem of the page, and no change of the next edit.
    const checked = {
      registry: registryWith(counter, box),
      layoutEngines: enginesWith(listEngine),
      actions: actions(),
    };
    expect(validateViewModels({ ...after, ...checked })).toMatchObject({ ok: true, errors: [], warnings: [] });
    const next = setup({ target: "user", trees: after });
    act(() => next.result.current.startEditing());
    expect(next.result.current.pendingChanges).toBe(0);
    expect(next.result.current.hiddenCells).toMatchObject([{ id: "two", viewModel: { label: "Mine" } }]);
    press(() => next.result.current.restoreCell("two"));
    expect(next.result.current.cells.find(({ key }) => key === "two")?.viewModel).toMatchObject({ label: "Mine" });
    act(() => next.result.current.cancel());

    const { demo } = after.userViewModels.pages ?? {};
    const inWeekly = setup({
      target: "user",
      trees: { ...after, userViewModels: { pages: { demo: { ...demo, view: "weekly" } } } },
    });
    expect(inWeekly.result.current.cells[0]?.viewModel).toMatchObject({ label: "Mine" });
  });

  it.each<[string, (hook: ReturnType<typeof setup>, words: FinishedWidget) => void]>([
    [
      "saved in its form",
      ({ result }, { bindings, settings }) => {
        const { editingCell } = result.current;
        if (editingCell === undefined) throw new Error("the editor did not open");
        press(() => result.current.saveWidget(editingCell, bindings, settings));
        press(() => result.current.removeCellById("two"));
      },
    ],
    [
      "typed in it alone",
      ({ result }, words) => {
        act(() => result.current.editingCell?.typed?.(words));
        press(() => result.current.removeCellById("two"));
      },
    ],
  ])("regression: a hidden widget shown for a moment keeps the new words it was given then: %s", (_how, give) => {
    const trees = treesWithThree();
    trees.userViewModels = {
      pages: { demo: { view: "my-own", templates: { "my-own": list(page("one"), page("three")) } } },
    };
    const hook = setup({ target: "user", trees });
    const { result, commit } = hook;
    act(() => result.current.startEditing());
    press(() => result.current.restoreCell("two"));
    press(() => result.current.selectCell("two"));
    give(hook, {
      bindings: { inputs: { value: "demo.count" }, on: { changed: [{ set: "demo.count" }] } },
      settings: { label: "New" },
      rewired: false,
    });
    expect(keys(result.current)).toEqual(["one", "three"]);
    expect(result.current.changesBeside).toBe(1);
    expect(result.current.pendingChanges).toBe(1);
    act(() => void result.current.save());
    const { demo } = (commit.mock.calls[0]?.[0] as EditableTrees | undefined)?.userViewModels.pages ?? {};
    expect(demo?.cells).toEqual({ two: { settings: { default: { label: "New" } } } });
    expect(demo?.templates).toEqual({ "my-own": list(page("one"), page("three")) });
  });

  it("keeps a role's words for a hidden widget as well, and the page's file is taken with them", () => {
    const settings = { settings: { default: { label: "For admins" } } };
    const trees = treesWithThree();
    trees.viewModels.roles = { admin: { pages: { demo: { cells: { two: settings } } } } };
    const { result, commit } = setup({ target: { role: "admin" }, roles: ["admin"], trees });
    act(() => result.current.startEditing());
    press(() => result.current.removeCellById("two"));
    act(() => void result.current.save());
    const { viewModels } = { ...trees, ...commit.mock.calls[0]?.[0] };
    expect(viewModels.roles?.["admin"]?.pages?.["demo"]?.cells).toEqual({ two: settings });

    const input = {
      viewModels,
      registry: registryWith(counter, box),
      layoutEngines: enginesWith(listEngine),
      actions: actions(),
    };
    expect(validateViewModels(input)).toMatchObject({ ok: true, errors: [], warnings: [] });
    const file = pageFile(input, "demo");
    if (file === undefined) throw new Error("the page has no file");
    expect(importPageFile(input, "demo", exportPageFile(file))).toMatchObject({ viewModels, warnings: [] });
  });

  it("keeps a widget taken out of a card for everyone while a role's version of the card still shows it", () => {
    const content = { engine: "list", cells: [cell()] };
    const versions: Record<string, (trees: EditableTrees) => void> = {
      "a layout of the role's own inside": ({ viewModels }) => {
        const inside = { "custom-2": { settings: { default: { content } } } };
        viewModels.roles = { admin: { pages: { demo: { viewCells: { default: inside } } } } };
      },
      "another template of the card": ({ viewModels }) => {
        viewModels.widgets = setPath(viewModels, "widgets.custom.custom-2.admin", { content }).widgets;
        viewModels.roles = { admin: { pages: { demo: { cells: { "custom-2": { view: "admin" } } } } } };
      },
      none: () => undefined,
    };
    for (const [version, give] of Object.entries(versions)) {
      const trees = treesWithBoxedCounter();
      give(trees);
      const { result, commit } = setup({ trees, at: "custom-2" });
      act(() => result.current.startEditing());
      press(() => result.current.removeCellById("custom-1"));
      act(() => void result.current.save());
      const { viewModels } = { ...trees, ...commit.mock.calls[0]?.[0] };
      expect(getPath(viewModels, "widgets.custom.custom-2.default.content"), version).toEqual(emptyList);
      // Nobody shows it: it goes. A role does: what it is stays, and so does the role's page.
      expect(getPath(viewModels, "widgets.custom.custom-1") !== undefined, version).toBe(version !== "none");
      const input = {
        viewModels,
        registry: registryWith(counter, box),
        layoutEngines: enginesWith(listEngine),
        actions: actions(),
      };
      expect(validateViewModels(input).errors, version).toEqual([]);
    }
  });

  it("changes the page for everyone also for a person whose own document is stored in a shape the page refuses", () => {
    const stored: unknown[] = [
      { "custom-2": null },
      { "custom-2": { settings: null } },
      { "custom-2": { settings: { default: null } } },
    ];
    for (const cells of stored) {
      const own = { pages: { demo: { cells } } } as unknown as EditableTrees["userViewModels"];
      const { result, commit } = setup({ trees: { ...treesWithBoxedCounter(), userViewModels: own } });
      act(() => result.current.startEditing());
      press(() => result.current.removeCellById("custom-2"));
      act(() => void result.current.save());
      const { viewModels, ...rest } = commit.mock.calls[0]?.[0] as EditableTrees;
      expect(viewModels.pages["demo"]?.["default"], JSON.stringify(cells)).toEqual(emptyList);
      // The card and what was in it are gone with it; the person's own document is not written.
      expect(viewModels.widgets, JSON.stringify(cells)).toEqual({ custom: {} });
      expect(rest).toEqual({});
    }
  });

  it("knows what cannot be shown again once it is out and saved: what only the edited layout has", () => {
    const trees = treesWithThree();
    trees.viewModels.roles = {
      admin: { pages: { demo: { view: "admin", templates: { admin: list(page("one"), page("extra")) } } } },
    };
    trees.viewModels.widgets["page"] = {
      ...(getPath(trees.viewModels.widgets, "page") as object),
      extra: { default: {} },
    };
    const forGood = ({ result }: ReturnType<typeof setup>) =>
      ["one", "two", "extra"].filter((id) => result.current.goesForGood(id));
    const admin = { target: { role: "admin" }, roles: ["admin"], trees };
    const role = setup(admin);
    act(() => role.result.current.startEditing());
    expect(forGood(role)).toEqual(["extra"]);

    // Taken out, it can be shown again as before — until that is saved.
    press(() => role.result.current.removeCellById("extra"));
    expect(ids(role.result.current.hiddenCells)).toContain("extra");
    expect(forGood(role)).toEqual(["extra"]);
    act(() => void role.result.current.save());
    const after = setup({ ...admin, trees: { ...trees, ...role.commit.mock.calls[0]?.[0] } });
    act(() => after.result.current.startEditing());
    expect(ids(after.result.current.hiddenCells)).toEqual(["two", "three"]);

    // A person's page is what their roles have: there the same widget comes back, and not the one the role leaves out.
    const userViewModels = {
      pages: { demo: { view: "mine", templates: { mine: list(page("one"), page("two"), page("extra")) } } },
    };
    expect(forGood(setup({ ...admin, target: "user", trees: { ...trees, userViewModels } }))).toEqual(["two"]);
    // Everyone's page has nothing below it.
    expect(forGood(setup({ trees }))).toEqual(["one", "two", "extra"]);
  });

  it("regression: another version chosen for a role takes nothing away: the one before it has the widget still", () => {
    const trees = treesWithThree();
    const own = list(page("one"), page("extra"), page("more"));
    trees.viewModels.roles = { admin: { pages: { demo: { view: "admin", templates: { admin: own } } } } };
    const { result } = setup({ target: { role: "admin" }, roles: ["admin"], trees });
    const forGood = () => ids(result.current.hiddenCells).filter((id) => result.current.goesForGood(id));
    act(() => result.current.startEditing());
    press(() => result.current.chooseView("default"));
    expect(ids(result.current.hiddenCells)).toEqual(["extra", "more"]);
    expect(forGood()).toEqual([]);
    press(() => result.current.undo());

    // Taken out of that version first, it is in none.
    press(() => result.current.removeCellById("extra"));
    expect(forGood()).toEqual(["extra"]);
    press(() => result.current.chooseView("default"));
    expect(ids(result.current.hiddenCells)).toEqual(["extra", "more"]);
    expect(forGood()).toEqual(["extra"]);
  });

  it("puts it at the end when the layout was changed since and its engine keeps no places", () => {
    const { result } = setup({ target: "user", trees: treesWithThree() });
    act(() => result.current.startEditing());
    press(() => result.current.removeCellById("one"));
    press(() => result.current.changeLayout(list(page("three"), page("two"))));
    press(() => result.current.restoreCell("one"));
    expect(keys(result.current)).toEqual(["three", "two", "one"]);
  });

  // doc/ADR/0019-security.md, finding 1: a person's own view brings nothing the page does not give them.
  it("does not offer a widget the page has lost, though the person's own view still held it", () => {
    const trees = treesWithThree();
    const withdrawn = { ...page("gone"), widget: "dial" };
    trees.userViewModels = {
      pages: { demo: { view: "mine", templates: { mine: list(page("one"), withdrawn), old: list(withdrawn) } } },
    };
    const { result } = setup({ target: "user", trees });
    act(() => result.current.startEditing());
    act(() => result.current.removeCellById("gone"));
    expect(ids(result.current.hiddenCells)).toEqual(["two", "three"]);
    act(() => result.current.restoreCell("gone"));
    expect(keys(result.current)).toEqual(["one"]);
  });

  describe("regression: is held to what the page gives the person, as their view is everywhere", () => {
    const wired = { inputs: { value: "demo.count" }, on: { changed: [{ set: "demo.count" }] } };
    /** The page of three, and a fourth widget that only the admin's version of it has. */
    const withAdmins = (own?: PageUserViewModel): EditableTrees => {
      const trees = treesWithThree();
      trees.viewModels.roles = {
        admin: { pages: { demo: { view: "admin", templates: { admin: list(page("one"), page("extra")) } } } },
      };
      trees.viewModels.widgets["page"] = {
        ...(getPath(trees.viewModels.widgets, "page") as object),
        extra: { default: { ...wired, label: "Theirs" } },
      };
      return own === undefined ? trees : { ...trees, userViewModels: { pages: { demo: own } } };
    };
    const mine = { settings: { default: { label: "Mine" } } };
    const hiding = { view: "mine", templates: { mine: list(page("one")) }, cells: { extra: mine } };
    const holding = { view: "mine", templates: { mine: list(page("one"), page("extra")) }, cells: { extra: mine } };
    const edited = (trees: EditableTrees, roles: string[] | undefined) => {
      const hook = setup({ target: "user", roles, trees });
      act(() => hook.result.current.startEditing());
      return hook;
    };
    const problemOf = ({ result }: ReturnType<typeof setup>, id: string) =>
      result.current.cells.find(({ key }) => key === id)?.problem?.kind;

    it("a role's widget comes back with the words the person gave it, for whoever holds the role", () => {
      const hook = edited(withAdmins(hiding), ["qa", "admin"]);
      const { result, commit } = hook;
      expect(result.current.hiddenCells).toMatchObject([{ id: "extra", viewModel: { label: "Mine" } }]);
      press(() => result.current.restoreCell("extra"));
      expect(problemOf(hook, "extra")).toBeUndefined();
      act(() => void result.current.save());
      expect(commit.mock.calls[0]?.[0]).toEqual({
        userViewModels: {
          pages: {
            demo: { view: "mine", templates: { mine: list(page("one"), page("extra")) }, cells: { extra: mine } },
          },
        },
      });
    });

    it("the same widget is not offered once the role is lost — nor again after it is taken out, and its button says so", () => {
      const hidden = edited(withAdmins(hiding), ["qa"]);
      expect(ids(hidden.result.current.hiddenCells)).toEqual(["two", "three"]);
      press(() => hidden.result.current.restoreCell("extra"));
      expect(keys(hidden.result.current)).toEqual(["one"]);

      const hook = edited(withAdmins(holding), ["qa"]);
      expect(problemOf(hook, "extra")).toBe("foreign-cell");
      expect(hook.result.current.goesForGood("extra")).toBe(true);
      press(() => hook.result.current.removeCellById("extra"));
      expect(ids(hook.result.current.hiddenCells)).toEqual(["two", "three"]);
      press(() => hook.result.current.restoreCell("extra"));
      expect(keys(hook.result.current)).toEqual(["one"]);
      // Undo is no way in: it takes back what was done, and what stands there again is the same problem.
      press(() => hook.result.current.undo());
      expect(problemOf(hook, "extra")).toBe("foreign-cell");
    });

    it("while nobody knows the person's roles it waits, and is not said to be gone", () => {
      const hook = edited(withAdmins(holding), undefined);
      expect(problemOf(hook, "extra")).toBe("awaiting-roles");
      expect(hook.result.current.goesForGood("extra")).toBe(false);
      press(() => hook.result.current.removeCellById("extra"));
      expect(ids(hook.result.current.hiddenCells)).toContain("extra");
      press(() => hook.result.current.restoreCell("extra"));
      expect(problemOf(hook, "extra")).toBe("awaiting-roles");
      // A widget that no role has either is nobody's to wait for.
      const strange = { ...holding, templates: { mine: list(page("one"), page("strange")) } };
      expect(edited(withAdmins(strange), undefined).result.current.goesForGood("strange")).toBe(true);
    });

    it("a widget comes back in the template the page shows it in, not in one the person's own view named", () => {
      const trees = withAdmins();
      const [loud, two] = [{ ...page("two"), template: "loud" }, page("two")];
      trees.viewModels.widgets["page"] = {
        ...(getPath(trees.viewModels.widgets, "page") as object),
        two: { default: { ...wired, label: "Quiet" }, loud: { ...wired, label: "LOUD" } },
      };
      trees.userViewModels = { pages: { demo: { view: "mine", templates: { mine: list(page("one"), loud) } } } };
      const hook = edited(trees, ["qa"]);
      press(() => hook.result.current.removeCellById("two"));
      expect(hook.result.current.hiddenCells.find(({ id }) => id === "two")).toMatchObject({
        template: "default",
        viewModel: { label: "Quiet" },
      });
      press(() => hook.result.current.restoreCell("two"));
      expect(hook.result.current.shownUserViewModels?.pages?.["demo"]?.templates).toEqual({
        mine: list(page("one"), two),
      });
    });

    it("a widget does not come back in a template the page shows it in no more, or never did", () => {
      const loud = { ...page("two"), template: "loud" };
      const withTwo = (...two: unknown[]): EditableTrees => {
        const trees = treesWithThree();
        trees.viewModels.pages = { demo: { default: list(page("one")), weekly: list(page("one"), ...two) } };
        trees.viewModels.widgets["page"] = {
          ...(getPath(trees.viewModels.widgets, "page") as object),
          two: { default: wired, loud: wired },
        };
        return trees;
      };
      // Another version of the page has the widget, in its plain template: the person's loud one is not the page's.
      const own = { view: "mine", templates: { mine: list(page("one"), loud) } };
      const hook = edited({ ...withTwo(page("two")), userViewModels: { pages: { demo: own } } }, []);
      press(() => hook.result.current.removeCellById("two"));
      expect(ids(hook.result.current.hiddenCells)).toEqual([]);
      press(() => hook.result.current.restoreCell("two"));
      expect(keys(hook.result.current)).toEqual(["one"]);

      // Shown again while the page had it so, and somebody saves the page with the loud one before the person saves.
      const plain = { view: "mine", templates: { mine: list(page("one"), page("two")) } };
      const later = edited({ ...withTwo(page("two")), userViewModels: { pages: { demo: plain } } }, []);
      press(() => later.result.current.removeCellById("two"));
      press(() => later.result.current.restoreCell("two"));
      expect(keys(later.result.current)).toEqual(["one", "two"]);
      later.rerender({
        ...later.initialProps,
        trees: { ...withTwo(loud), userViewModels: { pages: { demo: plain } } },
      });
      expect(keys(later.result.current)).toEqual(["one"]);
    });
  });

  it("does not save a widget shown again that the page lost meanwhile", () => {
    const { result, rerender, initialProps } = setup({ target: "user", trees: treesWithThree() });
    act(() => result.current.startEditing());
    act(() => result.current.removeCellById("two"));
    act(() => result.current.restoreCell("two"));
    expect(keys(result.current)).toContain("two");
    const without = treesWithThree();
    without.viewModels.pages = { demo: { default: list(page("one"), page("three")) } };
    rerender({ ...initialProps, trees: without });
    expect(keys(result.current)).toEqual(["one", "three"]);
  });

  it("offers a role what the shared page has, and nothing on the shared page itself", () => {
    const trees = treesWithThree();
    trees.viewModels.roles = {
      admin: { pages: { demo: { view: "admin", templates: { admin: list(page("one")) } } } },
    };
    const role = setup({ target: { role: "admin" }, roles: ["admin"], trees });
    act(() => role.result.current.startEditing());
    expect(ids(role.result.current.hiddenCells)).toEqual(["two", "three"]);

    const shared = setup({ trees: treesWithThree() });
    act(() => shared.result.current.startEditing());
    act(() => shared.result.current.removeCellById("one"));
    expect(shared.result.current.hiddenCells).toEqual([]);
  });

  it("knows what is hidden INSIDE a container as well", () => {
    const { result } = setup({ target: "user", trees: treesWithBoxedCounter(), at: "custom-2" });
    act(() => result.current.startEditing());
    act(() => result.current.removeCellById("custom-1"));
    expect(ids(result.current.hiddenCells)).toEqual(["custom-1"]);
    act(() => result.current.restoreCell("custom-1"));
    expect(keys(result.current)).toEqual(["custom-1"]);
  });
});

describe("usePageEditing — a new widget waits for Save", () => {
  const bindings = { inputs: { value: "demo.count" }, on: { changed: [{ set: "demo.count" }] } };
  const admin = { role: "admin" } as const;

  it("places it for the role in the session alone: nothing is committed before Save, and Save commits it with the rest", () => {
    const { result, commit, initialProps } = setup({ target: admin, roles: ["admin"], trees: treesWithThree() });
    act(() => result.current.startEditing());
    act(() => result.current.removeCellById("one"));
    let placed;
    act(() => {
      placed = result.current.placeWidget("counter", bindings, { label: "New" });
    });
    expect(placed).toEqual({ id: "custom-1", widget: "counter", layouts: [] });
    expect(result.current.arrived).toEqual({ cellId: "custom-1" });
    expect(keys(result.current)).toEqual(["two", "three", "custom-1"]);
    expect(result.current.pendingChanges).toBe(2);
    expect(commit).not.toHaveBeenCalled();

    act(() => void result.current.save());
    expect(commit).toHaveBeenCalledTimes(1);
    expect(commit.mock.calls[0]?.[0]).toMatchObject({
      viewModels: {
        pages: initialProps.trees.viewModels.pages,
        widgets: { custom: { "custom-1": { default: { label: "New" } } } },
        roles: { admin: { pages: { demo: { view: "admin" } } } },
      },
    });
  });

  it("takes it back with Undo — the cell and its template — and drops it with Discard", () => {
    const { result, commit } = setup({ target: admin, roles: ["admin"], trees: treesWithThree() });
    act(() => result.current.startEditing());
    act(() => void result.current.placeWidget("counter", bindings, {}));
    press(() => result.current.undo());
    expect(keys(result.current)).toEqual(["one", "two", "three"]);
    expect(result.current.shownViewModels.widgets["custom"]).toBeUndefined();
    act(() => void result.current.placeWidget("counter", bindings, {}));
    act(() => result.current.cancel());
    expect(keys(result.current)).toEqual(["one", "two", "three"]);
    expect(commit).not.toHaveBeenCalled();
  });

  it("numbers what is placed after what is there and what the session has placed already", () => {
    const { result } = setup();
    act(() => result.current.startEditing());
    act(() => void result.current.placeWidget("counter", bindings, {}));
    act(() => void result.current.placeWidget("box", { inputs: {}, on: {} }, {}));
    expect(keys(result.current)).toEqual(["custom-1", "custom-2", "custom-3"]);
    // A container starts with its layout empty, on the engine of the layout it stands in.
    expect(result.current.shownViewModels.widgets["custom"]).toMatchObject({
      "custom-3": { default: { content: emptyList } },
    });
  });

  it("regression: gives a widget of many lines the tall cell it asks for, placed in the edit or shown again at the end", () => {
    const appendCell = vi.fn(listEngine.appendCell);
    const trees = treesWithThree();
    // The role's own order, so the hidden one has no place to come back to.
    trees.viewModels.roles = {
      admin: { pages: { demo: { view: "admin", templates: { admin: list(page("three"), page("one")) } } } },
    };
    const { result } = setup({
      target: admin,
      roles: ["admin"],
      trees,
      registry: registryWith({ ...counter, cellSize: "tall" }, box),
      layoutEngines: enginesWith({ ...listEngine, appendCell }),
    });
    act(() => result.current.startEditing());
    appendCell.mockClear();
    act(() => result.current.restoreCell("two"));
    expect(keys(result.current)).toEqual(["three", "one", "two"]);
    act(() => void result.current.placeWidget("counter", bindings, {}));
    expect(new Set(appendCell.mock.calls.map(([, placed, size]) => `${placed.id} ${size}`))).toEqual(
      new Set(["two tall", "custom-1 tall"]),
    );
  });

  it("goes into the layout inside a container when that is the one edited", () => {
    const { result } = setup({ trees: treesWithBoxedCounter(), at: "custom-2" });
    act(() => result.current.startEditing());
    act(() => void result.current.placeWidget("counter", bindings, {}));
    expect(keys(result.current)).toEqual(["custom-1", "custom-3"]);
  });

  it.each<[string, Partial<Props>, boolean]>([
    ["without a session", { target: admin, roles: ["admin"] }, false],
    ["without the permission", { target: admin, roles: ["admin"], canEdit: false }, true],
    ["in a user's own view, which holds no templates", { target: "user" }, true],
  ])("places nothing %s", (_when, props, opens) => {
    const { result } = setup({ trees: treesWithThree(), ...props });
    if (opens) act(() => result.current.startEditing());
    let placed;
    act(() => {
      placed = result.current.placeWidget("counter", bindings, {});
    });
    expect(placed).toBeUndefined();
    expect(keys(result.current)).toEqual(["one", "two", "three"]);
  });

  it("chooses the engine of an empty layout as a change of the session, and of no other", () => {
    const trees = treesWithCounter();
    trees.viewModels.pages = { demo: { default: emptyList } };
    const { result, commit } = setup({ trees });
    act(() => result.current.startEditing());
    act(() => result.current.chooseEngine("grid"));
    expect(result.current.engine).toBe("grid");
    expect(commit).not.toHaveBeenCalled();
    press(() => result.current.undo());
    expect(result.current.engine).toBe("list");

    const full = setup();
    act(() => full.result.current.startEditing());
    act(() => full.result.current.chooseEngine("grid"));
    expect(full.result.current.pendingChanges).toBe(0);
  });
});

describe("usePageEditing — a personal view that holds what the page does not give (doc/ADR/0019-security.md)", () => {
  const stray = cell({ id: "stray", widget: "box" });
  const boxed = cell({ id: "custom-2", widget: "box", model: "widgets.custom.custom-2" });
  const problems = (result: { current: ReturnType<typeof usePageEditing> }) =>
    result.current.cells.map(({ key, problem }) => [key, problem?.kind]);

  it("regression: shows the cell as a problem, and the person takes it out", () => {
    const trees = treesWithBoxedCounter();
    trees.userViewModels = {
      pages: { demo: { view: "mine", templates: { mine: { engine: "list", cells: [boxed, stray] } } } },
    };
    const { result } = setup({ target: "user", trees });
    expect(problems(result)).toEqual([
      ["custom-2", undefined],
      ["stray", "foreign-cell"],
    ]);
    act(() => result.current.startEditing());
    act(() => result.current.removeCellById("stray"));
    expect(problems(result)).toEqual([["custom-2", undefined]]);
    expect(result.current.shownUserViewModels?.pages?.["demo"]?.templates).toEqual({
      mine: { engine: "list", cells: [boxed] },
    });
  });

  it("regression: does the same with the layout inside a container opened for editing", () => {
    const trees = treesWithBoxedCounter();
    const content = { engine: "list", cells: [cell(), stray] };
    trees.userViewModels = {
      pages: { demo: { cells: { "custom-2": { settings: { default: { content } } } } } },
    };
    const { result } = setup({ target: "user", trees, at: "custom-2" });
    expect(problems(result)).toEqual([
      ["custom-1", undefined],
      ["stray", "foreign-cell"],
    ]);
    act(() => result.current.startEditing());
    act(() => result.current.removeCellById("stray"));
    expect(problems(result)).toEqual([["custom-1", undefined]]);
  });

  it("regression: opens no container the page does not give: another role's stays closed", () => {
    const trees = treesWithBoxedCounter();
    trees.viewModels.roles = {
      admin: { pages: { demo: { templates: { admin: { engine: "list", cells: [{ ...boxed, id: "danger" }] } } } } },
    };
    trees.userViewModels = {
      pages: { demo: { view: "mine", templates: { mine: { engine: "list", cells: [{ ...boxed, id: "danger" }] } } } },
    };
    const reached = setup({ target: "user", roles: ["qa"], trees, at: "danger" });
    expect(reached.result.current.cells).toEqual([]);
    const theirs = setup({ target: "user", roles: ["qa", "admin"], trees, at: "danger" });
    expect(problems(theirs.result)).toEqual([["custom-1", undefined]]);
  });
});

describe("usePageEditing — a personal document the page refuses (doc/ADR/0019-security.md)", () => {
  /** The boxed counter with wiring of the person's own: what a document of theirs cannot say. */
  const treesWithWiring = () => {
    const trees = treesWithBoxedCounter();
    const wiring = {
      inputs: { value: "app.token" },
      on: { changed: [{ set: "app.user.roles", value: ["admin"] }] },
    };
    trees.userViewModels = {
      pages: {
        demo: {
          view: "mine",
          templates: { mine: { engine: "list", cells: [] } },
          cells: { "custom-2/custom-1": { settings: { default: { ...wiring, label: "Mine" } } } },
        },
      },
    };
    return trees;
  };
  const counterInside = (result: { current: ReturnType<typeof usePageEditing> }) =>
    result.current.cells.find((found) => found.key === "custom-1")?.viewModel;

  it("regression: is refused inside a container as on the page, and the layout inside says why", () => {
    const shared = setup({ target: "base", trees: treesWithBoxedCounter(), at: "custom-2" });
    const { result, rerender, initialProps } = setup({ target: "user", trees: treesWithWiring(), at: "custom-2" });
    expect(counterInside(result)).toMatchObject({ label: "Count" });
    expect(counterInside(result)).toEqual(counterInside(shared.result));
    expect(result.current.plan.overlayProblem).toMatch(/user settings may not contain inputs, on/);
    expect(result.current.plan.overlays).toEqual([]);
    // Back on the page: its own view, for the same reason.
    rerender({ ...initialProps, at: undefined });
    expect(result.current.cells.map(({ key }) => key)).toEqual(["custom-2"]);
    expect(result.current.plan.overlayProblem).toMatch(/user settings may not contain inputs, on/);
  });

  it("regression: takes no edit, which would be saved and never shown — and stays as it is", () => {
    const trees = treesWithWiring();
    for (const at of [undefined, "custom-2"]) {
      const { result, commit } = setup({ target: "user", trees, at });
      act(() => result.current.startEditing());
      expect(result.current.editing).toBe(false);
      act(() => void result.current.save());
      expect(commit).not.toHaveBeenCalled();
      expect(result.current.shownTrees.userViewModels).toBe(trees.userViewModels);
    }
  });

  it("does not keep the person from the shared page or a role's view", () => {
    const { result, commit } = setup({ target: "base", trees: treesWithWiring() });
    act(() => result.current.startEditing());
    act(() => result.current.changeLayout(emptyList));
    act(() => void result.current.save());
    expect(commit).toHaveBeenCalledTimes(1);
    const role = setup({ target: { role: "qa" }, roles: ["qa"], trees: treesWithWiring() });
    act(() => role.result.current.startEditing());
    expect(role.result.current.editing).toBe(true);
  });
});

describe("usePageEditing — another role's template of a cell (doc/ADR/0019-security.md)", () => {
  /** The box of the page, and the same box under another id inside another one; the lead's page shows the first in a template of theirs. */
  const treesWithTwoBoxes = () => {
    const trees = treesWithBoxedCounter();
    const boxed = cell({ id: "custom-2", widget: "box", model: "widgets.custom.custom-2" });
    const theirs = { title: "The lead's", content: { engine: "list", cells: [cell({ id: "approve" })] } };
    const custom = trees.viewModels.widgets["custom"] as Record<string, Record<string, unknown>>;
    trees.viewModels = {
      pages: {
        demo: { default: { engine: "list", cells: [boxed, { ...boxed, id: "outer", model: "widgets.custom.outer" }] } },
      },
      widgets: {
        custom: {
          ...custom,
          "custom-2": { ...custom["custom-2"], lead: theirs },
          outer: { default: { content: { engine: "list", cells: [{ ...boxed, id: "inner" }] } } },
        },
      },
      roles: { lead: { pages: { demo: { cells: { "custom-2": { view: "lead" } } } } } },
    };
    return trees;
  };
  const boxInside = (
    own: EditableTrees["userViewModels"],
    roles: string[],
    change = (trees: EditableTrees) => trees,
  ) => {
    const trees = change({ ...treesWithTwoBoxes(), userViewModels: own });
    const { result } = setup({ target: "user", trees, at: "outer", roles });
    return result.current.cells.find(({ key }) => key === "inner");
  };
  const picked = { pages: { demo: { cells: { "outer/inner": { view: "lead" } } } } };

  it("regression: is not shown inside a container that is opened, whatever the person's own document chooses", () => {
    expect(boxInside(picked, ["qa"])).toMatchObject({
      template: "default",
      viewModel: { title: "Boxed" },
      fallback: { requested: "lead", used: "default" },
    });
    // The lead's page shows it so for the box on the page, not for this one.
    expect(boxInside(picked, ["qa", "lead"])).toMatchObject({ template: "default" });
  });

  it("stays when the container is opened, where everybody is shown the cell in it", () => {
    const everyones = (trees: EditableTrees): EditableTrees => {
      const boxed = cell({ id: "inner", widget: "box", model: "widgets.custom.custom-2", template: "lead" });
      const custom = trees.viewModels.widgets["custom"] as Record<string, unknown>;
      const outer = { default: { content: { engine: "list", cells: [boxed] } } };
      return { ...trees, viewModels: { ...trees.viewModels, widgets: { custom: { ...custom, outer } } } };
    };
    expect(boxInside({}, ["qa"], everyones)).toMatchObject({ template: "lead", viewModel: { title: "The lead's" } });
  });
});

describe("usePageEditing — layouts inside containers (doc/ADR/0009-containers.md)", () => {
  it("shows the layout at a chain as the page, under its nested name, and edits it in place", () => {
    const { result, commit } = setup({ trees: treesWithBoxedCounter(), at: "custom-2" });
    expect(result.current.layoutPage).toBe("demo/custom-2");
    expect(result.current.cells.map((cell) => cell.key)).toEqual(["custom-1"]);
    act(() => result.current.startEditing());
    act(() => result.current.changeLayout(emptyList));
    expect(result.current.cells).toEqual([]);
    // The page's own layout is untouched: the op went into the box's template.
    expect(result.current.shownViewModels.pages?.["demo"]).toEqual(treesWithBoxedCounter().viewModels.pages["demo"]);
    expect(result.current.shownViewModels.widgets["custom"]).toMatchObject({
      "custom-2": { default: { title: "Boxed", content: emptyList } },
    });
    act(() => result.current.save());
    expect(commit).toHaveBeenCalledTimes(1);
  });

  it("with the overlay on, edits the layout inside a container as the USER's own copy — the container's setting for the user's own VIEW of the page — and shows it", () => {
    const { result, initialProps, commit } = setup({
      trees: treesWithBoxedCounter(),
      at: "custom-2",
      target: "user",
    });
    expect(result.current.cells.map((cell) => cell.key)).toEqual(["custom-1"]);
    act(() => result.current.startEditing());
    act(() => result.current.changeLayout(emptyList));
    expect(result.current.cells).toEqual([]);
    // The shared page is untouched: the prebuilt view became the user's own, which holds the box's layout.
    expect(result.current.shownViewModels).toBe(initialProps.trees.viewModels);
    expect(result.current.shownUserViewModels).toEqual({ pages: { demo: boxedOwn("my-own") } });
    expect(result.current.pageView).toBe("my-own");
    act(() => result.current.save());
    expect(commit).toHaveBeenCalledTimes(1);
  });

  it("resets a container to the original: the view's own layout inside it goes, and only then is there nothing to reset", () => {
    const trees = treesWithBoxedCounter();
    trees.userViewModels = { pages: { demo: boxedOwn("my-own") } };
    const { result } = setup({ trees, target: "user" });
    expect(result.current.ownLayoutCells).toEqual(["custom-2"]);
    act(() => result.current.startEditing());
    act(() => result.current.resetLayout("custom-2"));
    expect(result.current.pendingChanges).toBe(1);
    expect(result.current.ownLayoutCells).toEqual([]);
    // The user's view of the page stays; the box shows the shared layout again.
    const { viewCells: _held, ...kept } = boxedOwn("my-own");
    expect(result.current.shownUserViewModels).toEqual({ pages: { demo: kept } });
    // What was typed in a form before it is taken back after it.
    act(() => result.current.undo());
    act(() => result.current.selectCell("custom-2"));
    act(() => result.current.editingCell?.typed?.({ bindings: { inputs: {}, on: {} }, settings: {}, rewired: true }));
    act(() => result.current.resetLayout("custom-2"));
    expect(result.current.pendingChanges).toBe(2);
    act(() => result.current.undo());
    expect(result.current.pendingChanges).toBe(1);
    expect(result.current.ownLayoutCells).toEqual(["custom-2"]);
    // Nothing of the kind on the shared page: there the layout IS the original.
    const base = setup({ trees: treesWithBoxedCounter() });
    expect(base.result.current.ownLayoutCells).toEqual([]);
  });

  it("customises a widget inside a container under its chain key, and shows it so", () => {
    const { result } = setup({ trees: treesWithBoxedCounter(), at: "custom-2", target: "user" });
    act(() => result.current.startEditing());
    act(() => result.current.selectCell("custom-1"));
    const editing = result.current.editingCell;
    if (!editing) throw new Error("no cell selected");
    act(() => result.current.saveWidget(editing, { inputs: {}, on: {} }, { label: "Mine" }));
    expect(result.current.shownUserViewModels).toEqual({
      pages: { demo: { cells: { "custom-2/custom-1": { settings: { default: { label: "Mine" } } } } } },
    });
    const shown = result.current.plan.problem === undefined ? result.current.plan.cells[0]?.viewModel : undefined;
    expect(shown).toMatchObject({ label: "Mine" });
  });

  it("keeps the user's own layout inside a container when the container's own form is saved in their view", () => {
    const trees = treesWithBoxedCounter();
    trees.userViewModels = {
      pages: { demo: { cells: { "custom-2": { settings: { default: { content: emptyList } } } } } },
    };
    const { result } = setup({ trees, target: "user" });
    act(() => result.current.startEditing());
    act(() => result.current.selectCell("custom-2"));
    const editing = result.current.editingCell;
    if (!editing) throw new Error("no cell selected");
    act(() => result.current.saveWidget(editing, { inputs: {}, on: {} }, { title: "Mine" }));
    expect(result.current.shownUserViewModels?.pages?.["demo"]?.cells?.["custom-2"]).toEqual({
      settings: { default: { content: emptyList, title: "Mine" } },
    });
  });

  it("hides a cell of the user's own layout inside a container and keeps what they set for it under the chain key", () => {
    const trees = treesWithBoxedCounter();
    const cells = { "custom-2/custom-1": { settings: { default: { label: "Mine" } } } };
    trees.userViewModels = { pages: { demo: { cells } } };
    const { result } = setup({ trees, at: "custom-2", target: "user" });
    act(() => result.current.startEditing());
    act(() => result.current.removeCellById("custom-1"));
    expect(result.current.cells).toEqual([]);
    expect(result.current.shownUserViewModels).toEqual({ pages: { demo: boxedOwn("my-own", cells) } });
  });

  it("the user's commit under a container carries the user's copy and nothing else; a container's own form keeps its layout", () => {
    const { result, commit } = setup({ trees: treesWithBoxedCounter(), at: "custom-2", target: "user" });
    act(() => result.current.startEditing());
    act(() => result.current.changeLayout(emptyList));
    act(() => result.current.save());
    expect(commit.mock.calls[0]?.[0]).toEqual({ userViewModels: { pages: { demo: boxedOwn("my-own") } } });

    // On the shared page, saving the box's own form (no layout in it) keeps the layout the box holds.
    const base = setup({ trees: treesWithBoxedCounter() });
    act(() => base.result.current.startEditing());
    act(() => base.result.current.selectCell("custom-2"));
    const editing = base.result.current.editingCell;
    if (!editing) throw new Error("no cell selected");
    act(() => base.result.current.saveWidget(editing, { inputs: {}, on: {} }, { title: "Renamed" }));
    expect(base.result.current.shownViewModels.widgets["custom"]).toMatchObject({
      "custom-2": { default: { title: "Renamed", content: { engine: "list", cells: [cell()] } } },
    });
  });

  it("is a page without a template when the chain leads nowhere", () => {
    const { result } = setup({ trees: treesWithBoxedCounter(), at: "nobody" });
    expect(result.current.plan.problem).toMatch(/no template/);
    expect(result.current.engine).toBeUndefined();
  });

  it("removes a container with the templates of the cells inside it that nothing references any more", () => {
    const { result } = setup({ trees: treesWithBoxedCounter() });
    act(() => result.current.startEditing());
    act(() => result.current.removeCellById("custom-2"));
    expect(result.current.cells).toEqual([]);
    expect(result.current.shownViewModels.widgets["custom"]).toEqual({});
  });

  it("keeps an inner cell's template while a layout still references it", () => {
    const trees = treesWithBoxedCounter();
    // The counter sits in the box AND on the page.
    trees.viewModels.pages = {
      demo: {
        default: {
          engine: "list",
          cells: [cell({ id: "custom-2", widget: "box", model: "widgets.custom.custom-2" }), cell()],
        },
      },
    };
    const { result } = setup({ trees });
    act(() => result.current.startEditing());
    act(() => result.current.removeCellById("custom-2"));
    expect(Object.keys(result.current.shownViewModels.widgets["custom"] as object)).toEqual(["custom-1"]);
  });

  it("counts no change of a layout that is the saved one again, and makes no view of it", () => {
    const trees = treesWithCounter();
    const { result, commit } = setup({ target: "user", trees });
    act(() => result.current.startEditing());
    act(() => result.current.changeLayout(emptyList));
    expect(result.current.pendingChanges).toBe(1);
    act(() => result.current.changeLayout(trees.viewModels.pages["demo"]?.["default"]));
    expect(result.current.pendingChanges).toBe(0);
    let outcome;
    act(() => {
      outcome = result.current.save();
    });
    expect(outcome).toBe("unchanged");
    expect(commit).not.toHaveBeenCalled();
  });

  it("saves the reset of a container though the page's layout, moved before it, is the saved one again", () => {
    const trees = treesWithBoxedCounter();
    const page = trees.viewModels.pages["demo"]?.["default"];
    const content = { settings: { default: { content: emptyList } } };
    trees.userViewModels = { pages: { demo: { viewCells: { default: { "custom-2": content } } } } };
    const { result, commit } = setup({ target: "user", trees });
    act(() => result.current.startEditing());
    expect(result.current.ownLayoutCells).toEqual(["custom-2"]);
    act(() => result.current.changeLayout(emptyList));
    act(() => result.current.changeLayout(page));
    act(() => result.current.resetLayout("custom-2"));
    expect(result.current.pendingChanges).toBe(1);
    act(() => void result.current.save());
    expect(JSON.stringify(commit.mock.calls[0]?.[0])).not.toContain("viewCells");
    expect(JSON.stringify(commit.mock.calls[0]?.[0])).not.toContain("my-own");
  });

  it("wraps a cell in a container: a new container cell holding the cell on an empty layout of the same engine", () => {
    const { result } = setup();
    act(() => result.current.startEditing());
    act(() => result.current.wrapCell("custom-1", "box"));
    expect(result.current.pendingChanges).toBe(1);
    expect(result.current.cells.map((cell) => [cell.key, cell.widget])).toEqual([["custom-2", "box"]]);
    expect(result.current.shownViewModels.widgets["custom"]).toEqual({
      ...(treesWithCounter().viewModels.widgets["custom"] as Record<string, unknown>),
      "custom-2": { default: { content: { engine: "list", cells: [cell()] } } },
    });
  });

  it("wraps nothing in a widget that contains no layout, nor in a user's view", () => {
    const { result } = setup();
    act(() => result.current.startEditing());
    act(() => result.current.wrapCell("custom-1", "counter"));
    expect(result.current.pendingChanges).toBe(0);
    const user = setup({ target: "user" });
    act(() => user.result.current.startEditing());
    act(() => user.result.current.wrapCell("custom-1", "box"));
    expect(user.result.current.pendingChanges).toBe(0);
  });
});
