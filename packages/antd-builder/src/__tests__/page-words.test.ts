/**
 * What is said about the place the caret is in, for every kind of place a page's text has: the widget in a sentence,
 * and what stands at the caret in the words of whoever made it — also where nothing is known of the application, and
 * where the text names what is not there.
 */
import { describe, expect, it } from "vitest";
import { DEFAULT_TEXT_LABELS } from "@wirework/text-editor/components";
import { DEFAULT_CUSTOMIZE_TEXTS, textsOf } from "../customize-texts";
import { valueAt } from "../page-spot";
import { NOTHING_KNOWN, placeWords, storedWords, type KnownParts } from "../page-words";
import { readPage } from "../read-page";
import { DEFAULT_STRUCTURE_LABELS } from "../structure-texts";
import { cellTitle } from "../widget-words";

const labels = { ...DEFAULT_TEXT_LABELS, ...DEFAULT_STRUCTURE_LABELS };
const WORDS = { texts: textsOf(undefined), labels, cellTitle };

const KNOWN: KnownParts = {
  widgets: [
    {
      type: "antd-button",
      description: "A button that emits `clicked`",
      contains: [],
      inputs: [],
      events: [{ name: "clicked", description: "it was pressed", payload: ["label", "at"], required: false }],
      settings: [
        { name: "label", kind: "text", required: true, description: "What it says" },
        {
          name: "variant",
          kind: "select",
          required: false,
          description: "How it looks.",
          options: ["default", "danger"],
          defaultValue: "default",
        },
        { name: "wide", kind: "boolean", required: false },
        { name: "size", kind: "number", required: false },
        { name: "note", kind: "text", required: false },
        { name: "extra", kind: "json", required: false },
      ],
    },
    {
      type: "antd-input",
      contains: [],
      inputs: [
        { name: "value", required: true, description: "the text in it" },
        { name: "options", required: false },
      ],
      events: [{ name: "changed", payload: ["value"], primary: "value", writesBack: "value", required: false }],
      settings: [],
      scope: 'the page "demo"',
    },
    {
      type: "antd-card",
      contains: ["content"],
      inputs: [],
      events: [],
      settings: [{ name: "content", kind: "json", required: true }],
    },
  ],
  actions: [
    { name: "reset", description: "Set the counter back", params: [] },
    {
      name: "load",
      description: "Load the rows!",
      params: [{ name: "url", kind: "text", required: true, description: "Where from" }],
      scope: 'the page "demo"',
    },
  ],
  predicates: [
    { name: "equal", description: "the value equals the given text", phrase: "equals", takesValue: true },
    { name: "runs/again", description: "the run can go again", phrase: "can go again", takesValue: false },
  ],
  appearances: [
    { name: "fade", description: "Fades in" },
    { name: "zoom", description: "Grows" },
  ],
};

const cell = (id: string, widget: string, details?: object) => ({
  id,
  widget,
  model: `widgets.${id}`,
  template: "default",
  x: 0,
  y: 1,
  w: 2,
  h: 3,
  classes: "wide",
  ...(details === undefined ? {} : { templates: { default: details } }),
});
const BUTTON = {
  label: "Go",
  variant: "danger",
  on: {
    clicked: [
      { call: "reset" },
      { set: "demo.last", from: "at" },
      { set: "demo.on", value: true },
      { call: "load", with: { url: "/x", nope: 1 } },
      { call: "gone" },
    ],
    pressed: [],
  },
  when: [
    { path: "demo.kind", is: "equal", to: "big", not: true },
    { any: [{ path: "demo.run", is: "runs/again" }] },
    { expression: "demo.a is empty" },
  ],
  appear: "fade",
  disappear: "zoom",
};
const PAGE = {
  kind: "wirework-page",
  version: 1,
  page: "demo",
  templates: {
    default: {
      engine: "list",
      cells: [
        cell("go", "antd-button", BUTTON),
        cell("name", "antd-input", { inputs: { value: "demo.name", options: "demo.list" } }),
        cell("card", "antd-card", {
          title: "People",
          content: {
            cells: [
              cell("inner", "antd-button", { label: "In" }),
              cell("deep", "antd-card", { content: { cells: [cell("deepest", "antd-button", { label: "Deep" })] } }),
            ],
          },
        }),
        cell("odd", "antd-sofa", { colour: "red" }),
        cell("lost", "antd-button"),
      ],
    },
    small: { engine: "list", cells: [] },
  },
  on: { load: [{ call: "load", with: { url: "/y" } }] },
  widgets: { "widgets.lost": { spare: { label: "x" } } },
  roles: {
    admin: {
      view: "admin",
      templates: { admin: { engine: "list", cells: [cell("go", "antd-button")] } },
      cells: { go: { view: "loud", settings: { default: { variant: "danger" } } } },
      viewCells: { admin: { go: { settings: { default: { wide: true } } } } },
    },
  },
};

const page = readPage(JSON.stringify(PAGE)) ?? { value: {}, widgets: [], parts: [] };
const at = (path: string, known: KnownParts = KNOWN) => {
  const steps = path === "" ? [] : path.split("/").map((step) => (/^\d+$/.test(step) ? Number(step) : step));
  return placeWords(page, steps, { ...WORDS, known });
};
/** What is said of a place in the widget at a number of the page. */
const inCell = (cellAt: number, way: string, known?: KnownParts) =>
  at(`templates/default/cells/${cellAt}${way === "" ? "" : `/${way}`}`, known);
const inDetails = (cellAt: number, way: string, known?: KnownParts) =>
  inCell(cellAt, `templates/default/${way}`, known);

describe("a widget in a sentence", () => {
  it("says what it does, step by step, and when it is shown — in the words of the application's own checks", () => {
    expect(inCell(0, "")).toEqual({
      title: "Go",
      kind: "Button",
      says:
        "Reads nothing. When clicked: runs reset, then writes demo.last, then writes demo.on, then runs load, then runs gone. " +
        'Shown unless demo.kind equals "big", when one of: when demo.run can go again, when demo.a is empty.',
    });
  });

  it("says what it reads, and what of that it changes itself", () => {
    expect(inCell(1, "").says).toBe("Reads demo.list. Reads and changes demo.name.");
    expect(inCell(1, "", NOTHING_KNOWN).says).toBe("Reads demo.name, demo.list.");
  });

  it("counts the widgets in it, and not those in a card in it", () => {
    expect(inCell(2, "").says).toBe("Holds 2 widgets.");
    expect(inDetails(2, "content/cells/1").says).toBe("Holds 1 widget.");
  });

  it("is the innermost one the caret is in", () => {
    expect(inDetails(2, "content/cells/1/templates/default/content/cells/0/id").title).toBe("Deep");
    expect(inDetails(2, "content/engine").title).toBe("People");
  });

  it("says where the text does not tell what it does", () => {
    expect(inCell(4, "")).toMatchObject({ title: "Lost", says: "The text does not say what it reads and does." });
  });
});

describe("what stands at the caret", () => {
  const said = (words: ReturnType<typeof at>) => ({ ...words.part, stored: words.stored });

  it.each<[string, string, string, string?]>([
    ["label", "label", "What it says."],
    ["variant", "variant", 'How it looks. One of: default, danger. Without it: "default".'],
    ["wide", "wide", "true or false."],
    ["size", "size", "A number."],
    ["note", "note", "A text."],
    ["extra", "extra", ""],
    ["colour", "colour", "Button has no “colour”."],
    ["inputs", "inputs", "It reads no data."],
    ["inputs/value", "value", "Button has no “value”."],
    ["on", "on", "What happens when it is used. It tells: clicked."],
    ["on/clicked", "clicked", "It was pressed."],
    ["on/clicked/0", "clicked", "It was pressed."],
    ["on/pressed", "pressed", "Button has no “pressed”."],
    ["on/clicked/0/call", "call", "Set the counter back."],
    ["on/clicked/0/with", "with", "The action takes nothing."],
    ["on/clicked/1/set", "set", "Where it is written.", "demo.last"],
    ["on/clicked/1/from", "from", "Which part of what happened is written: label, at. Without it: all of it."],
    ["on/clicked/2/value", "value", "What is written, whatever happened."],
    ["on/clicked/3/call", "call", 'Load the rows! Only for the page "demo".'],
    ["on/clicked/3/with", "with", "What the action is given. It takes: url."],
    ["on/clicked/3/with/url", "url", "Where from."],
    ["on/clicked/3/with/nope", "nope", "load has no “nope”."],
    ["on/clicked/4/call", "call", "There is no action “gone”."],
    ["when", "when", expect.stringMatching(/^Shown unless demo\.kind equals "big"/) as string],
    ["when/0/path", "path", "What the condition looks at.", "demo.kind"],
    ["when/0/is", "is", "The value equals the given text."],
    ["when/0/to", "to", "What it is compared with."],
    ["when/0/not", "not", "true: shown unless the condition holds."],
    ["when/1/any", "any", "It is enough that one of these holds."],
    ["when/1/any/0/path", "path", "What the condition looks at.", "demo.run"],
    ["when/1/any/0/is", "is", "The run can go again."],
    ["when/2/expression", "expression", "The condition in words, with “and”, “or”, “not” and brackets."],
    ["appear", "appear", "How it comes when its condition begins to hold: fade, zoom."],
    ["disappear", "disappear", "How it goes when its condition no longer holds: fade, zoom."],
  ])("in what the button does and is set to: %s", (way, name, says, stored) => {
    expect(said(inDetails(0, way))).toEqual({ name, says, stored });
  });

  it("is an input with the path it is read from", () => {
    expect(said(inDetails(1, "inputs"))).toMatchObject({ says: "The data it reads. It can read: value, options." });
    expect(said(inDetails(1, "inputs/value"))).toEqual({ name: "value", says: "The text in it.", stored: "demo.name" });
    expect(said(inDetails(1, "on"))).toMatchObject({ says: "What happens when it is used. It tells: changed." });
    expect(said(inDetails(2, "on"))).toMatchObject({ says: "It tells nothing that something could happen on." });
  });

  it("is what a card holds", () => {
    expect(said(inDetails(2, "content"))).toMatchObject({
      name: "content",
      says: "The widgets inside it, and where they stand.",
    });
  });

  it.each([
    ["id", "What the page, its roles and people's own versions know this widget by."],
    ["widget", "A button that emits `clicked`."],
    ["model", "Where the widget's details are kept. Places that name the same one show the same widget."],
    ["template", "Which of the widget's details are shown here."],
    ["templates", "What it reads, what it does and how it is set up."],
    ["x", "How many columns there are to its left."],
    ["y", "How many rows there are above it."],
    ["w", "How many columns wide it is."],
    ["h", "How many rows high it is."],
    ["classes", "The CSS classes of its place."],
  ])("where the widget stands: %s", (key, says) => {
    expect(inCell(0, key).part).toEqual({ name: key, says });
  });

  it("names one of the widget's details", () => {
    expect(inCell(0, "templates/default").part?.name).toBe("default");
  });

  it("says whose a kind of widget is, and that there is none of that name", () => {
    expect(inCell(1, "widget").part?.says).toBe('Only for the page "demo".');
    expect(inCell(3, "widget").part?.says).toBe("There is no widget of the kind “antd-sofa”.");
  });

  it("claims nothing where nothing is known of the application", () => {
    for (const way of ["label", "on/clicked/0/call", "on/clicked/3/with/url", "inputs/value", "colour"])
      expect(inDetails(0, way, NOTHING_KNOWN).part?.says).toBe("");
    expect(inCell(0, "widget", NOTHING_KNOWN).part?.says).toBe("");
    expect(inDetails(3, "colour").part?.says).toBe("");
  });
});

describe("what is in no widget", () => {
  it.each([
    ["", "The page", undefined, undefined],
    ["kind", "The page", "kind", "Cannot be changed here."],
    ["templates", "The page", "templates", "The versions of the page."],
    ["templates/default", "Original page", undefined, undefined],
    ["templates/default/engine", "Original page", "engine", "Cannot be changed here."],
    ["templates/small/cells", "small", undefined, undefined],
    ["widgets", "The page", "widgets", "Details that stand in no widget's place."],
    ["on", "The page", "on", "What the page does by itself: load."],
    ["on/load/0/call", "The page", "call", 'Load the rows! Only for the page "demo".'],
    ["on/load/0/with/url", "The page", "url", "Where from."],
    ["roles", "The page", "roles", "What people with a role see differently, role by role."],
    ["roles/admin", "What the admin role sees", undefined, undefined],
    ["roles/admin/view", "What the admin role sees", "view", "Which version of the page this role sees."],
    [
      "roles/admin/templates",
      "What the admin role sees",
      "templates",
      "Versions of the page that are this role's own.",
    ],
    ["roles/admin/templates/admin", "Page of the admin role", undefined, undefined],
    ["roles/admin/cells", "What the admin role sees", "cells", "What this role sees differently in single widgets."],
    [
      "roles/admin/viewCells",
      "What the admin role sees",
      "viewCells",
      "What this role sees differently in single widgets, version by version.",
    ],
  ])("is said too: %s", (path, title, name, says) => {
    const words = at(path);
    expect(words.title).toBe(title);
    expect(words.part).toEqual(name === undefined ? undefined : { name, says });
  });

  it("says what the page does by itself", () => {
    expect(at("on/load").says).toBe("When load: runs load.");
    expect(at("on/load").part?.says).toMatch(/^Fired once when the page has opened/);
  });

  it("is a widget all the same where a role says something of it, or its details stand apart", () => {
    expect(at("roles/admin/cells/go")).toMatchObject({ title: "Go", kind: "Button" });
    expect(at("roles/admin/cells/go/view").part?.says).toBe("Which of the widget's details this role sees.");
    expect(at("roles/admin/cells/go/settings/default").part).toEqual({
      name: "default",
      says: "What is set differently for this role.",
    });
    expect(at("roles/admin/cells/go/settings/default/variant").part?.says).toMatch(/^How it looks\./);
    expect(at("roles/admin/viewCells/admin/go/settings/default/wide").part?.says).toBe("true or false.");
    expect(at("widgets/widgets.lost/spare/label")).toMatchObject({ title: "Lost", part: { says: "What it says." } });
  });
});

it("finds what the text says, and nothing that only an object of the language has", () => {
  expect(valueAt({ a: [{ b: 1 }] }, ["a", 0, "b"])).toBe(1);
  expect(valueAt({ a: {} }, ["a", "constructor"])).toBeUndefined();
  expect(valueAt({ a: [1] }, ["a", "length"])).toBeUndefined();
});

describe("what stands at a store path now", () => {
  it.each([
    [undefined, "nothing"],
    [null, "null"],
    [3, "3"],
    ["Ann", '"Ann"'],
    ["", '""'],
    ["x".repeat(60), `"${"x".repeat(39)}…`],
    [[1, 2], "a list of 2"],
    [{}, "{}"],
    [{ a: 1, b: 2 }, "an object with a, b"],
    [{ a: 1, b: 2, c: 3, d: 4, e: 5 }, "an object with a, b, c, d, …"],
  ])("is said shortly: %j", (value, says) => {
    expect(storedWords("demo.x", value, labels)).toBe(`At demo.x there is now ${says}.`);
  });
});

it("a host's own word for the bar is none for the text: no two of them have one name", () => {
  const bar = Object.keys(DEFAULT_CUSTOMIZE_TEXTS.labels);
  const own = Object.keys(DEFAULT_STRUCTURE_LABELS).filter((name) => !(name in DEFAULT_TEXT_LABELS));
  expect(own.filter((name) => bar.includes(name))).toEqual([]);
});
