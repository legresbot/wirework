/**
 * usePageStructure — "Edit layout" opens the edit session on the shown layout's JSON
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
/** Edit layout, and the text changed to `value`. */
function editAs({ result }: Hook, value: unknown) {
  act(() => result.current.structure.edit());
  act(() => result.current.structure.change(typeof value === "string" ? value : JSON.stringify(value, null, 2)));
}

/** Both trees as the first commit wrote them: a session commits both. */
const committed = ({ commit }: Hook) => commit.mock.calls[0]?.[0] as EditableTrees | undefined;

const listOf = (...cells: unknown[]) => ({ engine: "list", cells });
const EMPTY = listOf();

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

  it("refuses to commit a text whose permission went away", () => {
    const hook = setup();
    editAs(hook, EMPTY);
    hook.rerender({ ...hook.initialProps, canEdit: false });
    let outcome;
    act(() => {
      outcome = hook.result.current.structure.save();
    });
    expect(outcome).toBe("refused");
    expect(hook.commit).not.toHaveBeenCalled();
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
    const withForm = (value?: unknown) => {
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
      act(() => hook.result.current.structure.show());
      if (value !== undefined) act(() => hook.result.current.structure.change(JSON.stringify(value, null, 2)));
      return hook;
    };
    const at = (id: string) => cell({ id, model: `widgets.custom.${id}` });
    const openOn = ({ result }: Hook) => result.current.editing.editingCell?.key;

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

    it.each<[string, unknown]>([
      ["leaves the widget out", listOf(at("custom-2"), at("custom-3"))],
      ["gives it another template", listOf({ ...at("custom-1"), template: "other" }, at("custom-2"), at("custom-3"))],
    ])("closes them when the text %s, and says so before", (_what, value) => {
      const hook = withForm(value);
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
      act(() => hook.result.current.structure.show());
      act(() => hook.result.current.structure.change(hook.result.current.structure.savedText));
      expect(hook.result.current.structure.formLost).toBe(card);
      act(() => hook.result.current.structure.goBack());
      expect(openOn(hook)).toBeUndefined();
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
    own.rerender({ ...own.initialProps, trees: committed(own) ?? own.initialProps.trees });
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
  /** A widget taken out on the page, and then in the text every group of lines put back. */
  const removedAndPutBack = (props: Partial<Props> = {}) => {
    const hook = setup(props);
    act(() => hook.result.current.structure.edit());
    act(() => hook.result.current.structure.goBack());
    act(() => hook.result.current.editing.removeCellById("custom-1"));
    act(() => hook.result.current.structure.show());
    act(() => hook.result.current.structure.change(hook.result.current.structure.savedText));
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
    const hook = removedAndPutBack(props);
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

describe("usePageStructure — where the text's change goes", () => {
  it("with the user's target, into a view of their own; the shared page stays as it was", () => {
    const hook = setup({ target: "user" });
    editAs(hook, EMPTY);
    act(() => void hook.result.current.structure.save());
    expect(hook.commit.mock.calls[0]?.[0]).toMatchObject({
      viewModels: { pages: { demo: { default: listOf(cell()) } } },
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

  it("takes a left-out cell's own settings with it — the page's, and one's inside a container under its chain", () => {
    const own = { settings: { default: { label: "Mine" } } };
    const onPage = setup({
      target: "user",
      trees: { ...treesWithCounter(), userViewModels: { pages: { demo: { cells: { "custom-1": own } } } } },
    });
    editAs(onPage, EMPTY);
    act(() => void onPage.result.current.structure.save());
    expect(JSON.stringify(committed(onPage)?.userViewModels)).not.toContain("Mine");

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
    expect(JSON.stringify(saved)).not.toContain("Mine");
    // The layout inside the container is the person's own view's; the shared template is as it was.
    expect(saved?.pages?.["demo"]?.viewCells?.["my-own"]).toEqual({
      "custom-2": { settings: { default: { content: EMPTY } } },
    });
    expect(committed(inside)?.viewModels).toEqual(treesWithBoxedCounter().viewModels);
  });

  it("does not hold whoever edits the shared page to its cells", () => {
    const shared = setup();
    editAs(shared, listOf(cell({ id: "one" }), cell({ id: "two" })));
    expect(shared.result.current.structure.problem).toBeUndefined();
  });
});
