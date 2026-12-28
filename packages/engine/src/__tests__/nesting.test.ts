/**
 * Layouts inside widgets: which layouts a container holds, the overlay as
 * the cells inside see it, the registry's check of `contains`, and boot
 * validation walking into a card — and refusing one too deep.
 */
import { describe, expect, it } from "vitest";
import { z } from "zod";
import {
  NO_EVENTS,
  widgetBindingsSchema,
  pageViewModelSchema,
  type AnyWidgetDefinition,
  type PageUserViewModel,
} from "@wirework/schema";
import { createRegistry, validateViewModels } from "../index";
import {
  innerCellKey,
  innerOverlay,
  innerOverlays,
  layoutPart,
  layoutPathAt,
  layoutsOf,
  layoutsSetInside,
  locateLayoutAt,
  MAX_LAYOUT_DEPTH,
  overlaysNamed,
  updateUserLayoutAt,
} from "../nesting";
import { foldViewCells, ownLayer, viewLayers, type Overlays } from "../layers";
import { holdsUserCellSettings, renameUserPageTemplate, resetUserCellSettings } from "../trees";
import { cell, counter, enginesWith, listEngine, plain, registryWith } from "./fixtures";

/** A container: `content` holds a layout, `tabs` a list of items with one each. */
const box: AnyWidgetDefinition = {
  type: "box",
  io: { inputs: {} },
  events: NO_EVENTS,
  viewModel: widgetBindingsSchema({ inputs: {} }, NO_EVENTS).extend({
    content: pageViewModelSchema.optional(),
    tabs: z.array(z.object({ key: z.string(), content: pageViewModelSchema.optional() })).optional(),
  }),
  contains: ["content", "tabs"],
  component: () => null,
};

const layout = (cells: unknown[]) => ({ engine: "list", cells });

describe("layoutsOf", () => {
  it("lists a layout setting and every item's content, by their paths, skipping what is not there", () => {
    const viewModel = {
      inputs: {},
      on: {},
      content: layout([]),
      tabs: [{ key: "a", content: layout([cell()]) }, { key: "b" }],
    };
    expect(layoutsOf(box, viewModel).map(({ path }) => path)).toEqual(["content", "tabs.0.content"]);
    expect(layoutsOf(box, { inputs: {}, on: {} })).toEqual([]);
    expect(layoutsOf(counter, { inputs: {}, on: {} })).toEqual([]);
  });
});

describe("layoutsSetInside", () => {
  const own = layout([cell({ id: "own" })]);

  it("lists the layouts a layer puts inside the containers of a page: for every view, and for one", () => {
    const tab = layout([cell({ id: "in-a-tab" })]);
    const entry = {
      cells: { "box-1": { settings: { default: { content: own, title: "Mine" } } } },
      viewCells: { mine: { "box-2": { settings: { other: { tabs: [{ key: "a", content: tab }, { key: "b" }] } } } } },
    };
    expect(layoutsSetInside(entry)).toEqual(expect.arrayContaining([own, tab]));
    expect(layoutsSetInside({ view: "mine" })).toEqual([]);
    expect(layoutsSetInside(undefined)).toEqual([]);
  });

  it("finds no layout, and does not fail, where a stored document has another shape than a layer's", () => {
    const good = { settings: { default: { content: own } } };
    // A person's document is read as it is stored, also one the page refuses: this may be anything.
    const stored: unknown[] = [
      { cells: { broken: null, "box-1": good } },
      { cells: { broken: { settings: null }, "box-1": good } },
      { cells: { broken: { settings: { default: null, other: "text" } }, "box-1": good } },
      { cells: "text", viewCells: { broken: null, mine: { "box-1": good } } },
      { cells: null, viewCells: { mine: { broken: 1, "box-1": good } } },
    ];
    for (const entry of stored)
      expect(layoutsSetInside(entry as PageUserViewModel), JSON.stringify(entry)).toEqual([own]);
    expect(layoutsSetInside({ viewCells: null } as unknown as PageUserViewModel)).toEqual([]);
  });
});

describe("innerOverlay", () => {
  it("re-keys the container's inner cells to their own ids, composing for a layout inside a layout", () => {
    const overlay = {
      pages: {
        demo: {
          cells: {
            "card-1/button": { view: "loud" },
            "card-1/card-2/x": { view: "deep" },
            "tabs-1/tabs.0.content/y": { view: "tab" },
            other: { view: "outer" },
          },
        },
      },
    };
    expect(innerOverlay(overlay, "demo", "card-1", "content")).toEqual({
      pages: { demo: { cells: { button: { view: "loud" }, "card-2/x": { view: "deep" } } } },
    });
    expect(innerOverlay(innerOverlay(overlay, "demo", "card-1", "content"), "demo", "card-2", "content")).toEqual({
      pages: { demo: { cells: { x: { view: "deep" } } } },
    });
    expect(innerOverlay(overlay, "demo", "tabs-1", "tabs.0.content")).toEqual({
      pages: { demo: { cells: { y: { view: "tab" } } } },
    });
    expect(innerOverlay(overlay, "demo", "nobody", "content")).toBeUndefined();
    expect(innerCellKey("card-1", "content", "b")).toBe("card-1/b");
    expect(innerCellKey("tabs-1", "tabs.1.content", "b")).toBe("tabs-1/tabs.1.content/b");
  });
});

describe("the layout at a chain — located, as the user sees it, and the user's own copy of it", () => {
  const engines = enginesWith(listEngine);
  const inner = layout([cell({ id: "inner", widget: "box", model: "widgets.inner" })]);
  const viewModels = {
    pages: { demo: { default: layout([cell({ id: "box-1", widget: "box", model: "widgets.box-1" })]) } },
    widgets: {
      "box-1": { default: { content: inner, tabs: [{ key: "a", content: layout([cell({ id: "a1" })]) }] } },
      inner: { default: { content: layout([cell({ id: "deep" })]) } },
    },
  };
  const mine = layout([cell({ id: "mine" })]);
  const overlay = {
    pages: {
      demo: {
        cells: {
          "box-1": { settings: { default: { content: mine } } },
          "box-1/inner": { settings: { default: { content: layout([]) } } },
          "box-1/mine": { view: "loud" },
          "box-1/inner/deep": { view: "deep" },
        },
      },
    },
  };

  it("finds the base layout's path and the container's setting that holds it, for a setting and for an item of a list", () => {
    expect(locateLayoutAt(engines, viewModels, [], "demo", "box-1")).toEqual({
      path: ["widgets", "box-1", "default", "content"],
      container: { key: "box-1", widget: "box", model: "widgets.box-1", template: "default" },
      holder: { setting: "content", value: inner, within: [] },
      template: inner,
      overlays: [],
    });
    expect(locateLayoutAt(engines, viewModels, [], "demo", "box-1/tabs.0.content")).toMatchObject({
      path: ["widgets", "box-1", "default", "tabs", "0", "content"],
      holder: { setting: "tabs", within: ["0", "content"] },
      template: layout([cell({ id: "a1" })]),
    });
    expect(layoutPathAt(engines, viewModels, "demo", "box-1/inner")).toEqual([
      "widgets",
      "inner",
      "default",
      "content",
    ]);
    expect(locateLayoutAt(engines, viewModels, [], "demo", "nobody")).toBeUndefined();
    expect(locateLayoutAt(engines, viewModels, [], "demo", "box-1/nobody")).toBeUndefined();
  });

  it("shows the user's own copy under the container's overlay key, a layout inside it read from that copy", () => {
    expect(locateLayoutAt(engines, viewModels, [overlay], "demo", "box-1")).toMatchObject({ template: mine });
    // The user's copy of box-1 has no "inner" cell any more, so the chain below it leads nowhere for them.
    expect(locateLayoutAt(engines, viewModels, [overlay], "demo", "box-1/inner")).toBeUndefined();
    const base = { pages: overlay.pages.demo.cells["box-1/inner"] };
    expect(
      locateLayoutAt(
        engines,
        viewModels,
        [{ pages: { demo: { cells: { "box-1/inner": base.pages } } } }],
        "demo",
        "box-1/inner",
      ),
    ).toMatchObject({ container: { key: "box-1/inner", template: "default" }, template: layout([]) });
  });

  it("reads a container's layout through every layer in order: a role's copy, then the user's over it", () => {
    const role = { pages: { demo: { cells: { "box-1": { settings: { default: { content: layout([]) } } } } } } };
    expect(locateLayoutAt(engines, viewModels, [role], "demo", "box-1")).toMatchObject({ template: layout([]) });
    expect(locateLayoutAt(engines, viewModels, [role, overlay], "demo", "box-1")).toMatchObject({ template: mine });
    // A role's own page template is searched for the chain's first cell like a base one.
    const roleLayout = {
      pages: { demo: { templates: { admin: layout([cell({ id: "box-2", widget: "box", model: "widgets.box-1" })]) } } },
    };
    expect(locateLayoutAt(engines, viewModels, [roleLayout], "demo", "box-2")).toMatchObject({
      container: { key: "box-2", template: "default" },
      template: inner,
    });
  });

  it("writes the user's own copy as the container's setting FOR ONE VIEW of the page, the user's settings for every view untouched — the whole list for a tab", () => {
    const located = locateLayoutAt(engines, viewModels, [], "demo", "box-1");
    if (!located) throw new Error("not located");
    const own = { pages: { demo: { cells: { "box-1": { settings: { default: { title: "Mine" } } } } } } };
    expect(updateUserLayoutAt(own, "demo", "my-own", located, mine)).toEqual({
      pages: {
        demo: {
          cells: { "box-1": { settings: { default: { title: "Mine" } } } },
          viewCells: { "my-own": { "box-1": { settings: { default: { content: mine } } } } },
        },
      },
    });
    const tab = locateLayoutAt(engines, viewModels, [], "demo", "box-1/tabs.0.content");
    if (!tab) throw new Error("not located");
    expect(updateUserLayoutAt({}, "demo", "my-own", tab, mine)).toEqual({
      pages: {
        demo: {
          viewCells: { "my-own": { "box-1": { settings: { default: { tabs: [{ key: "a", content: mine }] } } } } },
        },
      },
    });
  });

  it("reads a view's own layout only while that view shows: the layers as one view reads them", () => {
    const held = {
      pages: { demo: { viewCells: { "my-own": { "box-1": { settings: { default: { content: mine } } } } } } },
    };
    expect(locateLayoutAt(engines, viewModels, viewLayers([held], "demo", "my-own"), "demo", "box-1")).toMatchObject({
      template: mine,
    });
    expect(locateLayoutAt(engines, viewModels, viewLayers([held], "demo", "default"), "demo", "box-1")).toMatchObject({
      template: inner,
    });
    // A copy of the view takes the layouts along; a reset takes them away, and nothing is left of the entry.
    expect(foldViewCells([held], "demo", "my-own")).toEqual({ "box-1": { settings: { default: { content: mine } } } });
    expect(holdsUserCellSettings(held, "demo", "my-own", "box-1", ["content"])).toBe(true);
    expect(holdsUserCellSettings(held, "demo", "default", "box-1", ["content"])).toBe(false);
    expect(resetUserCellSettings(held, "demo", "my-own", "box-1", ["content"])).toEqual({ pages: { demo: {} } });
  });

  it.each(["constructor", "toString", "valueOf"])(
    "a view may be named %s: it holds what was stored for it, never what every object has under that name",
    (name) => {
      const held = {
        pages: {
          demo: {
            templates: { [name]: inner },
            viewCells: { "my-own": { "box-1": { settings: { default: { content: mine } } } } },
          },
        },
      };
      expect(foldViewCells([held], "demo", name)).toBeUndefined();
      expect(viewLayers([held], "demo", name)[0]).toBe(held);
      expect(renameUserPageTemplate(held, "demo", name, "kept").pages?.["demo"]).toEqual({
        templates: { kept: inner },
        viewCells: held.pages.demo.viewCells,
      });
    },
  );

  it("narrows every overlay to the cells of the layout at a chain, keyed under the nested page name", () => {
    const seen = (overlays: Overlays, at: string): Overlays =>
      overlaysNamed(locateLayoutAt(engines, viewModels, overlays, "demo", at)?.overlays ?? [], "demo", `demo/${at}`);
    expect(seen([overlay], "box-1")).toEqual([
      {
        pages: {
          "demo/box-1": {
            cells: {
              inner: { settings: { default: { content: layout([]) } } },
              mine: { view: "loud" },
              "inner/deep": { view: "deep" },
            },
          },
        },
      },
    ]);
    const deep = { pages: { demo: { cells: { "box-1/inner/deep": { view: "deep" } } } } };
    expect(seen([deep], "box-1/inner")).toEqual([
      { pages: { "demo/box-1/inner": { cells: { deep: { view: "deep" } } } } },
    ]);
    // A layer with nothing for the cells inside is left out, so the list keeps the order of the ones that have.
    const role = { pages: { demo: { cells: { "box-1/mine": { view: "role" } } } } };
    expect(seen([role, {}, overlay], "box-1").map((layer) => layer.pages)).toEqual([
      { "demo/box-1": { cells: { mine: { view: "role" } } } },
      expect.objectContaining({ "demo/box-1": expect.objectContaining({ cells: expect.anything() }) }),
    ]);
    expect(seen([overlay], "nobody")).toEqual([]);
    expect(seen([], "box-1")).toEqual([]);
    const container = { key: "box-1", widget: "box", model: "widgets.box-1", template: "default" };
    expect(innerOverlays([role, overlay], "demo", container, "content")).toEqual([
      { pages: { demo: { cells: { mine: { view: "role" } } } } },
      innerOverlay(overlay, "demo", "box-1", "content"),
    ]);
  });

  it("keeps the person's own layer whatever it says of the cells inside, with where they are", () => {
    const own = ownLayer({ pages: { demo: { view: "x" } } }, ["qa"]);
    const box = { widget: "box", model: "widgets.box-1", template: "a" };
    const inner1 = innerOverlays([own], "demo", { key: "box-1", ...box }, "tabs.0.content");
    const place = { page: "demo", key: "box-1", ...box, layoutPath: "tabs.0.content" };
    expect(inner1).toEqual([{ pages: {}, own: { roles: ["qa"], inside: place } }]);
    // One level deeper the page's name an adapter gives is the nested one; the place keeps the page's own.
    const container = { key: "inner", widget: "box", model: "widgets.inner", template: "default" };
    expect(innerOverlays(inner1, "demo/box-1", container, "content")[0]?.own?.inside).toEqual({
      page: "demo",
      key: "box-1/tabs.0.content/inner",
      widget: "box",
      model: "widgets.inner",
      template: "default",
      layoutPath: "content",
    });
  });
});

describe("a widget that contains layouts", () => {
  it("must name settings it has", () => {
    const registry = createRegistry();
    expect(() => registry.register(box)).not.toThrow();
    expect(() => registry.register({ ...box, type: "bad", contains: ["body"] })).toThrow(
      /contains a layout at "body", which is not one of its settings/,
    );
  });

  it("is validated at boot into its layouts, the inner cells located under the container", () => {
    const report = (content: unknown) =>
      validateViewModels({
        viewModels: {
          pages: { demo: { default: layout([cell({ id: "box-1", widget: "box", model: "widgets.box" })]) } },
          widgets: {
            box: { default: { content } },
            counter: { default: { inputs: { value: "demo.n" }, on: { changed: [{ set: "demo.n" }] } } },
          },
        },
        registry: registryWith(box, counter, plain),
        layoutEngines: enginesWith(listEngine),
      });
    expect(
      report(layout([cell({ id: "inner", widget: "counter" })])).errors.map((problem) => problem.location),
    ).toEqual([]);
    const broken = report(layout([cell({ id: "inner", widget: "ghost" })]));
    expect(broken.errors.map((problem) => [problem.location, problem.message])).toEqual([
      [
        "pages.demo.default cell[0] (#box-1) content cell[0] (#inner)",
        expect.stringContaining('unknown widget "ghost"'),
      ],
    ]);
    expect(report({ engine: "nope", cells: [] }).errors[0]?.message).toMatch(/unknown layout engine "nope"/);
  });

  it("refuses a layout nested too deep", () => {
    const nest = (depth: number): { engine: string; cells: unknown[] } =>
      depth === 0 ? layout([]) : layout([cell({ id: `box-${depth}`, widget: "box", model: `widgets.box${depth}` })]);
    const widgets: Record<string, unknown> = {};
    for (let depth = 1; depth <= MAX_LAYOUT_DEPTH; depth += 1)
      widgets[`box${depth}`] = { default: { content: nest(depth - 1) } };
    const report = validateViewModels({
      viewModels: { pages: { demo: { default: nest(MAX_LAYOUT_DEPTH) } }, widgets },
      registry: registryWith(box),
      layoutEngines: enginesWith(listEngine),
    });
    expect(report.errors.map((problem) => problem.message)).toEqual([
      `layouts nested too deep (at most ${MAX_LAYOUT_DEPTH})`,
    ]);
  });
});

describe("layoutPart — which of a widget's layouts one is", () => {
  const viewModel = {
    tabs: [
      { key: "a", label: "Runs" },
      { key: "b", label: " " },
    ],
    content: {},
  };

  it("is counted from 1 and called by its label; the one layout a widget holds whole is no part of it", () => {
    expect(layoutPart(viewModel, "tabs.0.content")).toEqual({ number: 1, label: "Runs" });
    expect(layoutPart(viewModel, "tabs.1.content")).toEqual({ number: 2 });
    expect(layoutPart(viewModel, "tabs.7.content")).toEqual({ number: 8 });
    expect(layoutPart(viewModel, "content")).toBeUndefined();
  });
});
