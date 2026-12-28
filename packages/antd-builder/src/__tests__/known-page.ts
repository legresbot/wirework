/** A page with every kind of place a page's text has, and what its application has: for the words about them, and for what is offered there. */
import type { KnownParts } from "../page-words";
import { readPage } from "../read-page";

export const KNOWN: KnownParts = {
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
    {
      type: "runs-chart",
      description: "What another page draws for itself",
      contains: [],
      inputs: [],
      events: [],
      settings: [],
      scope: 'the page "runs"',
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
    { name: "runs/retry", description: "Starts a run again", params: [], scope: 'the page "runs"' },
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
export const PAGE = {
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

export const page = readPage(JSON.stringify(PAGE)) ?? { value: {}, widgets: [], parts: [] };
