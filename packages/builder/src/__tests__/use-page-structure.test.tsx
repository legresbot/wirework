/**
 * usePageStructure — "Customize" opens the edit session on the shown layout's JSON
 * (doc/ADR/0033-page-structure-as-text.md): the text follows the page until it is changed; a change is one unsaved
 * change more, kept by going back and committed by Save; a text the page cannot take says why and is never saved;
 * the session's end is the text's end. Where the change is written is the edit target's to say, and a user's own
 * view holds the page's cells and no other.
 */
import { act, renderHook } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { DEFAULT_BUILDER_NAMING } from "../use-builder";
import type { Commit, EditableTrees } from "../use-commit";
import type { EditTarget } from "../page-edits";
import { usePageEditing } from "../use-page-editing";
import { usePageStructure } from "../use-page-structure";
import { usePageViews } from "../use-page-views";
import type { TypedWidget } from "../use-widget-editor";
import {
  actions,
  box,
  cell,
  counter,
  dial,
  enginesWith,
  gridEngine,
  listEngine,
  registryWith,
  treesWithBoxedCounter,
  treesWithCounter,
} from "./fixtures";

/** The list engine as one that finds fault with an empty layout and with an id called "faulty". */
const strictEngine: typeof listEngine = {
  ...listEngine,
  validate: ({ cells }: { cells: readonly { id: string }[] }) => [
    ...(cells.length === 0 ? ["the list is empty"] : []),
    ...cells.filter(({ id }) => id === "faulty").map(({ id }) => `cell "${id}" has no place`),
  ],
};

interface Props {
  canEdit: boolean;
  target: EditTarget;
  trees: EditableTrees;
  at?: string | undefined;
  roles?: readonly string[] | undefined;
  engine?: typeof listEngine | undefined;
}

function setup(overrides: Partial<Props> = {}) {
  const commit = vi.fn<Commit>();
  const initialProps: Props = { canEdit: true, target: "base", trees: treesWithCounter(), ...overrides };
  const hook = renderHook(
    ({ engine = listEngine, ...props }: Props) => {
      const registry = registryWith(counter, dial, box);
      const layoutEngines = enginesWith(engine, gridEngine);
      const editing = usePageEditing({
        commit,
        registry,
        layoutEngines,
        actions: actions(),
        page: "demo",
        naming: DEFAULT_BUILDER_NAMING,
        ...props,
      });
      const structure = usePageStructure(editing);
      // As a host wires them: the views are given the view the session shows and the trees with the text's change.
      const views = usePageViews({
        commit,
        editLock: undefined,
        registry,
        layoutEngines,
        page: "demo",
        trees: props.trees,
        shownTrees: structure.shownTrees,
        target: props.target,
        roles: props.roles,
        shown: editing.pageView,
        cancelEditing: editing.cancel,
      });
      return { editing, structure, views };
    },
    { initialProps },
  );
  return { commit, initialProps, ...hook };
}

type Hook = ReturnType<typeof setup>;
/** The edit opened on the text, and the text changed to `value`. */
function editAs({ result }: Hook, value: unknown) {
  act(() => result.current.structure.edit());
  act(() => result.current.structure.change(typeof value === "string" ? value : JSON.stringify(value, null, 2)));
}

/** What the first commit wrote: the one tree that the edit's target writes. */
const committed = ({ commit }: Hook) => commit.mock.calls[0]?.[0] as EditableTrees | undefined;

const listOf = (...cells: unknown[]) => ({ engine: "list", cells });
const EMPTY = listOf();
/** The same said in one line. */
const spaced = (text: string) => JSON.stringify(JSON.parse(text));

describe("usePageStructure — the text", () => {
  it("opens the edit session on the shown layout as text, with nothing changed yet", () => {
    const { result } = setup();
    expect(result.current.structure.open).toBe(false);
    act(() => result.current.structure.edit());
    expect(result.current.editing.editing).toBe(true);
    expect(result.current.structure.open).toBe(true);
    expect(JSON.parse(result.current.structure.text)).toEqual(listOf(cell()));
    expect(result.current.structure.pendingChanges).toBe(0);
  });

  it("does not open without the permission — nor later, when it arrives", () => {
    const { result, rerender, initialProps } = setup({ canEdit: false });
    act(() => result.current.structure.edit());
    expect(result.current.structure.open).toBe(false);
    rerender({ ...initialProps, canEdit: true });
    act(() => result.current.editing.startEditing());
    expect(result.current.structure.open).toBe(false);
  });

  it("follows the page while nobody changed it", () => {
    const { result, rerender, initialProps } = setup();
    act(() => result.current.structure.edit());
    const { viewModels, userViewModels } = treesWithCounter();
    rerender({
      ...initialProps,
      trees: { viewModels: { ...viewModels, pages: { demo: { default: EMPTY } } }, userViewModels },
    });
    expect(JSON.parse(result.current.structure.text)).toEqual(EMPTY);
    expect(result.current.structure.pendingChanges).toBe(0);
  });

  it("is the text of the layout INSIDE a container when that is the one edited", () => {
    const { result } = setup({ trees: treesWithBoxedCounter(), at: "custom-2" });
    act(() => result.current.structure.edit());
    expect(JSON.parse(result.current.structure.text)).toEqual(listOf(cell()));
  });

  it("counts no change for a text that says the same in other spacing", () => {
    const hook = setup();
    editAs(hook, JSON.stringify(listOf(cell())));
    expect(hook.result.current.structure.pendingChanges).toBe(0);
    expect(hook.result.current.structure.problem).toBeUndefined();
  });
});

describe("usePageStructure — Save, back to the page, Discard", () => {
  it("commits the text on Save, and the edit ends", () => {
    const hook = setup();
    editAs(hook, EMPTY);
    expect(hook.result.current.structure.pendingChanges).toBe(1);
    let outcome;
    act(() => {
      outcome = hook.result.current.structure.save();
    });
    expect(outcome).toBe("committed");
    expect(hook.commit).toHaveBeenCalledTimes(1);
    expect(hook.commit.mock.calls[0]?.[0]).toMatchObject({ viewModels: { pages: { demo: { default: EMPTY } } } });
    expect(hook.result.current.structure.open).toBe(false);
  });

  it("goes back to the page with the text's change among the session's, and nothing committed", () => {
    const hook = setup();
    editAs(hook, EMPTY);
    act(() => hook.result.current.structure.goBack());
    expect(hook.result.current.structure.open).toBe(false);
    expect(hook.result.current.editing.editing).toBe(true);
    expect(hook.result.current.editing.cells).toEqual([]);
    expect(hook.result.current.structure.pendingChanges).toBe(1);
    expect(hook.commit).not.toHaveBeenCalled();
    // And from there to the text again: it says what the page now is.
    act(() => hook.result.current.structure.show());
    expect(JSON.parse(hook.result.current.structure.text)).toEqual(EMPTY);
    expect(hook.result.current.structure.pendingChanges).toBe(1);
  });

  it("goes back from an untouched text without a change", () => {
    const { result } = setup();
    act(() => result.current.structure.edit());
    act(() => result.current.structure.goBack());
    expect(result.current.structure.pendingChanges).toBe(0);
    expect(result.current.editing.editing).toBe(true);
  });

  it("drops the text with the session, however it ends: the next edit starts from the page", () => {
    const hook = setup();
    editAs(hook, EMPTY);
    act(() => hook.result.current.editing.cancel());
    expect(hook.result.current.structure.open).toBe(false);
    act(() => hook.result.current.structure.edit());
    expect(JSON.parse(hook.result.current.structure.text)).toEqual(listOf(cell()));
    expect(hook.commit).not.toHaveBeenCalled();
  });

  it("refuses to commit a text whose permission went away, and keeps it", () => {
    const hook = setup();
    editAs(hook, EMPTY);
    hook.rerender({ ...hook.initialProps, canEdit: false });
    let outcome;
    act(() => {
      outcome = hook.result.current.structure.save();
    });
    expect(outcome).toBe("refused");
    expect(hook.commit).not.toHaveBeenCalled();
    expect(hook.result.current.structure.open).toBe(true);
    expect(JSON.parse(hook.result.current.structure.text)).toEqual(EMPTY);
    expect(hook.result.current.structure.pendingChanges).toBe(1);
  });

  it("gives a copy of the shown view what the text changed", () => {
    const hook = setup();
    editAs(hook, EMPTY);
    expect(hook.result.current.structure.shownTrees.viewModels.pages["demo"]?.["default"]).toEqual(EMPTY);
  });

  it.each<[string, Partial<Props>, unknown]>([
    ["everyone", { target: "base" }, { viewModels: { pages: { demo: { "default-copy": EMPTY } } } }],
    [
      "the person",
      { target: "user" },
      { userViewModels: { pages: { demo: { templates: { "default-copy": EMPTY } } } } },
    ],
    [
      "a role",
      { target: { role: "qa" }, roles: ["qa"] },
      { viewModels: { roles: { qa: { pages: { demo: { templates: { "default-copy": EMPTY } } } } } } },
    ],
  ])("saves what the text changed as a new view, and shares it: for %s", (_who, props, saved) => {
    const hook = setup(props);
    editAs(hook, EMPTY);
    act(() => hook.result.current.views.openShare());
    expect(JSON.parse(hook.result.current.views.panel?.text ?? "")).toMatchObject({ template: EMPTY });
    act(() => hook.result.current.views.openSaveAs());
    act(() => hook.result.current.views.submit());
    expect(hook.commit).toHaveBeenCalledTimes(1);
    expect(hook.commit.mock.calls[0]?.[0]).toMatchObject(saved as object);
  });

  it("drops the text with its session also when the next session follows at once", () => {
    const hook = setup();
    editAs(hook, EMPTY);
    act(() => {
      hook.result.current.editing.cancel();
      hook.result.current.editing.startEditing();
    });
    expect(hook.result.current.editing.editing).toBe(true);
    expect(hook.result.current.structure.pendingChanges).toBe(0);
    expect(JSON.parse(hook.result.current.structure.text)).toEqual(listOf(cell()));
  });

  it("does not save over a page that was changed after the text was begun", () => {
    const hook = setup();
    editAs(hook, listOf(cell({ id: "renamed" })));
    const { viewModels, userViewModels } = treesWithCounter();
    const more = listOf(cell(), cell({ id: "custom-9" }));
    hook.rerender({
      ...hook.initialProps,
      trees: { viewModels: { ...viewModels, pages: { demo: { default: more } } }, userViewModels },
    });
    expect(hook.result.current.structure.problem).toEqual({ kind: "page-changed" });
    act(() => hook.result.current.structure.change(JSON.stringify(EMPTY)));
    expect(hook.result.current.structure.problem).toEqual({ kind: "page-changed" });
    let outcome;
    act(() => {
      outcome = hook.result.current.structure.save();
    });
    expect(outcome).toBe("invalid");
    expect(hook.commit).not.toHaveBeenCalled();
    // Without it, the next text starts from the page as it is now.
    act(() => hook.result.current.structure.goBack());
    act(() => hook.result.current.structure.show());
    expect(JSON.parse(hook.result.current.structure.text)).toEqual(more);
    expect(hook.result.current.structure.problem).toBeUndefined();
  });

  describe("with a widget's settings open on the page", () => {
    /** Three widgets, the first one's settings open, and the text shown over them. */
    const withForm = (value?: unknown, typed?: TypedWidget) => {
      const names = ["custom-1", "custom-2", "custom-3"];
      const template = { default: { on: { changed: [] } }, other: { on: { changed: [] } } };
      const hook = setup({
        trees: {
          viewModels: {
            pages: { demo: { default: listOf(...names.map(at)) } },
            widgets: { custom: Object.fromEntries(names.map((name) => [name, template])) },
          },
          userViewModels: {},
        },
      });
      act(() => hook.result.current.editing.startEditing());
      act(() => hook.result.current.editing.selectCell("custom-1"));
      if (typed !== undefined) act(() => hook.result.current.editing.editingCell?.typed?.(typed));
      act(() => hook.result.current.structure.show());
      if (value !== undefined) act(() => hook.result.current.structure.change(JSON.stringify(value, null, 2)));
      return hook;
    };
    const at = (id: string) => cell({ id, model: `widgets.custom.${id}` });
    const openOn = ({ result }: Hook) => result.current.editing.editingCell?.key;
    const bindings = { inputs: { value: "demo.count" }, on: { changed: [{ set: "demo.count" }] } };
    const words: TypedWidget = { bindings, settings: { label: "Typed" }, rewired: true };
    const wordsOf = (hook: Hook, id = "custom-1") =>
      (committed(hook)?.viewModels.widgets["custom"] as Record<string, unknown> | undefined)?.[id];

    it("regression: keeps them, unseen, whatever the text did to the rest of the page", () => {
      const hook = withForm();
      expect(openOn(hook)).toBe("custom-1");
      act(() => hook.result.current.structure.goBack());
      expect(openOn(hook)).toBe("custom-1");

      const moved = withForm(listOf(at("custom-2"), at("custom-1")));
      expect(moved.result.current.structure.formLost).toBeUndefined();
      act(() => moved.result.current.structure.goBack());
      expect(moved.result.current.editing.cells.map(({ key }) => key)).toEqual(["custom-2", "custom-1"]);
      expect(openOn(moved)).toBe("custom-1");
    });

    it("keeps them when a text the page cannot take is dropped", () => {
      const hook = withForm();
      act(() => hook.result.current.structure.change("{ not json"));
      expect(hook.result.current.structure.formLost).toBeUndefined();
      act(() => hook.result.current.structure.goBack());
      expect(openOn(hook)).toBe("custom-1");
    });

    it("regression: keeps what is typed there under the text, and Save takes it along with the text's change", () => {
      const hook = withForm(undefined, words);
      expect(openOn(hook)).toBe("custom-1");
      expect(hook.result.current.structure).toMatchObject({
        open: true,
        differs: false,
        pendingChanges: 1,
        settingsBeside: true,
      });
      act(() => hook.result.current.structure.change(JSON.stringify(listOf(at("custom-2"), at("custom-1")))));
      expect(hook.result.current.structure.pendingChanges).toBe(2);
      let outcome;
      act(() => {
        outcome = hook.result.current.structure.save();
      });
      expect(outcome).toBe("committed");
      expect(committed(hook)?.viewModels.pages["demo"]?.["default"]).toEqual(listOf(at("custom-2"), at("custom-1")));
      expect(wordsOf(hook)).toMatchObject({ default: { label: "Typed" } });
    });

    it("regression: Undo and Redo go over what is typed there and then in the text one by one, and lose neither", () => {
      const moved = listOf(at("custom-2"), at("custom-1"), at("custom-3"));
      const hook = withForm(undefined, words);
      // A change from here on: whatever names the widget beside the text says it.
      expect(hook.result.current.editing.cells[0]).toMatchObject({ viewModel: { label: "Typed" } });
      expect(hook.result.current.structure.pendingChanges).toBe(1);
      act(() => hook.result.current.structure.change(JSON.stringify(moved)));

      act(() => hook.result.current.structure.undo());
      act(() => hook.result.current.structure.undo());
      expect(hook.result.current.structure).toMatchObject({ pendingChanges: 0, canUndo: false });
      act(() => hook.result.current.structure.redo());
      expect(hook.result.current.structure).toMatchObject({ pendingChanges: 1, canRedo: true });
      act(() => hook.result.current.structure.redo());
      expect(hook.result.current.structure).toMatchObject({ pendingChanges: 2, canRedo: false });
      expect(JSON.parse(hook.result.current.structure.text)).toEqual(moved);
      act(() => void hook.result.current.structure.save());
      expect(committed(hook)?.viewModels.pages["demo"]?.["default"]).toEqual(moved);
      expect(wordsOf(hook)).toMatchObject({ default: { label: "Typed" } });
    });

    it.each<[string, (hook: Hook) => void]>([
      [
        "on the page, after the text was taken back",
        (hook) => {
          act(() => hook.result.current.structure.undo());
          act(() => hook.result.current.structure.goBack());
          act(() => hook.result.current.editing.editingCell?.typed?.(words));
          act(() => hook.result.current.structure.redo());
        },
      ],
      [
        "in a form that a host shows beside the text",
        (hook) => {
          act(() => hook.result.current.editing.editingCell?.typed?.(words));
          act(() => hook.result.current.structure.change(JSON.stringify(listOf(at("custom-3"), at("custom-1")))));
        },
      ],
    ])("regression: … nor when the widget's words are typed %s", (_where, type) => {
      const hook = withForm(listOf(at("custom-2"), at("custom-1")));
      type(hook);
      const { text } = hook.result.current.structure;
      expect(hook.result.current.structure).toMatchObject({ open: true, changed: true, pendingChanges: 2 });
      act(() => hook.result.current.structure.undo());
      act(() => hook.result.current.structure.undo());
      act(() => hook.result.current.structure.redo());
      act(() => hook.result.current.structure.redo());
      expect(hook.result.current.structure).toMatchObject({ text, changed: true, pendingChanges: 2 });
    });

    it("takes along what is typed beside the text for a widget that the text has left out by then", () => {
      const hook = withForm(listOf(at("custom-2"), at("custom-3")));
      act(() => hook.result.current.editing.editingCell?.typed?.(words));
      act(() => hook.result.current.structure.goBack());
      expect(openOn(hook)).toBeUndefined();
      expect(hook.result.current.structure.pendingChanges).toBe(2);
      act(() => hook.result.current.structure.undo());
      expect(hook.result.current.editing.cells[0]).toMatchObject({ key: "custom-1", viewModel: { label: "Typed" } });
    });

    it("keeps what is typed for a widget that the saved layout only leaves out, though the text is that layout again", () => {
      const left = listOf(at("custom-2"), at("custom-3"));
      const { viewModels } = withForm().initialProps.trees;
      const own = { pages: { demo: { view: "my-own", templates: { "my-own": left } } } };
      const hook = setup({ target: "user", trees: { viewModels, userViewModels: own } });
      act(() => hook.result.current.editing.startEditing());
      act(() => hook.result.current.editing.restoreCell("custom-1"));
      act(() => hook.result.current.editing.selectCell("custom-1"));
      act(() => hook.result.current.structure.show());
      act(() => hook.result.current.structure.change(spaced(hook.result.current.structure.savedText)));
      act(() => hook.result.current.editing.editingCell?.typed?.(words));
      expect(hook.result.current.structure).toMatchObject({ pendingChanges: 1, settingsBeside: true });
      act(() => void hook.result.current.structure.save());
      expect(committed(hook)?.userViewModels.pages?.["demo"]).toEqual({
        ...own.pages.demo,
        cells: { "custom-1": { settings: { default: { label: "Typed" } } } },
      });
    });

    it("regression: Save leads to a form under the text that is not finished — with the text's change, which waits with it", () => {
      const hook = withForm(listOf(at("custom-2"), at("custom-1")), "unfinished");
      let outcome;
      act(() => {
        outcome = hook.result.current.structure.save();
      });
      expect(outcome).toBe("invalid");
      expect(hook.commit).not.toHaveBeenCalled();
      expect(hook.result.current.structure.open).toBe(false);
      expect(hook.result.current.editing.editingCell).toMatchObject({ key: "custom-1", asked: {} });
      expect(hook.result.current.editing.cells.map(({ key }) => key)).toEqual(["custom-2", "custom-1"]);
      expect(hook.result.current.structure.pendingChanges).toBe(2);
    });

    it("takes along what is typed for a widget the text leaves out, as the change before the text's: Undo brings both back", () => {
      const hook = withForm(listOf(at("custom-2"), at("custom-3")), words);
      // Nothing is lost, so nothing is asked.
      expect(hook.result.current.structure.formLost).toBeUndefined();
      act(() => hook.result.current.structure.goBack());
      expect(openOn(hook)).toBeUndefined();
      expect(hook.result.current.structure.pendingChanges).toBe(2);
      act(() => hook.result.current.structure.undo());
      expect(hook.result.current.editing.cells[0]).toMatchObject({ key: "custom-1", viewModel: { label: "Typed" } });
      act(() => hook.result.current.structure.undo());
      expect(hook.result.current.editing.cells[0]).not.toMatchObject({ viewModel: { label: "Typed" } });
    });

    it("saves the text without a form that is not finished, when the widget is gone with the text", () => {
      const hook = withForm(listOf(at("custom-2"), at("custom-3")), "unfinished");
      expect(hook.result.current.structure.formLost).toBe("custom-1");
      act(() => void hook.result.current.structure.save());
      expect(committed(hook)?.viewModels.pages["demo"]?.["default"]).toEqual(listOf(at("custom-2"), at("custom-3")));
      expect(wordsOf(hook)).toBeUndefined();
    });

    it.each<[string, unknown]>([
      ["leaves the widget out", listOf(at("custom-2"), at("custom-3"))],
      ["gives it another template", listOf({ ...at("custom-1"), template: "other" }, at("custom-2"), at("custom-3"))],
    ])("closes them when the text %s, and says so before what is not finished is lost", (_what, value) => {
      const untouched = withForm(value);
      expect(untouched.result.current.structure.formLost).toBeUndefined();
      act(() => untouched.result.current.structure.goBack());
      expect(openOn(untouched)).toBeUndefined();

      const hook = withForm(value, "unfinished");
      expect(hook.result.current.structure.problem).toBeUndefined();
      expect(hook.result.current.structure.formLost).toBe("custom-1");
      act(() => hook.result.current.structure.goBack());
      expect(openOn(hook)).toBeUndefined();
      // The widget is back, and nobody asked for its settings again.
      act(() => hook.result.current.structure.show());
      act(() => hook.result.current.structure.change(hook.result.current.structure.savedText));
      act(() => hook.result.current.structure.goBack());
      expect(hook.result.current.editing.cells.map(({ key }) => key)).toContain("custom-1");
      expect(openOn(hook)).toBeUndefined();
    });

    it("closes them when the saved layout is back and never had the widget: a card this edit put around another", () => {
      const hook = setup();
      act(() => hook.result.current.editing.startEditing());
      act(() => hook.result.current.editing.wrapCell("custom-1", "box"));
      const card = hook.result.current.editing.cells[0]?.key ?? "";
      act(() => hook.result.current.editing.selectCell(card));
      expect(openOn(hook)).toBe(card);
      act(() => hook.result.current.editing.editingCell?.typed?.("unfinished"));
      act(() => hook.result.current.structure.show());
      act(() => hook.result.current.structure.change(hook.result.current.structure.savedText));
      expect(hook.result.current.structure.formLost).toBe(card);
      act(() => hook.result.current.structure.goBack());
      expect(openOn(hook)).toBeUndefined();
      expect(hook.result.current.structure.pendingChanges).toBe(0);
    });

    it.each<[string, (text: string) => string]>([
      ["to the letter", (text) => text],
      ["in other spacing", spaced],
    ])("saves nothing that is typed for a card this edit made, once the saved layout is back %s", (_how, written) => {
      const hook = setup();
      act(() => hook.result.current.editing.startEditing());
      act(() => hook.result.current.editing.wrapCell("custom-1", "box"));
      act(() => hook.result.current.editing.selectCell(hook.result.current.editing.cells[0]?.key ?? ""));
      act(() => hook.result.current.editing.editingCell?.typed?.(words));
      act(() => hook.result.current.structure.show());
      act(() => hook.result.current.structure.change(written(hook.result.current.structure.savedText)));
      expect(hook.result.current.structure.pendingChanges).toBe(0);
      let outcome;
      act(() => {
        outcome = hook.result.current.structure.save();
      });
      expect(outcome).toBe("unchanged");
      expect(hook.commit).not.toHaveBeenCalled();
    });
  });

  it("takes the builder's own templates along with a cell the text leaves out", () => {
    const hook = setup();
    editAs(hook, EMPTY);
    act(() => void hook.result.current.structure.save());
    expect(hook.commit.mock.calls[0]?.[0]).toMatchObject({ viewModels: { widgets: { custom: {} } } });
    expect(JSON.stringify(hook.commit.mock.calls[0]?.[0])).not.toContain("custom-1");
  });
});

describe("usePageStructure — the saved text, which a changed one is compared with", () => {
  const saved = (hook: Hook): unknown => JSON.parse(hook.result.current.structure.savedText);

  it("is the text itself while nothing changed", () => {
    const { result } = setup();
    act(() => result.current.structure.edit());
    expect(result.current.structure.savedText).toBe(result.current.structure.text);
  });

  it("stays what was saved, whatever the edit changed in the text or on the page before it", () => {
    const hook = setup();
    editAs(hook, EMPTY);
    expect(saved(hook)).toEqual(listOf(cell()));
    // On the page, and to the text again: the text is what the page is by now, and the saved one is not.
    act(() => hook.result.current.structure.goBack());
    act(() => hook.result.current.structure.show());
    expect(JSON.parse(hook.result.current.structure.text)).toEqual(EMPTY);
    expect(saved(hook)).toEqual(listOf(cell()));
  });

  it("holds what was dragged on the page against the saved layout too", () => {
    const hook = setup();
    act(() => hook.result.current.editing.startEditing());
    act(() => hook.result.current.editing.removeCellById("custom-1"));
    act(() => hook.result.current.structure.show());
    expect(JSON.parse(hook.result.current.structure.text)).toEqual(EMPTY);
    expect(saved(hook)).toEqual(listOf(cell()));
  });

  it("is the layout saved last: the page's after a Save, and somebody else's while the edit is open", () => {
    const hook = setup();
    editAs(hook, EMPTY);
    act(() => hook.result.current.structure.goBack());
    const { viewModels, userViewModels } = treesWithCounter();
    const theirs = listOf(cell(), cell({ id: "custom-9" }));
    hook.rerender({
      ...hook.initialProps,
      trees: { viewModels: { ...viewModels, pages: { demo: { default: theirs } } }, userViewModels },
    });
    act(() => hook.result.current.structure.show());
    expect(saved(hook)).toEqual(theirs);

    const own = setup();
    editAs(own, EMPTY);
    act(() => void own.result.current.structure.save());
    own.rerender({ ...own.initialProps, trees: { ...own.initialProps.trees, ...committed(own) } });
    act(() => own.result.current.structure.edit());
    expect(own.result.current.structure.savedText).toBe(own.result.current.structure.text);
    expect(saved(own)).toEqual(EMPTY);
  });

  it("is the page's shared layout for a person whose own view this edit is about to make", () => {
    const hook = setup({ target: "user" });
    act(() => hook.result.current.editing.startEditing());
    act(() => hook.result.current.editing.removeCellById("custom-1"));
    act(() => hook.result.current.structure.show());
    expect(JSON.parse(hook.result.current.structure.text)).toEqual(EMPTY);
    expect(saved(hook)).toEqual(listOf(cell()));
  });

  it("is the layout INSIDE a container when that is the one edited", () => {
    const hook = setup({ trees: treesWithBoxedCounter(), at: "custom-2" });
    editAs(hook, EMPTY);
    act(() => hook.result.current.structure.goBack());
    act(() => hook.result.current.structure.show());
    expect(JSON.parse(hook.result.current.structure.text)).toEqual(EMPTY);
    expect(saved(hook)).toEqual(listOf(cell()));
  });
});

describe("usePageStructure — a text that is the saved layout again", () => {
  const two = listOf(cell(), cell({ id: "custom-9", model: "widgets.custom.custom-9" }));
  const template = { default: { inputs: { value: "demo.count" }, on: { changed: [{ set: "demo.count" }] } } };
  /** A page of two widgets, each over a template a builder made for it. */
  const treesWithTwo = (): EditableTrees => ({
    viewModels: {
      pages: { demo: { default: two } },
      widgets: { custom: { "custom-1": template, "custom-9": template } },
    },
    userViewModels: {},
  });
  const rewired = { inputs: { value: "demo.other" }, on: { changed: [{ set: "demo.other" }] } };
  /** The widget editor's form taken into the edit: what the widget reads, and its settings. */
  const giveSettings = (hook: Hook, settings: Record<string, unknown>) => {
    act(() => hook.result.current.editing.selectCell("custom-1"));
    const { editingCell } = hook.result.current.editing;
    if (editingCell === undefined) throw new Error("no cell selected");
    act(() => hook.result.current.editing.saveWidget(editingCell, rewired, settings));
  };
  /** A widget taken out on the page, and then in the text every group of lines put back — or the whole written anew. */
  const removedAndPutBack = (props: Partial<Props> = {}, written = (text: string) => text) => {
    const hook = setup(props);
    act(() => hook.result.current.structure.edit());
    act(() => hook.result.current.structure.goBack());
    act(() => hook.result.current.editing.removeCellById("custom-1"));
    act(() => hook.result.current.structure.show());
    act(() => hook.result.current.structure.change(written(hook.result.current.structure.savedText)));
    return hook;
  };

  it.each<[string, Partial<Props>]>([
    ["everyone", { target: "base" }],
    ["the person", { target: "user" }],
    ["a role", { target: { role: "qa" }, roles: ["qa"] }],
  ])(
    "regression: is no change, whatever was done on the page before — nothing to discard, nothing saved: for %s",
    (_who, props) => {
      const hook = removedAndPutBack(props);
      expect(hook.result.current.structure.differs).toBe(false);
      expect(hook.result.current.structure.pendingChanges).toBe(0);
      expect(hook.result.current.structure.problem).toBeUndefined();
      let outcome;
      act(() => {
        outcome = hook.result.current.structure.save();
      });
      expect(outcome).toBe("unchanged");
      expect(hook.commit).not.toHaveBeenCalled();
      expect(hook.result.current.editing.editing).toBe(false);
    },
  );

  it.each<[string, Partial<Props>]>([
    ["everyone", { target: "base" }],
    ["the person", { target: "user" }],
  ])("regression: is no change in other spacing either, and a copy of nothing is not saved: for %s", (_who, props) => {
    const hook = removedAndPutBack(props, spaced);
    const saved = JSON.parse(hook.result.current.structure.savedText) as Record<string, unknown>;
    // A word the layout would lose is no spacing: it is told.
    act(() => hook.result.current.structure.change(JSON.stringify({ ...saved, cels: [] })));
    expect(hook.result.current.structure.problem).toEqual({ kind: "unknown-key", key: "cels" });
    expect(hook.result.current.structure.pendingChanges).toBe(2);

    act(() => hook.result.current.structure.change(JSON.stringify(saved)));
    expect(hook.result.current.structure.problem).toBeUndefined();
    expect(hook.result.current.structure.pendingChanges).toBe(0);
    let outcome;
    act(() => {
      outcome = hook.result.current.structure.save();
    });
    expect(outcome).toBe("unchanged");
    expect(hook.commit).not.toHaveBeenCalled();
  });

  it("regression: takes along the settings of a card that this edit made: nothing is left of it, and nothing is saved", () => {
    const madeAndGone = () => {
      const hook = setup();
      act(() => hook.result.current.editing.startEditing());
      act(() => hook.result.current.editing.wrapCell("custom-1", "box"));
      const card = hook.result.current.editing.cells[0]?.key ?? "";
      act(() => hook.result.current.editing.selectCell(card));
      const { editingCell } = hook.result.current.editing;
      if (editingCell === undefined) throw new Error("no cell selected");
      act(() => hook.result.current.editing.saveWidget(editingCell, { inputs: {}, on: {} }, { title: "A card" }));
      expect(hook.result.current.structure.pendingChanges).toBe(2);
      act(() => hook.result.current.structure.show());
      act(() => hook.result.current.structure.change(hook.result.current.structure.savedText));
      expect(hook.result.current.structure.pendingChanges).toBe(0);
      return hook;
    };
    const fromText = madeAndGone();
    act(() => void fromText.result.current.structure.save());
    expect(fromText.commit).not.toHaveBeenCalled();

    const fromPage = madeAndGone();
    act(() => fromPage.result.current.structure.goBack());
    expect(fromPage.result.current.structure.pendingChanges).toBe(0);
    // … nor with the next change.
    act(() => fromPage.result.current.editing.removeCellById("custom-1"));
    expect(fromPage.result.current.structure.pendingChanges).toBe(1);
    act(() => void fromPage.result.current.structure.save());
    expect(JSON.stringify(committed(fromPage))).not.toContain("A card");
  });

  it("takes the page back to what is saved, and a change after that is the only one", () => {
    const hook = removedAndPutBack();
    act(() => hook.result.current.structure.goBack());
    expect(hook.result.current.editing.cells.map(({ key }) => key)).toEqual(["custom-1"]);
    expect(hook.result.current.editing.cells[0]?.problem).toBeUndefined();
    expect(hook.result.current.structure.pendingChanges).toBe(0);
    act(() => hook.result.current.editing.removeCellById("custom-1"));
    expect(hook.result.current.structure.pendingChanges).toBe(1);
  });

  it("regression: is the page's at once, so what stands beside the text goes on; Undo takes it out again", () => {
    const hook = removedAndPutBack({ target: "user" });
    const { structure, editing } = hook.result.current;
    expect(structure).toMatchObject({ open: true, changed: false, canUndo: true });
    expect(editing.hiddenCells).toEqual([]);
    act(() => hook.result.current.structure.undo());
    expect(hook.result.current.editing.hiddenCells.map(({ id }) => id)).toEqual(["custom-1"]);
    expect(hook.result.current.structure.pendingChanges).toBe(1);
    expect(hook.result.current.structure.differs).toBe(true);
    act(() => hook.result.current.structure.redo());
    expect(hook.result.current.structure.differs).toBe(false);
  });

  it("is still the text it was before the last Undo, which the editor can bring back", () => {
    const hook = removedAndPutBack();
    act(() => hook.result.current.structure.change(JSON.stringify(EMPTY, null, 2)));
    expect(hook.result.current.structure.differs).toBe(true);
    expect(hook.result.current.structure.pendingChanges).toBe(1);
  });

  it("leaves what the edit changed beside the layout: a widget's own settings are a change still, and are saved", () => {
    const hook = setup({ target: "user" });
    act(() => hook.result.current.structure.edit());
    act(() => hook.result.current.structure.goBack());
    giveSettings(hook, { label: "Mine" });
    act(() => hook.result.current.editing.changeLayout(EMPTY));
    act(() => hook.result.current.structure.show());
    act(() => hook.result.current.structure.change(hook.result.current.structure.savedText));
    expect(hook.result.current.structure.pendingChanges).toBe(1);
    act(() => void hook.result.current.structure.save());
    // The settings alone: no view of the person's own that is the shared one over again.
    expect(committed(hook)?.userViewModels).toEqual({
      pages: { demo: { cells: { "custom-1": { settings: { default: { label: "Mine" } } } } } },
    });
  });

  it("leaves what a widget reads, changed in the same edit, to be saved — though the widget was taken out after that", () => {
    const hook = setup();
    act(() => hook.result.current.editing.startEditing());
    giveSettings(hook, { label: "Total" });
    act(() => hook.result.current.editing.removeCellById("custom-1"));
    act(() => hook.result.current.structure.show());
    act(() => hook.result.current.structure.change(hook.result.current.structure.savedText));
    expect(hook.result.current.structure.pendingChanges).toBe(1);
    act(() => hook.result.current.structure.goBack());
    expect(hook.result.current.structure.pendingChanges).toBe(1);
    act(() => void hook.result.current.structure.save());
    expect(committed(hook)?.viewModels).toEqual({
      pages: { demo: { default: listOf(cell()) } },
      widgets: { custom: { "custom-1": { default: { ...rewired, label: "Total" } } } },
    });
  });

  it("is no change though somebody else saved the page meanwhile, and it is their layout that is met", () => {
    const hook = setup();
    act(() => hook.result.current.structure.edit());
    act(() => hook.result.current.structure.goBack());
    act(() => hook.result.current.editing.removeCellById("custom-1"));
    act(() => hook.result.current.structure.show());
    act(() => hook.result.current.structure.change("{ not json"));
    hook.rerender({ ...hook.initialProps, trees: treesWithTwo() });
    expect(hook.result.current.structure.problem).toEqual({ kind: "page-changed" });
    act(() => hook.result.current.structure.change(hook.result.current.structure.savedText));
    expect(hook.result.current.structure.problem).toBeUndefined();
    expect(hook.result.current.structure.pendingChanges).toBe(0);
  });

  it("gives a copy of the shown view the layout as it is saved", () => {
    const hook = removedAndPutBack();
    const { viewModels } = hook.result.current.structure.shownTrees;
    expect(viewModels.pages["demo"]?.["default"]).toEqual(listOf(cell()));
    expect(viewModels.widgets["custom"]).toHaveProperty("custom-1");
  });

  it("regression: brings a widget taken out on the page back whole, though another change stays", () => {
    const hook = setup({ trees: treesWithTwo() });
    act(() => hook.result.current.editing.startEditing());
    act(() => hook.result.current.editing.removeCellById("custom-1"));
    act(() => hook.result.current.editing.removeCellById("custom-9"));
    act(() => hook.result.current.structure.show());
    act(() => hook.result.current.structure.change(JSON.stringify(listOf(cell()), null, 2)));
    expect(hook.result.current.structure.problem).toBeUndefined();
    act(() => void hook.result.current.structure.save());
    expect(committed(hook)?.viewModels.widgets).toEqual({ custom: { "custom-1": template } });
  });

  it.each([
    ["saved before", { cells: { "custom-1": { settings: { default: { label: "Mine" } } } } }],
    ["given in the same edit", undefined],
  ])("regression: brings a widget back with the settings a person had given it, %s", (_when, demo) => {
    const { viewModels } = treesWithTwo();
    const userViewModels = demo === undefined ? {} : { pages: { demo } };
    const hook = setup({ target: "user", trees: { viewModels, userViewModels } });
    act(() => hook.result.current.editing.startEditing());
    if (demo === undefined) giveSettings(hook, { label: "Mine" });
    act(() => hook.result.current.editing.removeCellById("custom-1"));
    act(() => hook.result.current.editing.removeCellById("custom-9"));
    act(() => hook.result.current.structure.show());
    act(() => hook.result.current.structure.change(JSON.stringify(listOf(cell()), null, 2)));
    act(() => hook.result.current.structure.goBack());
    expect(hook.result.current.editing.cells.map(({ key, viewModel }) => [key, viewModel])).toEqual([
      ["custom-1", expect.objectContaining({ label: "Mine" })],
    ]);
  });
});

describe("usePageStructure — the text side by side with the saved one", () => {
  const edited = () => {
    const hook = setup();
    act(() => hook.result.current.structure.edit());
    act(() => hook.result.current.structure.change("{ not json"));
    act(() => hook.result.current.structure.compare());
    return hook;
  };
  const comparing = (hook: Hook) => hook.result.current.structure.comparing;

  it("says whether there is a difference to compare — other spacing is one, to the eye", () => {
    const { result } = setup();
    act(() => result.current.structure.edit());
    expect(result.current.structure.differs).toBe(false);
    act(() => result.current.structure.change(`${result.current.structure.text}\n`));
    expect(result.current.structure.differs).toBe(true);
    act(() => result.current.structure.change(result.current.structure.savedText));
    expect(result.current.structure.differs).toBe(false);
  });

  it("is open from when it is asked for until it is closed, whatever becomes of the text", () => {
    const hook = setup();
    act(() => hook.result.current.structure.edit());
    expect(comparing(hook)).toBe(false);
    act(() => hook.result.current.structure.compare());
    expect(comparing(hook)).toBe(true);
    act(() => hook.result.current.structure.change("{ not json"));
    expect(comparing(hook)).toBe(true);
    act(() => hook.result.current.structure.stopComparing());
    expect(comparing(hook)).toBe(false);
    expect(hook.result.current.structure.text).toBe("{ not json");
  });

  it("is over when the page is shown, and when the session ends: the text does not come back with it", () => {
    const hook = edited();
    act(() => hook.result.current.structure.goBack());
    act(() => hook.result.current.structure.show());
    expect(comparing(hook)).toBe(false);

    const other = edited();
    act(() => other.result.current.editing.cancel());
    act(() => other.result.current.structure.edit());
    expect(comparing(other)).toBe(false);
  });
});

describe("usePageStructure — a text the page cannot take", () => {
  it.each([
    ["no JSON", "{ nope", "not-json"],
    ["a layout its engine refuses", { engine: "list", cells: "nope" }, "invalid-layout"],
    ["an engine nobody registered", { engine: "nowhere", cells: [] }, "invalid-layout"],
    ["another engine than the page's", { engine: "grid", cells: [] }, "other-engine"],
    ["a widget nobody registered", listOf(cell({ widget: "nothing" })), "broken-cell"],
    ["a template that is not there", listOf(cell({ model: "widgets.nowhere" })), "broken-cell"],
    ["a cell id twice", listOf(cell(), cell()), "broken-cell"],
    ["a word the layout has no place for", { ...listOf(cell()), gapp: 3 }, "unknown-key"],
  ])("says why, and saves nothing: %s", (_what, text, kind) => {
    const hook = setup();
    editAs(hook, text);
    expect(hook.result.current.structure.problem?.kind).toBe(kind);
    // It is unsaved work all the same: leaving asks first.
    expect(hook.result.current.structure.pendingChanges).toBe(1);
    let outcome;
    act(() => {
      outcome = hook.result.current.structure.save();
    });
    expect(outcome).toBe("invalid");
    expect(hook.commit).not.toHaveBeenCalled();
    expect(hook.result.current.structure.open).toBe(true);
  });

  it("names the word that would be lost by where it stands", () => {
    const hook = setup();
    editAs(hook, listOf(cell(), { ...cell({ id: "two" }), class: "w-1/2" }));
    expect(hook.result.current.structure.problem).toEqual({ kind: "unknown-key", key: "cells[1].class" });
  });

  it("refuses what the layout's engine finds fault with — and lets a fault that was there before stay", () => {
    const hook = setup({ engine: strictEngine });
    editAs(hook, EMPTY);
    expect(hook.result.current.structure.problem).toEqual({ kind: "invalid-layout", detail: "the list is empty" });

    const { viewModels, userViewModels } = treesWithCounter();
    const faulty = cell({ id: "faulty" });
    const trees = {
      viewModels: { ...viewModels, pages: { demo: { default: listOf(cell(), faulty) } } },
      userViewModels,
    };
    const before = setup({ engine: strictEngine, trees });
    editAs(before, listOf(faulty));
    expect(before.result.current.structure.problem).toBeUndefined();
    expect(before.result.current.structure.pendingChanges).toBe(1);
  });

  it("goes back without it", () => {
    const hook = setup();
    editAs(hook, "{ nope");
    act(() => hook.result.current.structure.goBack());
    expect(hook.result.current.structure.open).toBe(false);
    expect(hook.result.current.structure.pendingChanges).toBe(0);
    expect(hook.result.current.editing.cells).toHaveLength(1);
  });

  it("lets a cell that was broken before stay as it is", () => {
    const { viewModels, userViewModels } = treesWithCounter();
    const gone = cell({ id: "gone", widget: "nothing" });
    const trees = {
      viewModels: { ...viewModels, pages: { demo: { default: listOf(cell(), gone) } } },
      userViewModels,
    };
    const hook = setup({ trees });
    editAs(hook, listOf(gone));
    expect(hook.result.current.structure.problem).toBeUndefined();
    expect(hook.result.current.structure.pendingChanges).toBe(1);
  });
});

describe("usePageStructure — Undo and Redo", () => {
  const ONE = listOf(cell({ id: "one" }));
  /** A change on the page, then the text shown and changed to `value`. */
  const changeThenType = (hook: Hook, value: unknown) => {
    act(() => hook.result.current.structure.edit());
    act(() => hook.result.current.editing.changeLayout(ONE));
    act(() => hook.result.current.structure.change(typeof value === "string" ? value : JSON.stringify(value)));
  };
  const text = ({ result }: Hook): unknown => JSON.parse(result.current.structure.text);

  it.each([
    ["changed", EMPTY],
    ["broken", "{ nope"],
  ])("takes back the text first, the newest change, when it is %s — and then the changes before it", (_how, value) => {
    const hook = setup();
    changeThenType(hook, value);
    expect(hook.result.current.structure).toMatchObject({ changed: true, canUndo: true, canRedo: false });
    act(() => hook.result.current.structure.undo());
    expect(text(hook)).toEqual(ONE);
    expect(hook.result.current.structure).toMatchObject({ changed: false, problem: undefined, pendingChanges: 1 });
    act(() => hook.result.current.structure.undo());
    expect(text(hook)).toEqual(listOf(cell()));
    expect(hook.result.current.structure).toMatchObject({ pendingChanges: 0, canUndo: false });
  });

  it("brings them back in the order they were made: the page's change, then the typed text to the letter", () => {
    const hook = setup();
    changeThenType(hook, "{ nope");
    act(() => hook.result.current.structure.undo());
    act(() => hook.result.current.structure.undo());
    act(() => hook.result.current.structure.redo());
    expect(text(hook)).toEqual(ONE);
    act(() => hook.result.current.structure.redo());
    expect(hook.result.current.structure.text).toBe("{ nope");
    expect(hook.result.current.structure.canRedo).toBe(false);
  });

  it("lets a text that was taken back go once something else is changed", () => {
    const hook = setup();
    editAs(hook, "{ nope");
    act(() => hook.result.current.structure.undo());
    expect(hook.result.current.structure.canRedo).toBe(true);
    act(() => hook.result.current.editing.changeLayout(ONE));
    expect(hook.result.current.structure.canRedo).toBe(false);
    act(() => hook.result.current.structure.undo());
    expect(hook.result.current.structure.canRedo).toBe(true);
    act(() => hook.result.current.structure.redo());
    expect(text(hook)).toEqual(ONE);
  });

  it("lets a text that was taken back go once a widget has other words, though the layout is the same", () => {
    const hook = setup();
    editAs(hook, "{ nope");
    act(() => hook.result.current.structure.undo());
    act(() => hook.result.current.structure.goBack());
    act(() => hook.result.current.editing.selectCell("custom-1"));
    const { editingCell } = hook.result.current.editing;
    if (editingCell === undefined) throw new Error("no cell selected");
    const bindings = { inputs: { value: "demo.count" }, on: { changed: [{ set: "demo.count" }] } };
    act(() => hook.result.current.editing.saveWidget(editingCell, bindings, { label: "Later" }));
    expect(hook.result.current.structure.canRedo).toBe(false);
    act(() => hook.result.current.structure.undo());
    act(() => hook.result.current.structure.redo());
    expect(hook.result.current.structure).toMatchObject({ changed: false, canRedo: false, pendingChanges: 1 });
  });

  it("lets what was taken back go once the text is typed in", () => {
    const hook = setup();
    act(() => hook.result.current.structure.edit());
    act(() => hook.result.current.editing.changeLayout(ONE));
    act(() => hook.result.current.structure.undo());
    act(() => hook.result.current.structure.change(JSON.stringify(EMPTY)));
    act(() => hook.result.current.structure.undo());
    act(() => hook.result.current.structure.redo());
    expect(text(hook)).toEqual(EMPTY);
    expect(hook.result.current.structure).toMatchObject({ pendingChanges: 1, canRedo: false });
  });

  it("takes a text back that was already taken to the page, as one change", () => {
    const hook = setup();
    editAs(hook, EMPTY);
    act(() => hook.result.current.structure.goBack());
    expect(hook.result.current.editing.cells).toEqual([]);
    act(() => hook.result.current.structure.undo());
    expect(hook.result.current.editing.cells).toHaveLength(1);
    expect(hook.result.current.structure.pendingChanges).toBe(0);
  });
});

describe("usePageStructure — where the text's change goes", () => {
  it("with the user's target, into a view of their own; the shared page stays as it was", () => {
    const hook = setup({ target: "user" });
    editAs(hook, EMPTY);
    act(() => void hook.result.current.structure.save());
    // The person's own tree and nothing else is handed over.
    expect(hook.commit.mock.calls[0]?.[0]).toEqual({
      userViewModels: { pages: { demo: { view: "my-own", templates: { "my-own": EMPTY } } } },
    });
  });

  it("with a role's target, into the role's own view", () => {
    const hook = setup({ target: { role: "admin" } });
    editAs(hook, EMPTY);
    act(() => void hook.result.current.structure.save());
    expect(hook.commit.mock.calls[0]?.[0]).toMatchObject({
      viewModels: {
        pages: { demo: { default: listOf(cell()) } },
        roles: { admin: { pages: { demo: { view: "admin", templates: { admin: EMPTY } } } } },
      },
    });
  });

  // doc/ADR/0019-security.md, finding 1: a template written to SHOW a value must not become one that WRITES it.
  it("keeps a user's own view to the page's cells: another widget over a template of the page is refused", () => {
    const own = setup({ target: "user" });
    editAs(own, listOf(cell({ widget: "dial" })));
    expect(own.result.current.structure.problem).toEqual({ kind: "foreign-cell", cell: "custom-1" });
  });

  it("lets a user put back a cell of the page that a view of theirs left out", () => {
    const trees = treesWithCounter();
    const without: EditableTrees = {
      ...trees,
      userViewModels: { pages: { demo: { view: "mine", templates: { mine: EMPTY } } } },
    };
    const hook = setup({ target: "user", trees: without });
    editAs(hook, listOf(cell()));
    expect(hook.result.current.structure.problem).toBeUndefined();
    expect(hook.result.current.structure.pendingChanges).toBe(1);
  });

  // A role's settings for a cell, and the template it was given, are found by the cell's id: another id would shed them.
  it.each([
    ["under another id", cell({ id: "again" })],
    ["over another template of its model", cell({ template: "other" })],
    ["over another model", cell({ model: "widgets.custom.custom-2" })],
  ])("keeps a user's own view to the page's cells as they are: %s", (_what, changed) => {
    const hook = setup({ target: "user" });
    editAs(hook, listOf(changed));
    expect(hook.result.current.structure.problem).toEqual({ kind: "foreign-cell", cell: changed.id });
  });

  describe("inside a container, where the user has a layout of their own", () => {
    const other = cell({ id: "custom-3", model: "widgets.custom.custom-3" });
    /** The page's box, holding these widgets as everyone sees it. */
    const boxOf = (...cells: unknown[]): EditableTrees => {
      const { viewModels, userViewModels } = treesWithBoxedCounter();
      const custom = viewModels.widgets["custom"] as Record<string, Record<string, object>>;
      const inner = { default: { ...custom["custom-2"]?.["default"], content: listOf(...cells) } };
      return {
        viewModels: {
          ...viewModels,
          widgets: { custom: { ...custom, "custom-2": inner, "custom-3": custom["custom-1"] } },
        },
        userViewModels,
      };
    };
    /** The box as the user left it — these widgets —, while everyone's holds others by now. */
    const ownOver = (own: unknown[], everyones: EditableTrees) => {
      const hook = setup({ target: "user", trees: boxOf(cell(), other), at: "custom-2" });
      editAs(hook, listOf(...own));
      act(() => void hook.result.current.structure.save());
      const { userViewModels } = committed(hook) ?? hook.initialProps.trees;
      expect(userViewModels).not.toEqual({});
      hook.rerender({ ...hook.initialProps, trees: { ...everyones, userViewModels } });
      act(() => hook.result.current.structure.edit());
      expect(JSON.parse(hook.result.current.structure.text)).toEqual(listOf(...own));
      return hook;
    };

    it("lets them put back a widget that is in it without their changes", () => {
      const hook = ownOver([cell()], boxOf(cell(), other));
      act(() => hook.result.current.structure.change(JSON.stringify(listOf(cell(), other))));
      expect(hook.result.current.structure.problem).toBeUndefined();
      expect(hook.result.current.structure.pendingChanges).toBe(1);
    });

    it("lets them keep a widget that is in theirs only: everyone's lost it since", () => {
      const hook = ownOver([other, cell()], boxOf(cell()));
      act(() => hook.result.current.structure.change(JSON.stringify(listOf(cell(), other))));
      expect(hook.result.current.structure.problem).toBeUndefined();
      expect(hook.result.current.structure.pendingChanges).toBe(1);
    });
  });

  it("does not let a user take a cell out of its container onto the page, nor back in under the page's name", () => {
    const trees = treesWithBoxedCounter();
    const boxed = cell({ id: "custom-2", widget: "box", model: "widgets.custom.custom-2" });
    const page = setup({ target: "user", trees });
    editAs(page, listOf(boxed, cell()));
    expect(page.result.current.structure.problem).toEqual({ kind: "foreign-cell", cell: "custom-1" });

    const inside = setup({ target: "user", trees, at: "custom-2" });
    editAs(inside, listOf(cell(), boxed));
    expect(inside.result.current.structure.problem).toEqual({ kind: "foreign-cell", cell: "custom-2" });
  });

  it("keeps the person's own settings of a cell left out — the page's, and one's inside a container under its chain", () => {
    const own = { settings: { default: { label: "Mine" } } };
    const onPage = setup({
      target: "user",
      trees: { ...treesWithCounter(), userViewModels: { pages: { demo: { cells: { "custom-1": own } } } } },
    });
    editAs(onPage, EMPTY);
    act(() => void onPage.result.current.structure.save());
    expect(committed(onPage)?.userViewModels?.pages?.["demo"]?.cells).toEqual({ "custom-1": own });

    const inside = setup({
      target: "user",
      at: "custom-2",
      trees: {
        ...treesWithBoxedCounter(),
        userViewModels: { pages: { demo: { cells: { "custom-2/custom-1": own } } } },
      },
    });
    editAs(inside, EMPTY);
    act(() => void inside.result.current.structure.save());
    const saved = committed(inside)?.userViewModels;
    expect(saved?.pages?.["demo"]?.cells).toEqual({ "custom-2/custom-1": own });
    // The layout inside the container is the person's own view's; the shared template is not even handed over.
    expect(saved?.pages?.["demo"]?.viewCells?.["my-own"]).toEqual({
      "custom-2": { settings: { default: { content: EMPTY } } },
    });
    expect(committed(inside)).not.toHaveProperty("viewModels");
  });

  it("does not hold whoever edits the shared page to its cells", () => {
    const shared = setup();
    editAs(shared, listOf(cell({ id: "one" }), cell({ id: "two" })));
    expect(shared.result.current.structure.problem).toBeUndefined();
  });
});
