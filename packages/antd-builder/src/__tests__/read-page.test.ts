/**
 * The whole page's text as a person reads it: what each widget is called and where its details stand, also inside a
 * card and in the part of a role; what the versions and roles are called; and what is put away when the text opens.
 */
import { describe, expect, it } from "vitest";
import { DEFAULT_TEXT_LABELS } from "@wirework/text-editor/components";
import { textsOf } from "../customize-texts";
import { namesIn, putAwayFirst, putAwayWords, readPage } from "../read-page";
import { DEFAULT_STRUCTURE_LABELS } from "../structure-texts";
import { cellTitle } from "../widget-words";

const labels = { ...DEFAULT_TEXT_LABELS, ...DEFAULT_STRUCTURE_LABELS };
const read = (path: string) => (path === "user.title" ? "Administrator" : undefined);
const WORDS = {
  texts: textsOf(undefined),
  labels,
  cellTitle: (id: string, cell: { widget: string; viewModel?: unknown }) => cellTitle(id, cell, read),
};

const cell = (id: string, details?: object, more: object = {}) => ({
  id,
  widget: "antd-button",
  model: `widgets.${id}`,
  template: "default",
  ...(details === undefined ? {} : { templates: { default: details } }),
  ...more,
});
const PAGE = {
  templates: {
    default: {
      engine: "list",
      cells: [
        cell("reset", { label: "Reset counter" }),
        cell("tag", { inputs: { text: "user.title" } }, { widget: "antd-tag" }),
        cell("card", { title: "People", content: { cells: [cell("inner", { label: "Invite" }), cell("reset")] } }),
        cell("later"),
        cell("lost"),
      ],
    },
    mine: { engine: "list", cells: [cell("reset")] },
  },
  widgets: { "widgets.later": { default: { label: "Spare" } } },
  roles: {
    admin: { templates: { admin: { engine: "list", cells: [cell("later")] }, other: { cells: [] } } },
    qa: { view: "mine" },
  },
};
const page = (value: unknown = PAGE) => {
  const found = readPage(JSON.stringify(value));
  if (found === undefined) throw new Error("this is no page");
  return found;
};
const names = () => Object.fromEntries(namesIn(page(), WORDS).map(({ at, ...said }) => [at.join("."), said]));
const inOriginal = (...at: (string | number)[]) => ["templates", "default", "cells", ...at].join(".");

describe("the names in the text", () => {
  it("are what a widget says on the page, with its kind — inside a card too, and where the data says it", () => {
    expect(names()[inOriginal(0)]).toEqual({ name: "Reset counter", note: "Button" });
    expect(names()[inOriginal(1)]).toEqual({ name: "Administrator", note: "Tag" });
    expect(names()[inOriginal(2, "templates.default.content.cells.0")]).toEqual({ name: "Invite", note: "Button" });
  });

  it("say of a widget that is only mentioned where its details are, before it or after it", () => {
    const above = { name: "Reset counter", note: "details above", quiet: true };
    expect(names()[inOriginal(2, "templates.default.content.cells.1")]).toEqual(above);
    expect(names()["templates.mine.cells.0"]).toEqual(above);
    expect(names()[inOriginal(3)]).toEqual({ name: "Spare", note: "details below", quiet: true });
    expect(names()["roles.admin.templates.admin.cells.0"]).toEqual({
      name: "Spare",
      note: "details above",
      quiet: true,
    });
  });

  it("are a widget's id in words where nothing says more", () => {
    expect(names()[inOriginal(4)]).toEqual({ name: "Lost", note: "Button" });
  });

  it("are the bar's own for a version, and say whose part is a role's", () => {
    expect(names()["templates.default"]).toEqual({ name: "Original page" });
    expect(names()["templates.mine"]).toEqual({ name: "mine" });
    expect(names()["roles.admin"]).toEqual({ name: "What the admin role sees" });
    expect(names()["roles.admin.templates.admin"]).toEqual({ name: "Page of the admin role" });
    expect(names()["roles.qa"]).toEqual({ name: "What the qa role sees" });
  });

  it("are none of a text that is no page, whatever it is", () => {
    for (const text of ["", "{", "[]", "null", '"page"']) expect(readPage(text)).toBeUndefined();
    const odd = { templates: null, widgets: [1], roles: { admin: null, qa: { templates: "none" } } };
    expect(namesIn(page(odd), WORDS).map(({ name }) => name)).toEqual([
      "What the admin role sees",
      "What the qa role sees",
    ]);
  });
});

describe("what is put away first", () => {
  it("is every version and every role but the one that is changed, a role as one", () => {
    expect(putAwayFirst(page(), ["templates", "default"])).toEqual([
      ["templates", "mine"],
      ["roles", "admin"],
      ["roles", "qa"],
    ]);
    expect(putAwayFirst(page(), ["roles", "admin", "templates", "admin"])).toEqual([
      ["templates", "default"],
      ["templates", "mine"],
      ["roles", "admin", "templates", "other"],
      ["roles", "qa"],
    ]);
  });

  it("says how many widgets are in it, and nothing of what has none", () => {
    const { widgets } = page();
    const all = namesIn(page(), WORDS);
    const said = (count: number) => {
      const found = readPage(JSON.stringify(PAGE));
      if (found === undefined) throw new Error("this is no page");
      const its = namesIn(found, WORDS);
      const parts = its.length - found.widgets.length;
      return putAwayWords(its.slice(0, parts + count), found.widgets, labels);
    };
    expect(said(0)).toBeUndefined();
    expect(said(1)).toBe("1 widget");
    expect(said(3)).toBe("3 widgets");
    expect(widgets).toHaveLength(all.length - 6);
  });
});
