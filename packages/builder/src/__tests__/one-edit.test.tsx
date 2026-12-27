/**
 * ONE edit of a page and of every layout inside its widgets (doc/ADR/0009-containers.md): `usePageEditing`,
 * `usePageStructure` and `useLayoutNavigation` on one `at`, as a host composes them. Going in and out keeps the edit;
 * each layout is counted against itself as it is saved; Undo leads to where a change was made; a layout that is gone
 * leads up; and nobody may do more on two levels than on one.
 */
import { useState } from "react";
import { act, renderHook } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { z } from "zod";
import {
  getPath,
  NO_EVENTS,
  pageViewModelSchema,
  widgetBindingsSchema,
  type AnyWidgetDefinition,
} from "@wirework/schema";
import { DEFAULT_BUILDER_NAMING } from "../use-builder";
import type { Commit, EditableTrees } from "../use-commit";
import type { EditTarget } from "../page-edits";
import { useLayoutNavigation } from "../use-layout-navigation";
import { usePageEditing } from "../use-page-editing";
import { usePageStructure } from "../use-page-structure";
import type { SaveOutcome } from "../use-page-editing";
import { actions, box, cell, counter, enginesWith, gridEngine, listEngine, registryWith } from "./fixtures";

/** Tabs: a list of layouts, each with a label. */
const shelf: AnyWidgetDefinition = {
  type: "shelf",
  io: { inputs: {} },
  events: NO_EVENTS,
  viewModel: widgetBindingsSchema({ inputs: {} }, NO_EVENTS).extend({
    tabs: z.array(z.object({ label: z.string(), content: pageViewModelSchema.optional() })).default([]),
  }),
  contains: ["tabs"],
  component: () => null,
};

const placed = (id: string, widget = "counter") => cell({ id, widget, model: `widgets.team.${id}` });
const list = (...cells: ReturnType<typeof placed>[]) => ({ engine: "list", cells });
const count = (label: string) => ({
  default: { inputs: { value: "demo.count" }, on: { changed: [{ set: "demo.count" }] }, label },
});

/** The page: "Top", the box "Outer" with "Middle" and the box "Deep" with "Bottom" in it, and a shelf with two tabs. */
const nested = (): EditableTrees => ({
  viewModels: {
    pages: { demo: { default: list(placed("top"), placed("outer", "box"), placed("shelf", "shelf")) } },
    widgets: {
      team: {
        top: count("Top"),
        outer: { default: { title: "Outer", content: list(placed("middle"), placed("deep", "box")) } },
        middle: count("Middle"),
        deep: { default: { title: "Deep", content: list(placed("bottom")) } },
        bottom: count("Bottom"),
        shelf: {
          default: {
            tabs: [
              { label: "Runs", content: list(placed("run")) },
              { label: "", content: list() },
            ],
          },
        },
        run: count("Run"),
      },
    },
  },
  userViewModels: {},
});

interface HostProps {
  trees: EditableTrees;
  target: EditTarget;
  roles?: readonly string[];
  canEdit?: boolean;
  staysInside?: boolean;
}

const registry = registryWith(counter, box, shelf);
const engines = enginesWith(listEngine, gridEngine);
const noActions = actions();

function host(props: Partial<HostProps> = {}) {
  const commit = vi.fn<Commit>();
  const initialProps: HostProps = { trees: nested(), target: "user", ...props };
  const hook = renderHook(
    ({ canEdit = true, trees: given, ...asked }: HostProps) => {
      const [at, setAt] = useState<string | undefined>(undefined);
      // As in a store: what is saved is what is shown then, and what somebody else saves takes its place.
      const [stored, setStored] = useState({ given, trees: given });
      if (stored.given !== given) setStored({ given, trees: given });
      const editing = usePageEditing({
        commit: (change) => {
          const written = commit(change) !== false;
          if (written) setStored((current) => ({ ...current, trees: { ...current.trees, ...change } }));
          return written;
        },
        canEdit,
        registry,
        layoutEngines: engines,
        actions: noActions,
        page: "demo",
        naming: DEFAULT_BUILDER_NAMING,
        at,
        onAt: setAt,
        trees: stored.trees,
        ...asked,
      });
      const structure = usePageStructure(editing);
      const { startEditing } = editing;
      const layout = useLayoutNavigation({
        at,
        onAt: setAt,
        session: editing,
        structure,
        startEditing,
        target: editing.context.target,
        addsToPage: false,
      });
      return { at, editing, structure, layout };
    },
    { initialProps },
  );
  const now = () => hook.result.current;
  const begin = () => act(() => now().editing.startEditing());
  const into = (cellId: string, layoutPath = "content") => act(() => void now().layout.editLayout(cellId, layoutPath));
  const up = () => act(() => void now().layout.goUp());
  const change = (layout: object) => act(() => now().editing.changeLayout(layout));
  const save = () => {
    let outcome: SaveOutcome | undefined;
    act(() => {
      outcome = now().structure.save();
    });
    return outcome;
  };
  const given = (next: Partial<HostProps>) => hook.rerender({ ...initialProps, ...next });
  const waiting = () => now().structure.pendingChanges;
  const names = () => now().structure.place.changedIn.map(({ at }) => at ?? "the page");
  return { commit, now, begin, into, up, change, save, given, waiting, names };
}

const TARGETS: readonly [name: string, target: EditTarget][] = [
  ["for oneself", "user"],
  ["for everyone", "base"],
  ["for a role", { role: "qa" }],
];
const rolesOf = (target: EditTarget) => (typeof target === "object" ? [target.role] : []);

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
