/**
 * What is wrong with a page file and where in it: each mistake a person makes, found at its own place — in a card in a
 * card and in what a role says too —, with the word that was meant. What `importPageFile` refuses is not less for it.
 */
import { describe, expect, it } from "vitest";
import { z } from "zod";
import {
  NO_EVENTS,
  pageViewModelSchema,
  setPath,
  widgetBindingsSchema,
  type AnyWidgetDefinition,
} from "@wirework/schema";
import { createActions, pageFileFindings, pageFileInPlace, type FilePath } from "../index";
import { cell, counter, enginesWith, listEngine, registryWith } from "./fixtures";

const box: AnyWidgetDefinition = {
  type: "box",
  io: { inputs: {} },
  events: NO_EVENTS,
  viewModel: widgetBindingsSchema({ inputs: {} }, NO_EVENTS).extend({
    title: z.string().optional(),
    tone: z.enum(["quiet", "loud"]).default("quiet"),
    content: pageViewModelSchema.optional(),
  }),
  contains: ["content"],
  component: () => null,
};
/** A widget whose schema takes what it does not know, and drops it. */
const loose: AnyWidgetDefinition = {
  ...box,
  type: "loose",
  contains: [],
  viewModel: z.object({ caption: z.string().optional() }),
};

const actions = createActions();
actions.register({ name: "reset-counter", handler: () => undefined });
actions.register({ name: "runs/load", params: z.object({ page: z.number() }).strict(), handler: () => undefined });

const layout = (...cells: unknown[]) => ({ engine: "list", cells });
const at = (id: string, over: object = {}) => cell({ id, model: `widgets.demo.${id}`, ...over });
const counts = { default: { inputs: { value: "demo.n" }, on: { changed: [{ set: "demo.n" }] } } };
const boxed = (...cells: unknown[]) => ({ default: { content: layout(...cells) } });

const viewModels = {
  pages: {
    demo: { default: layout(at("n"), at("outer", { widget: "box" }), at("free", { widget: "loose" })) },
    other: { default: layout(at("theirs")) },
  },
  on: { demo: { load: [{ call: "reset-counter" }] } },
  roles: {
    admin: {
      pages: {
        demo: {
          cells: { outer: { settings: { default: { title: "Ours" } } } },
          viewCells: { default: { outer: { settings: { default: { content: layout(at("own")) } } } } },
        },
      },
    },
  },
  widgets: {
    demo: {
      n: counts,
      outer: boxed(at("inside", { widget: "box" })),
      inside: boxed(at("deep")),
      deep: counts,
      free: { default: { caption: "Free" } },
      own: counts,
      theirs: counts,
    },
  },
};
const input = {
  viewModels,
  registry: registryWith(counter, box, loose),
  layoutEngines: enginesWith(listEngine),
  actions,
};
const file = pageFileInPlace(input, "demo") as unknown as Record<string, unknown>;

/** The file with one thing changed at a path. */
const changed = (path: FilePath, value: unknown) =>
  setPath(
    structuredClone(file),
    path.map((step) => String(step)),
    value,
  );
const found = (value: unknown) =>
  pageFileFindings(input, value).map(({ at: place, fault, cell: key }) => ({ at: place, fault, cell: key }));
const CELLS = ["templates", "default", "cells"];
const N = [...CELLS, 0, "templates", "default"];
const OUTER = [...CELLS, 1, "templates", "default"];
const DEEP = [...OUTER, "content", "cells", 0, "templates", "default", "content", "cells", 0];

describe("pageFileFindings", () => {
  it("finds nothing in the page as it is", () => {
    expect(found(file)).toEqual([]);
  });

  const mistakes: [string, FilePath, unknown, FilePath, object, string?][] = [
    ["a word of the file", ["templats"], {}, ["templats"], { what: "word", name: "templats", near: "templates" }],
    ["a word of a cell", [...CELLS, 0, "wdith"], 3, [...CELLS, 0, "wdith"], { what: "word", name: "wdith" }, "n"],
    [
      "a widget",
      [...CELLS, 0, "widget"],
      "conter",
      [...CELLS, 0, "widget"],
      { what: "widget", name: "conter", near: "counter" },
      "n",
    ],
    [
      "an engine",
      ["templates", "default", "engine"],
      "lst",
      ["templates", "default", "engine"],
      { what: "engine", name: "lst", near: "list" },
    ],
    ["a setting", [...N, "labl"], "x", [...N, "labl"], { what: "word", name: "labl", near: "label" }, "n"],
    [
      "an event",
      [...N, "on", "chnged"],
      [],
      [...N, "on", "chnged"],
      { what: "event", name: "chnged", near: "changed" },
      "n",
    ],
    [
      "an input",
      [...N, "inputs", "valu"],
      "a.b",
      [...N, "inputs", "valu"],
      { what: "input", name: "valu", near: "value" },
      "n",
    ],
    [
      "an action",
      [...N, "on", "changed", 0],
      { call: "reset-countr" },
      [...N, "on", "changed", 0, "call"],
      { what: "action", name: "reset-countr", near: "reset-counter" },
      "n",
    ],
    [
      "a field of an event",
      [...N, "on", "changed", 0],
      { set: "a.b", from: "valeu" },
      [...N, "on", "changed", 0, "from"],
      { what: "field", name: "valeu", near: "value" },
      "n",
    ],
    [
      "a condition",
      [...N, "when"],
      [{ path: "a.b", is: "emty" }],
      [...N, "when", 0, "is"],
      { what: "condition", name: "emty", near: "empty" },
      "n",
    ],
    [
      "an appearance",
      [...N, "appear"],
      "fad",
      [...N, "appear"],
      { what: "appearance", name: "fad", near: "fade" },
      "n",
    ],
    [
      "what its widget drops",
      [...CELLS, 2, "templates", "default", "captoin"],
      "x",
      [...CELLS, 2, "templates", "default", "captoin"],
      { what: "word", name: "captoin", near: "caption" },
      "free",
    ],
    [
      "an action of the page",
      ["on", "load", 0, "call"],
      "reset",
      ["on", "load", 0, "call"],
      { what: "action", name: "reset", near: undefined },
    ],
    [
      "a word in a card in a card",
      [...DEEP, "wdith"],
      3,
      [...DEEP, "wdith"],
      { what: "word", name: "wdith" },
      "outer/inside/deep",
    ],
    [
      "an action in a card in a card",
      [...DEEP, "templates", "default", "on", "changed", 0],
      { call: "reset-countr" },
      [...DEEP, "templates", "default", "on", "changed", 0, "call"],
      { what: "action", name: "reset-countr", near: "reset-counter" },
      "outer/inside/deep",
    ],
    [
      "a setting a role gives",
      ["roles", "admin", "cells", "outer", "settings", "default", "titel"],
      "x",
      ["roles", "admin", "cells", "outer", "settings", "default", "titel"],
      { what: "word", name: "titel", near: "title" },
      "outer",
    ],
  ];
  it.each(mistakes)("finds %s that nobody knows, at its place", (_, path, value, place, fault, key) => {
    const [first, ...others] = found(changed(path, value));
    expect(first).toEqual({ at: place, fault: { kind: "unknown", ...fault }, cell: key });
    expect(others).toEqual([]);
  });

  it("names the choices where there is a fixed set, and the one that was meant", () => {
    expect(found(changed([...OUTER, "tone"], "lood"))).toEqual([
      { at: [...OUTER, "tone"], fault: { kind: "choice", choices: ["quiet", "loud"], near: "loud" }, cell: "outer" },
    ]);
  });

  it("says what a widget is missing at what should hold it, in the words of whoever asks for it", () => {
    const [unbound] = found(changed([...N, "inputs"], {}));
    expect(unbound?.at).toEqual([...N, "inputs"]);
    expect(unbound?.fault).toMatchObject({ kind: "refused", detail: expect.stringContaining("value") });
    const call = [...N, "on", "changed", 0];
    const [argument] = found(changed(call, { call: "runs/load", with: { page: "two" } }));
    expect(argument).toMatchObject({ at: [...call, "with", "page"], fault: { kind: "refused" } });
    const [word] = found(changed(call, { call: "runs/load", with: { page: 2, paeg: 1 } }));
    expect(word).toMatchObject({ at: [...call, "with", "paeg"], fault: { near: "page" } });
    const [none] = found(changed(call, { call: "runs/load" }));
    expect(none).toMatchObject({ at: call, fault: { kind: "refused" } });
  });

  it("finds a cell without details, one without its template, the same id twice, and details in two places", () => {
    expect(found(changed([...CELLS, 0], at("lost")))).toEqual([
      { at: [...CELLS, 0, "model"], fault: { kind: "no-details" }, cell: "lost" },
    ]);
    expect(found(changed([...CELLS, 0, "templates"], { small: counts.default }))).toEqual([
      { at: [...CELLS, 0, "template"], fault: { kind: "no-template", name: "default", has: ["small"] }, cell: "n" },
    ]);
    expect(found(changed([...CELLS, 2], at("n")))).toEqual([
      { at: [...CELLS, 2, "id"], fault: { kind: "same-id", id: "n" }, cell: "n" },
    ]);
    const twice = { default: { ...counts.default, label: "Other" } };
    expect(found(changed([...CELLS, 2], at("m", { model: "widgets.demo.n", templates: twice })))).toEqual([
      { at: [...CELLS, 2, "templates"], fault: { kind: "two-details" }, cell: undefined },
    ]);
  });

  it("refuses details nothing shows, and details where they are not read", () => {
    expect(found({ ...file, widgets: { ...(file["widgets"] as object), "widgets.demo.gone": counts } })).toEqual([
      { at: ["widgets", "widgets.demo.gone"], fault: { kind: "unused" }, cell: undefined },
    ]);
    const own = ["roles", "admin", "viewCells", "default", "outer", "settings", "default", "content", "cells", 0];
    expect(found(changed([...own, "templates"], counts))).toEqual([
      { at: [...own, "templates"], fault: { kind: "details-elsewhere" }, cell: undefined },
    ]);
  });

  it("says that cards are too deep in each other where they are", () => {
    const deeper = boxed(
      at("d4", { widget: "box", templates: boxed(at("d5", { widget: "box", templates: boxed() })) }),
    );
    const [first] = found(changed([...DEEP], at("d3", { widget: "box", templates: deeper })));
    expect(first?.fault).toMatchObject({ kind: "refused", detail: expect.stringContaining("too deep") });
  });

  it("takes whatever was pasted: no object, no page file, a key that is none", () => {
    for (const value of [null, 3, [], "text", {}, { kind: "other" }]) {
      expect(pageFileFindings(input, value).length, JSON.stringify(value)).toBeGreaterThan(0);
    }
    const poisoned: unknown = JSON.parse(JSON.stringify(file).replace('"cells":[', '"__proto__":{"a":1},"cells":['));
    expect(found(poisoned)[0]).toMatchObject({ fault: { kind: "unknown", name: "__proto__" } });
  });

  it("knows a fault again after its cell was moved", () => {
    const wrong = changed([...N, "labl"], "x");
    const [before] = pageFileFindings(input, wrong);
    const cells = (wrong as unknown as { templates: { default: { cells: unknown[] } } }).templates.default.cells;
    const [after] = pageFileFindings(input, { ...wrong, templates: { default: layout(...[...cells].reverse()) } });
    expect(after?.at).not.toEqual(before?.at);
    expect(after?.same).toBe(before?.same);
  });
});
