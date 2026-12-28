/**
 * A page file IMPORTED: what another admin exported takes the page's place —
 * and a file that is not this page, writes outside the widgets, writes at,
 * below or above what the page did not hold, is of a newer format or breaks
 * the page is refused with the reason.
 */
import { describe, expect, it } from "vitest";
import { z } from "zod";
import {
  widgetBindingsSchema,
  type AnyWidgetDefinition,
  type PageFile,
  type ViewModels,
  type WidgetEvents,
} from "@wirework/schema";
import {
  createMigrations,
  defineMigration,
  exportPageFile,
  importPageFile,
  pageFile,
  pageFileModels,
  renameWidget,
} from "../index";
import { cell, counter, enginesWith, listEngine, registryWith } from "./fixtures";

const layout = (cells: unknown[]) => ({ engine: "list", cells });
const registry = registryWith(counter);
const layoutEngines = enginesWith(listEngine);
const templates = { default: { inputs: { value: "demo.n" }, on: { changed: [{ set: "demo.n" }] } } };

/** The exporting admin's tree: the page with two widgets, the second in the admin's own view only. */
const theirs: ViewModels = {
  pages: { demo: { default: layout([cell({ id: "a", model: "widgets.demo.a" })]) } },
  roles: {
    admin: {
      pages: {
        demo: {
          view: "admin",
          templates: {
            admin: layout([cell({ id: "a", model: "widgets.demo.a" }), cell({ id: "b", model: "widgets.demo.b" })]),
          },
        },
      },
    },
  },
  widgets: { demo: { a: templates, b: templates } },
};
/** The importing admin's: the same page as it started, and another page beside it. */
const mine: ViewModels = {
  pages: {
    demo: { default: layout([cell({ id: "old", model: "widgets.demo.old" })]) },
    other: { default: layout([cell({ id: "o", model: "widgets.other.o" })]) },
  },
  widgets: { demo: { old: templates }, other: { o: templates } },
};

const input = { viewModels: mine, registry, layoutEngines };
const exported = (viewModels: ViewModels = theirs): PageFile => {
  const file = pageFile({ viewModels, registry, layoutEngines }, "demo");
  if (file === undefined) throw new Error("no page");
  return file;
};
const text = (file: unknown): string => JSON.stringify(file);

describe("importPageFile", () => {
  it("puts the exported page in place of this one — its views, the role's own and the widgets — and leaves other pages alone", () => {
    const result = importPageFile(input, "demo", exportPageFile(exported()));
    if ("problem" in result) throw new Error(result.problem);
    expect(result.viewModels.pages["demo"]).toEqual(theirs.pages["demo"]);
    expect(result.viewModels.roles).toEqual(theirs.roles);
    expect(result.viewModels.widgets["demo"]).toMatchObject({ a: templates, b: templates });
    expect(result.viewModels.pages["other"]).toBe(mine.pages["other"]);
    expect(result.viewModels.widgets["other"]).toBe(mine.widgets["other"]);
    expect(result.warnings).toEqual([]);
  });

  it("names every model path a file writes", () => {
    expect(pageFileModels(exported())).toEqual(["widgets.demo.a", "widgets.demo.b"]);
  });

  it("refuses what is not a page file, and a file of another page", () => {
    expect(importPageFile(input, "demo", "{")).toMatchObject({ problem: expect.stringMatching(/^not JSON/) });
    expect(importPageFile(input, "demo", "{}")).toMatchObject({ problem: expect.stringMatching(/^not a page file/) });
    expect(importPageFile(input, "other", text(exported()))).toEqual({
      problem: 'the file is the page "demo", and this is the page "other"',
    });
  });

  it("refuses a file that writes outside the widgets, or over a template this page did not hold", () => {
    const outside = { ...exported(), widgets: { "roles.admin": { pages: {} } } };
    expect(importPageFile(input, "demo", text(outside))).toEqual({
      problem: 'the file writes outside the widgets: "roles.admin"',
    });
    const foreign = { ...exported(), widgets: { "widgets.other.o": { default: {} } } };
    expect(importPageFile(input, "demo", text(foreign))).toEqual({
      problem: 'the file replaces the widget template "widgets.other.o", which this page did not hold',
    });
    // A template the page DID hold is the page's to replace.
    const changed = { default: { ...templates.default, inputs: { value: "demo.m" } } };
    const own = { ...exported(mine), widgets: { "widgets.demo.old": changed } };
    expect(importPageFile(input, "demo", text(own))).toMatchObject({
      viewModels: { widgets: { demo: { old: changed } } },
    });
  });

  it("refuses a file that would leave the page with an error it did not have", () => {
    const broken = { ...exported(), widgets: { "widgets.demo.a": templates } };
    expect(importPageFile(input, "demo", text(broken))).toMatchObject({
      problem: expect.stringMatching(/^the page would not work — .*widgets\.demo\.b/),
    });
  });

  it("refuses a file saved by a newer version, and brings an older one forward", () => {
    const migrations = createMigrations();
    migrations.register(defineMigration({ owner: "app", to: 2, cell: renameWidget("old-counter", "counter") }));
    const newer = { ...exported(), versions: { app: 3 } };
    expect(importPageFile({ ...input, migrations }, "demo", text(newer))).toMatchObject({
      problem: expect.stringMatching(/^the file was saved by a newer version/),
    });
    // Format 1: the widget still by its old name.
    const old = JSON.parse(text(exported()).replaceAll('"widget":"counter"', '"widget":"old-counter"')) as PageFile;
    const result = importPageFile({ ...input, migrations }, "demo", text(old));
    if ("problem" in result) throw new Error(result.problem);
    expect(result.viewModels.versions).toEqual({ app: 2 });
    expect(JSON.stringify(result.viewModels.pages["demo"])).not.toContain("old-counter");
    // Without the steps, a file of another format is not guessed at.
    const stamped = { ...exported(), versions: { app: 2 } };
    expect(importPageFile(input, "demo", text(stamped))).toMatchObject({
      problem: expect.stringMatching(/newer version/),
    });
  });
});

/** A widget that may have a reaction and need not: a page can be given one without an error. */
const pressed = { pressed: { description: "pressed", payload: z.object({}) } } satisfies WidgetEvents;
const link: AnyWidgetDefinition = {
  type: "link",
  io: { inputs: {} },
  events: pressed,
  viewModel: widgetBindingsSchema({ inputs: {} }, pressed),
  component: () => null,
};

describe("importPageFile writes only what is its own page's", () => {
  const blank = { default: {} };
  /** This page and another one; both show one template, a cell of each points at nothing, and a removed cell left a template behind. */
  const tree: ViewModels = {
    versions: { app: 2 },
    pages: {
      demo: {
        default: layout([
          cell({ id: "own", widget: "link", model: "widgets.demo.own" }),
          cell({ id: "missing", widget: "link", model: "widgets.demo.missing" }),
          cell({ id: "shared", widget: "link", model: "widgets.shared" }),
        ]),
      },
      other: {
        default: layout([
          cell({ id: "go", widget: "link", model: "widgets.other.go" }),
          cell({ id: "missing", widget: "link", model: "widgets.other.missing" }),
          cell({ id: "shared", widget: "link", model: "widgets.shared" }),
        ]),
      },
    },
    widgets: { demo: { own: blank }, other: { go: blank, left: blank }, shared: blank },
  };
  const migrations = createMigrations();
  migrations.register(defineMigration({ owner: "app", to: 2, cell: renameWidget("old-link", "link") }));
  const reaction = { pressed: [{ set: "demo.n", value: 1 }] };

  /** A file of the page with these widgets, and a cell for each of `cells`. */
  const withWidgets = (widgets: Record<string, unknown>, cells: string[] = ["widgets.demo.own"]) => ({
    kind: "wirework-page",
    version: 1,
    page: "demo",
    templates: { default: layout(cells.map((model, at) => cell({ id: `c${at}`, widget: "link", model }))) },
    widgets,
  });
  const into = (viewModels: ViewModels) => ({ viewModels, registry: registryWith(link), layoutEngines, migrations });
  const imported = (file: object) => importPageFile(into(tree), "demo", text(file));

  // The same answer for a file of today's data format and for one that is brought forward — cut anew — on the way.
  describe.each([
    ["of this data format", { versions: { app: 2 } }],
    ["of an older one, without a stamp", {}],
  ])("a file %s", (_name, stamp) => {
    const problemOf = (widgets: Record<string, PageFile["widgets"][string] | undefined>, cells?: string[]) => {
      const result = imported({ ...withWidgets({ "widgets.demo.own": blank, ...widgets }, cells), ...stamp });
      return "problem" in result ? result.problem : undefined;
    };
    const changes = (held: string, path: string) =>
      `the file changes the widget template "${held}", which this page did not hold: it writes "${path}"`;
    const replaces = (path: string) => `the file replaces the widget template "${path}", which this page did not hold`;

    it("regression: is refused where it writes below another page's template, with nothing there yet", () => {
      for (const path of ["widgets.other.go.default.on", "widgets.other.go.second"]) {
        expect(problemOf({ [path]: reaction })).toBe(changes("widgets.other.go", path));
        // A cell of the file that points there makes it no more the page's.
        expect(problemOf({ [path]: reaction }, ["widgets.demo.own", path])).toBe(changes("widgets.other.go", path));
      }
    });

    it("is refused at another page's template and above it", () => {
      expect(problemOf({ "widgets.other.go": blank })).toBe(replaces("widgets.other.go"));
      expect(problemOf({ "widgets.other": { go: {} } })).toBe(replaces("widgets.other"));
    });

    it("regression: is refused where a cell of another page points at nothing: it would show there", () => {
      expect(problemOf({ "widgets.other.missing": blank })).toBe(replaces("widgets.other.missing"));
      expect(problemOf({ "widgets.other.missing.default": {} })).toBe(
        changes("widgets.other.missing", "widgets.other.missing.default"),
      );
    });

    it("regression: is refused inside a template that no page uses", () => {
      expect(problemOf({ "widgets.other.left": blank })).toBe(replaces("widgets.other.left"));
      expect(problemOf({ "widgets.other.left.default.on": reaction })).toBe(
        changes("widgets.other.left", "widgets.other.left.default.on"),
      );
    });

    it("regression: is refused where it writes a piece of a template by itself, its own page's too", () => {
      const piece = (whole: string, path: string) =>
        `the file writes "${path}" by itself, a part of the widget template "${whole}": a template is written whole`;
      const added = { "widgets.demo.own.default.on": reaction };
      expect(problemOf(added)).toBe(piece("widgets.demo.own", "widgets.demo.own.default.on"));
      // The template itself is not in the file, nor is a cell with it.
      expect(problemOf({ ...added, "widgets.demo.own": undefined }, [])).toBe(
        piece("widgets.demo.own", "widgets.demo.own.default.on"),
      );
      expect(problemOf({ "widgets.shared.default.on": reaction })).toBe(
        piece("widgets.shared", "widgets.shared.default.on"),
      );
      expect(problemOf({ "widgets.demo.new.default.on": reaction, "widgets.demo.new": blank })).toBe(
        piece("widgets.demo.new", "widgets.demo.new.default.on"),
      );
      expect(problemOf({ "widgets.demo.new.default.on": reaction }, ["widgets.demo.new"])).toBe(
        piece("widgets.demo.new", "widgets.demo.new.default.on"),
      );
    });

    it("is refused where its cell takes a whole group for its template", () => {
      expect(problemOf({ "widgets.other.new": blank }, ["widgets.other"])).toBeDefined();
    });

    it("regression: is refused, not thrown at, for a path nothing can be written at", () => {
      for (const path of ["widgets.__proto__.x", "widgets.demo.constructor", "widgets.", "widgets.demo.a b"]) {
        expect(problemOf({ [path]: blank })).toContain(`the file cannot be read into the page — Path "${path}"`);
      }
    });

    it("is taken with the page's own widgets and with new ones that nobody holds, beside another page's too", () => {
      const paths = [
        "widgets.demo.own",
        "widgets.demo.missing",
        "widgets.demo.new",
        "widgets.new",
        "widgets.other.new",
      ];
      const widgets = Object.fromEntries(paths.map((path) => [path, { default: { on: reaction } }]));
      const result = imported({ ...withWidgets(widgets, paths), ...stamp });
      if ("problem" in result) throw new Error(result.problem);
      expect(result.warnings).toEqual([]);
      expect([...pageFileModels(result.file)].sort()).toEqual([...paths].sort());
      expect(result.viewModels.widgets["other"]).toEqual({
        go: blank,
        left: blank,
        new: { default: { on: reaction } },
      });
    });
  });

  it("holds what an older file BECOMES to the same rule: a step may move what a cell points at", () => {
    const moving = createMigrations();
    const model = (path: unknown) => (path === "widgets.other.new" ? "widgets.other" : path);
    moving.register(
      defineMigration({ owner: "app", to: 2, cell: (held) => ({ ...held, model: model(held["model"]) }) }),
    );
    const file = withWidgets({ "widgets.other.new": blank }, ["widgets.other.new"]);
    expect(
      importPageFile(
        { viewModels: tree, registry: registryWith(link), layoutEngines, migrations: moving },
        "demo",
        text(file),
      ),
    ).toEqual({ problem: 'the file replaces the widget template "widgets.other", which this page did not hold' });
  });

  /** The tree with one cell more on this page, or with a reaction of this page. */
  const treeWith = (more: { model?: string; value?: unknown }): ViewModels => ({
    ...tree,
    pages: {
      ...tree.pages,
      demo: {
        ...tree.pages["demo"],
        second: layout(more.model === undefined ? [] : [cell({ id: "more", widget: "link", model: more.model })]),
      },
    },
    on: more.value === undefined ? {} : { demo: { load: [{ set: "demo.n", value: more.value }] } },
  });
  const looksLikeACell = (model: string) => cell({ id: "x", widget: "link", model });
  /** A page's own export, with a new widget beside its own where one is named. */
  const exportOf = (viewModels: ViewModels, page: string, added?: string) => {
    const file = pageFile(into(viewModels), page);
    if (file === undefined) throw new Error("no page");
    return { ...file, widgets: { ...file.widgets, ...(added === undefined ? {} : { [added]: blank }) } };
  };

  const taken = (viewModels: ViewModels, page: string, added?: string) => {
    const file = exportOf(viewModels, page, added);
    expect(importPageFile(into(viewModels), page, text(file))).toMatchObject({ file, warnings: [] });
  };

  it("regression: a value that looks like a cell keeps no page from its own export, nor from a new widget", () => {
    for (const model of ["widgets", "widgets.other", "widgets.other.go.default"]) {
      const viewModels = treeWith({ value: looksLikeACell(model) });
      for (const page of ["demo", "other"]) {
        taken(viewModels, page);
        taken(viewModels, page, `widgets.${page}.new`);
      }
    }
  });

  it("regression: a cell that points at a group by mistake keeps no page from its own export", () => {
    const viewModels = treeWith({ model: "widgets.other" });
    taken(viewModels, "demo");
    taken(viewModels, "demo", "widgets.demo.new");
    taken(viewModels, "other");
  });

  it("regression: a value that looks like a cell makes no template the page's", () => {
    const path = "widgets.other.go.default.on";
    const file = withWidgets({ "widgets.demo.own": blank, [path]: reaction });
    expect(importPageFile(into(treeWith({ value: looksLikeACell("widgets.other.go") })), "demo", text(file))).toEqual({
      problem: `the file changes the widget template "widgets.other.go", which this page did not hold: it writes "${path}"`,
    });
  });

  it("regression: is refused where only a role's own version of another page's card points", () => {
    const content = layout([
      cell({ id: "in", widget: "link", model: "widgets.other.inner", template: "small" }),
      cell({ id: "missing", widget: "link", model: "widgets.other.later" }),
    ]);
    const viewModels: ViewModels = {
      ...tree,
      roles: { admin: { pages: { other: { cells: { card: { settings: { default: { content } } } } } } } },
      widgets: { ...tree.widgets, other: { go: blank, inner: { small: {} } } },
    };
    const problemOf = (path: string, held: PageFile["widgets"][string]) =>
      importPageFile(into(viewModels), "demo", text(withWidgets({ "widgets.demo.own": blank, [path]: held })));
    expect(problemOf("widgets.other.inner.small.on", reaction)).toEqual({
      problem:
        'the file changes the widget template "widgets.other.inner", which this page did not hold: it writes "widgets.other.inner.small.on"',
    });
    expect(problemOf("widgets.other.later", blank)).toEqual({
      problem: 'the file replaces the widget template "widgets.other.later", which this page did not hold',
    });
  });

  describe.each([
    ["a value", "few"],
    ["an object", { from: 1 }],
    ["an object with a default of its own", { default: { from: 1 } }],
  ])('a widget with a setting called "default", %s', (_name, value) => {
    const choice: AnyWidgetDefinition = {
      type: "choice",
      io: { inputs: {} },
      events: {},
      viewModel: widgetBindingsSchema({ inputs: {} }, {}).extend({
        label: z.string().optional(),
        default: z.unknown().optional(),
      }),
      component: () => null,
    };
    const at = (id: string, model: string, template: string) => cell({ id, widget: "choice", model, template });
    const held = { default: value };
    const viewModels: ViewModels = {
      pages: {
        demo: {
          default: layout([at("own", "widgets.demo.own", "default"), at("small", "widgets.demo.small", "small")]),
        },
        other: {
          default: layout([at("go", "widgets.other.go", "default"), at("small", "widgets.other.small", "small")]),
        },
      },
      widgets: {
        demo: { own: { default: held }, small: { small: held } },
        other: { go: { default: held }, small: { small: held } },
      },
    };
    const checked = { viewModels, registry: registryWith(choice), layoutEngines };
    const withMore = (widgets: PageFile["widgets"]) => {
      const file = pageFile(checked, "demo");
      if (file === undefined) throw new Error("no page");
      return importPageFile(checked, "demo", text({ ...file, widgets: { ...file.widgets, ...widgets } }));
    };

    it("regression: is changed by its own page's file", () => {
      const changed = { ...held, label: "Changed" };
      const widgets = { "widgets.demo.own": { default: changed }, "widgets.demo.small": { small: changed } };
      expect(withMore(widgets)).toMatchObject({
        viewModels: { widgets: { demo: { own: { default: changed }, small: { small: changed } } } },
        warnings: [],
      });
    });

    it("regression: is given no second template by another page's file", () => {
      for (const path of ["widgets.other.go", "widgets.other.small"]) {
        expect(withMore({ [`${path}.second`]: { label: "Added" } })).toEqual({
          problem: `the file changes the widget template "${path}", which this page did not hold: it writes "${path}.second"`,
        });
      }
    });
  });

  it("leaves a template that stands inside another one to the page that shows it", () => {
    const outer = { default: { on: reaction }, inner: { default: {} } };
    const viewModels: ViewModels = {
      ...tree,
      pages: {
        demo: { default: layout([cell({ id: "outer", widget: "link", model: "widgets.demo.outer" })]) },
        other: { default: layout([cell({ id: "inner", widget: "link", model: "widgets.demo.outer.inner" })]) },
      },
      widgets: { demo: { outer } },
    };
    const changed = (page: string, path: string, held: PageFile["widgets"][string]) => {
      const file = exportOf(viewModels, page);
      return importPageFile(into(viewModels), page, text({ ...file, widgets: { [path]: held } }));
    };
    expect(changed("demo", "widgets.demo.outer", { ...outer, default: {} })).toMatchObject({ warnings: [] });
    expect(changed("other", "widgets.demo.outer.inner", { default: { on: reaction } })).toMatchObject({ warnings: [] });
    expect(changed("demo", "widgets.demo.outer", { ...outer, inner: { default: { on: reaction } } })).toEqual({
      problem: 'the file changes the widget template "widgets.demo.outer.inner", which this page did not hold',
    });
    expect(changed("other", "widgets.demo.outer", { ...outer, default: {} })).toEqual({
      problem: 'the file replaces the widget template "widgets.demo.outer", which this page did not hold',
    });
    expect(changed("other", "widgets.demo.outer.default.on", {})).toEqual({
      problem: 'the file replaces the widget template "widgets.demo.outer.default.on", which this page did not hold',
    });
  });

  it("leaves what is not the page's as it was, also where a cell of the page points at the group it stands in", () => {
    const viewModels = treeWith({ model: "widgets.other" });
    const file = exportOf(viewModels, "demo");
    const other = { ...file.widgets["widgets.other"], go: { default: { on: reaction } } };
    const changed = { ...file, widgets: { ...file.widgets, "widgets.other": other } };
    expect(importPageFile(into(viewModels), "demo", text(changed))).toEqual({
      problem: 'the file changes the widget template "widgets.other.go", which this page did not hold',
    });
  });
});
