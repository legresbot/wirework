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
  type PieceScope,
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
const file = pageFileInPlace(input, "demo") as unknown as Record<string, unknown> & {
  templates: { default: { cells: unknown[] } };
};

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

  it.each<[string, FilePath, unknown]>([
    ["the name of a widget's action", [...N, "on", "changed", 0, "call"], [{ call: "" }]],
    ["the name of the page's action", ["on", "load", 0, "call"], [{ call: "" }]],
    ["the id of a cell", [...CELLS, 0, "id"], ""],
    ["a store path", [...N, "inputs", "value"], ""],
  ])("says that %s is empty, not how one has to be written", (_, place, value) => {
    const path = place.at(-1) === "call" ? place.slice(0, -2) : place;
    expect(found(changed(path, value))[0]).toMatchObject({ at: place, fault: { kind: "empty" } });
  });

  it.each<[string, FilePath, unknown]>([
    ["what a widget reads", [...N, "inputs", "value"], "demo."],
    ["where an event is written", [...N, "on", "changed", 0, "set"], [{ set: "demo..count" }]],
  ])("says that half a path is none: %s", (_, place, value) => {
    expect(found(changed(place.at(-1) === "set" ? place.slice(0, -2) : place, value))[0]).toMatchObject({
      at: place,
      fault: { kind: "no-path" },
    });
  });

  it("names the action that was meant by a name that no action can have", () => {
    const [first, ...others] = found(changed([...N, "on", "changed"], [{ call: "Reset counter" }]));
    const at = [...N, "on", "changed", 0, "call"];
    const fault = { kind: "unknown", what: "action", name: "Reset counter", near: "reset-counter" };
    expect(first).toMatchObject({ at, fault });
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

  it("finds a version, a role and a widget's details that are not there, though the page would show others for them", () => {
    const unknown = (what: string, name: string, near?: string) => ({ kind: "unknown", what, name, near });
    expect(found(changed(["roles", "admin", "view"], "defualt"))).toEqual([
      { at: ["roles", "admin", "view"], fault: unknown("version", "defualt", "default"), cell: undefined },
    ]);
    expect(found(changed(["roles", "admin", "viewCells", "small"], {}))).toEqual([
      { at: ["roles", "admin", "viewCells", "small"], fault: unknown("version", "small"), cell: undefined },
    ]);
    expect(found(changed([...CELLS, 0, "template"], "small"))).toEqual([
      { at: [...CELLS, 0, "template"], fault: { kind: "no-template", name: "small", has: ["default"] }, cell: "n" },
    ]);
    const outer = ["roles", "admin", "cells", "outer"];
    expect(found(changed([...outer, "view"], "small"))).toEqual([
      { at: [...outer, "view"], fault: { kind: "no-template", name: "small", has: ["default"] }, cell: "outer" },
    ]);
    expect(found(changed([...outer, "settings", "toString"], {}))).toEqual([
      {
        at: [...outer, "settings", "toString"],
        fault: { kind: "no-template", name: "toString", has: ["default"] },
        cell: "outer",
      },
    ]);
    const known = pageFileFindings({ ...input, knownRoles: ["admins"] }, file);
    expect(known).toMatchObject([{ at: ["roles", "admin"], fault: unknown("role", "admin", "admins") }]);
  });

  it("finds a widget and an action that another page made for itself", () => {
    const own: Record<string, PieceScope> = {
      "actions runs/load": { page: "other" },
      "actions reset-counter": { page: "demo" },
      "widgets box": { page: "other" },
      "widgets counter": { common: true },
    };
    const pieces = { entries: [], scopeOf: (sort: string, name: string) => own[`${sort} ${name}`] };
    const call = [...N, "on", "changed", 0];
    const theirs = changed(call, { call: "runs/load", with: { page: 2 } });
    const boxes = (cell: string) => ({ fault: { kind: "of-page", name: "box", page: "other" }, cell });
    expect(pageFileFindings(input, theirs)).toEqual([]);
    expect(pageFileFindings({ ...input, pieces }, theirs)).toMatchObject([
      { at: [...call, "call"], fault: { kind: "of-page", name: "runs/load", page: "other" }, cell: "n" },
      { ...boxes("outer"), at: [...CELLS, 1, "widget"] },
      boxes("outer/inside"),
    ]);
    const load = changed(["on", "load", 0], { call: "runs/load", with: { page: 1 } });
    expect(pageFileFindings({ ...input, pieces }, load).at(-1)).toMatchObject({
      at: ["on", "load", 0, "call"],
      fault: { kind: "of-page", name: "runs/load" },
    });
  });

  it("knows what is in a card by the key of each cell that shows the card", () => {
    const cards = [at("a", { model: "widgets.demo.outer", widget: "box" }), ...file.templates.default.cells];
    const said = (key: string, name: string) => ({
      ...changed(["roles", "admin", "cells"], { [key]: { settings: { [name]: {} } } }),
      templates: { default: layout(...cards) },
    });
    for (const key of ["a/inside", "outer/inside", "a/inside/deep", "outer/inside/deep"]) {
      expect(found(said(key, "default")), key).toEqual([]);
      expect(found(said(key, "big")), key).toMatchObject([{ fault: { kind: "no-template", name: "big" }, cell: key }]);
    }
    // … also of what only a role has in it, whichever of the two is said first.
    const own = ["roles", "admin", "viewCells", "default"];
    const cells = changed(own, {
      "outer/own": { settings: { big: {} } },
      outer: { settings: { default: { content: layout(at("own")) } } },
    });
    expect(found(cells)).toMatchObject([{ at: [...own, "outer/own", "settings", "big"], cell: "outer/own" }]);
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

  it("… and after there is more to choose from", () => {
    const wrong = changed(["roles", "admin", "view"], "smal");
    const [before] = pageFileFindings(input, wrong);
    const [after] = pageFileFindings(input, setPath(wrong, ["templates", "small"], layout()));
    expect([before, after].map((one) => (one?.fault as { near?: string }).near)).toEqual([undefined, "small"]);
    expect(after?.same).toBe(before?.same);
  });
});
