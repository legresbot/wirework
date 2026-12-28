/** The whole page as text (doc/ADR/0033-page-structure-as-text.md, "The whole page"): read back, and whose it is. */
import { describe, expect, it } from "vitest";
import { importPageFile, pageFileInPlace, validateViewModels, type PageVersion } from "@wirework/engine";
import type { PageViewModel, ViewModels } from "@wirework/schema";
import { DEFAULT_BUILDER_NAMING } from "../naming";
import type { EditContext, EditTarget } from "../page-edits";
import { reachOf } from "../page-reach";
import { inOwnForm, pageTextReader, wholePageText, type PageTextChange } from "../page-text";
import type { EditableTrees } from "../use-commit";
import { actions, box, counter, dial, enginesWith, gridEngine, listEngine, registryWith } from "./fixtures";

/** What a file or a tree says, of whatever shape: a test reads and writes it as a person does. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Loose = any;

const registry = registryWith(counter, dial, box);
const layoutEngines = enginesWith(listEngine, gridEngine);
const checks = { actions: actions(), predicates: undefined, appearances: undefined, migrations: undefined };

const cellOf = (id: string, widget: string, model = `widgets.demo.${id}`, template = "default") => ({
  id,
  widget,
  model,
  template,
});
const list = (...cells: ReturnType<typeof cellOf>[]): PageViewModel => ({ engine: "list", cells }) as PageViewModel;
const counting = (label: string) => ({
  label,
  inputs: { value: "demo.count" },
  on: { changed: [{ set: "demo.count" }] },
});

const levelled = (label: string) => ({ label, inputs: { value: "demo.level" } });

/**
 * A page with everything in it: a card in a card, a second version, a widget another page has too, one the builder
 * made, two roles — one with a version of its own, one that is given another template of the inner card, and in it a
 * widget nobody else sees.
 */
const trees = (): EditableTrees => ({
  viewModels: {
    pages: {
      demo: {
        default: list(
          cellOf("title", "dial"),
          cellOf("card", "box"),
          cellOf("custom-1", "counter", "widgets.custom.custom-1"),
        ),
        compact: list(cellOf("title", "dial")),
      },
      other: { default: list(cellOf("o", "counter", "widgets.other.o"), cellOf("title", "dial")) },
    },
    widgets: {
      demo: {
        title: { default: levelled("Level") },
        card: { default: { title: "Outer", content: list(cellOf("inner", "box")) } },
        inner: {
          default: { title: "Inner", content: list(cellOf("count", "counter")) },
          manager: { title: "Inner", content: list(cellOf("approve", "counter"), cellOf("count", "counter")) },
        },
        count: { default: counting("Count") },
        approve: { default: counting("Approve") },
        audit: { default: counting("Audit") },
      },
      custom: { "custom-1": { default: counting("Placed") } },
      other: {
        o: {
          default: { label: "Elsewhere", inputs: { value: "demo.other" }, on: { changed: [{ set: "demo.other" }] } },
        },
      },
    },
    roles: {
      admin: {
        pages: {
          demo: {
            view: "admin",
            templates: { admin: list(cellOf("title", "dial"), cellOf("audit", "counter")) },
            cells: { title: { settings: { default: { label: "Level for admins" } } } },
          },
          other: { cells: { o: { settings: { default: { label: "Mine" } } } } },
        },
      },
      manager: { pages: { demo: { cells: { "card/inner": { view: "manager" } } } } },
    },
    on: { demo: { load: [{ set: "demo.opened", value: true }] } },
  } as unknown as ViewModels,
  userViewModels: {},
});

const contextOf = (target: EditTarget, view: string): EditContext => ({
  registry,
  layoutEngines,
  page: "demo",
  at: undefined,
  target,
  roles: typeof target === "object" ? [target.role] : undefined,
  naming: DEFAULT_BUILDER_NAMING,
  view,
});

interface Session {
  target?: EditTarget;
  first?: PageVersion;
  shown?: EditableTrees;
  saved?: EditableTrees;
}
const EVERYONE: Session = { target: "base", first: { view: "default" } };
const ADMIN: Session = { target: { role: "admin" }, first: { view: "admin", role: "admin" } };
const MANAGER: Session = { target: { role: "manager" }, first: { view: "default" } };

function opened({ target = "base", first = { view: "default" }, saved = trees(), shown = saved }: Session) {
  const past = shown === saved ? [saved] : [saved, shown];
  const input = { ctx: contextOf(target, first.view), shown, past, saved, first, checks };
  const text = wholePageText(input.ctx, shown, first) ?? "";
  const read = pageTextReader(input);
  return { input, text, read, shown, past };
}

/** The page's text with something done to what it says. */
const changedText = (text: string, edit: (file: Loose) => void): string => {
  const file = JSON.parse(text) as Loose;
  edit(file);
  return JSON.stringify(file);
};
/** The cell of an id in a layout of the text. */
const inText = (layout: Loose, id: string): Loose => layout.cells.find((cell: { id: string }) => cell.id === id);

function edited(session: Session, edit: (file: Loose) => void) {
  const { read, text, shown, past } = opened(session);
  const reading = read(changedText(text, edit));
  if (reading.problem !== undefined) throw new Error(JSON.stringify(reading.problem));
  const { change } = reading;
  return { change, next: change === undefined ? shown : change.op(shown, past) };
}
const problemOf = (session: Session, edit: (file: Loose) => void) => {
  const { read, text } = opened(session);
  return read(changedText(text, edit)).problem;
};
const change = (session: Session, edit: (file: Loose) => void): PageTextChange => {
  const { change: found } = edited(session, edit);
  if (found === undefined) throw new Error("nothing changed");
  return found;
};

describe("the text", () => {
  it("has a cell's numbers beside each other, what is short on one line, and a cell and a layout never", () => {
    const source = trees();
    source.viewModels.pages["demo"] = {
      default: { engine: "list", cells: [{ ...cellOf("title", "dial"), x: 0, y: 3, w: 4, h: 2, label: "a" }] } as never,
    };
    const text = wholePageText(contextOf("base", "default"), source, { view: "default" }) ?? "";
    expect(text).toContain('          "x": 0, "y": 3, "w": 4, "h": 2,\n          "label": "a",\n');
    expect(text).toContain('              "inputs": { "value": "demo.level" }\n');
    expect(text).toContain(
      '    "default": {\n      "engine": "list",\n      "cells": [\n        {\n          "id": "title",\n',
    );
  });

  it.each([EVERYONE, ADMIN, MANAGER])("says what the page is: read back it is no change (%o)", (session) => {
    const { read, text } = opened(session);
    expect(read(text)).toEqual({});
    // … in whatever order its keys are and whatever spacing.
    expect(read(JSON.stringify(JSON.parse(text)))).toEqual({});
  });
});

describe("what a text changes", () => {
  it("one setting of a widget inside a card in a card, and nothing else in the tree", () => {
    const { next } = edited(EVERYONE, (file) => {
      const inner = inText(inText(file.templates.default, "card").templates.default.content, "inner");
      inText(inner.templates.default.content, "count").templates.default.label = "Counted";
    });
    const expected = trees();
    (expected.viewModels.widgets["demo"] as Loose).count.default.label = "Counted";
    expect(next).toEqual(expected);
  });

  it("a version, a role's part, the page's reactions: each alone", () => {
    const { next } = edited(EVERYONE, (file) => {
      file.templates.compact.cells.push(cellOf("card", "box"));
      file.roles.admin.cells.title.settings.default.label = "Admins";
      file.roles.manager.view = "compact";
      file.on.load[0].value = false;
    });
    const expected = trees();
    (expected.viewModels.pages["demo"] as Loose).compact.cells.push(cellOf("card", "box"));
    (expected.viewModels.roles as Loose).admin.pages.demo.cells.title.settings.default.label = "Admins";
    (expected.viewModels.roles as Loose).manager.pages.demo.view = "compact";
    (expected.viewModels.on as Loose).demo.load[0].value = false;
    expect(next).toEqual(expected);
  });

  it("keeps the order in which the page's versions are stored, though the changed one stands first in the text", () => {
    const first = { view: "compact" };
    const { next } = edited({ first }, (file) => {
      expect(Object.keys(file.templates)).toEqual(["compact", "default"]);
      file.templates.compact.cells = [];
      file.templates.third = { engine: "list", cells: [] };
    });
    expect(Object.keys(next.viewModels.pages["demo"] ?? {})).toEqual(["default", "compact", "third"]);
  });

  it("a part left out is gone: a version, the reactions, what a role says", () => {
    const { next } = edited(EVERYONE, (file) => {
      delete file.templates.compact;
      delete file.on;
      delete file.roles.manager;
      delete file.roles.admin.cells;
    });
    expect(Object.keys(next.viewModels.pages["demo"] ?? {})).toEqual(["default"]);
    expect(next.viewModels.on).toEqual({});
    expect(next.viewModels.roles?.["manager"]?.pages).toEqual({});
    expect(Object.keys(next.viewModels.roles?.["admin"]?.pages?.["demo"] ?? {})).toEqual(["view", "templates"]);
    // What the role has on another page is not this page's.
    expect(next.viewModels.roles?.["admin"]?.pages?.["other"]).toEqual(
      trees().viewModels.roles?.["admin"]?.pages?.["other"],
    );
  });

  it("is what Import makes of the same text, as somebody else who saved another part meanwhile left it", () => {
    const { read, text, shown } = opened(EVERYONE);
    const typed = changedText(text, (file) => {
      inText(file.templates.default, "title").templates.default.label = "Volume";
      file.templates.compact.cells.push(cellOf("custom-1", "counter", "widgets.custom.custom-1"));
    });
    const imported = importPageFile(
      { viewModels: shown.viewModels, registry, layoutEngines, ...checks },
      "demo",
      typed,
    );
    if ("problem" in imported) throw new Error(imported.problem);
    const reading = read(typed);
    if (reading.problem !== undefined || reading.change === undefined) throw new Error("no change");
    expect(reading.change.op(shown).viewModels).toEqual({ ...imported.viewModels, versions: undefined });

    const meanwhile = trees();
    (meanwhile.viewModels.widgets["demo"] as Loose).count.default.label = "Theirs";
    const later = reading.change.op(meanwhile).viewModels.widgets["demo"] as Loose;
    expect([later.count.default.label, later.title.default.label]).toEqual(["Theirs", "Volume"]);
  });

  it("a cell taken out: the page author's details stay, the builder's go with it — but not another page's", () => {
    const without = (file: Loose) => {
      file.templates.default.cells = file.templates.default.cells.slice(1, 2);
    };
    const { next } = edited(EVERYONE, without);
    expect((next.viewModels.widgets["demo"] as Loose).title).toEqual({ default: levelled("Level") });
    expect(next.viewModels.widgets["custom"]).toEqual({});

    const shared = trees();
    (shared.viewModels.pages["other"] as Loose).default.cells.push(
      cellOf("theirs", "counter", "widgets.custom.custom-1"),
    );
    expect(edited({ saved: shared }, without).next.viewModels.widgets["custom"]).toEqual({
      "custom-1": { default: counting("Placed") },
    });
  });

  it("details whose cell was taken out stand with the next cell that shows the widget", () => {
    const { next } = edited(EVERYONE, (file) => {
      file.templates.default.cells.shift();
    });
    const text = wholePageText(contextOf("base", "default"), next, { view: "default" }) ?? "";
    expect(inText(JSON.parse(text).templates.compact, "title").templates).toEqual({ default: levelled("Level") });
  });

  it("names what an open form has to know: the cells of the shown layout that went, or are set up otherwise", () => {
    const { parted } = change(EVERYONE, (file) => {
      const [title, , placed] = file.templates.default.cells;
      placed.templates.default.label = "Changed";
      file.templates.default.cells = [file.templates.default.cells[1], placed];
      file.templates.compact.cells = [title];
    });
    expect(parted).toEqual(["title", "custom-1"]);
    const forAdmin = change(ADMIN, (file) => {
      file.roles.admin.cells.title.settings.default.label = "Other";
    });
    expect(forAdmin.parted).toEqual(["title"]);
  });

  it("names the builder's widgets it adds, and leaves the layout alone when it is asked to", () => {
    const { op, beside, added } = change(EVERYONE, (file) => {
      inText(file.templates.default, "title").templates.default.label = "Volume";
      file.templates.default.cells.splice(1, 2, {
        ...cellOf("custom-7", "counter", "widgets.custom.custom-7"),
        templates: { default: counting("New") },
      });
    });
    expect(added).toEqual(["custom-7"]);
    expect(op(trees()).viewModels.widgets["custom"]).toEqual({ "custom-7": { default: counting("New") } });
    const expected = trees();
    (expected.viewModels.widgets["demo"] as Loose).title.default.label = "Volume";
    expect(beside?.(trees())).toEqual(expected);
  });

  it("does nothing beside the layout when only the layout changed", () => {
    const moved = change(EVERYONE, (file) => {
      file.templates.default.cells.reverse();
    });
    expect(moved.beside).toBeUndefined();
    const forAdmin = change(ADMIN, (file) => {
      file.roles.admin.templates.admin.cells.reverse();
    });
    expect(forAdmin.beside).toBeUndefined();
  });
});

describe("what a text cannot say", () => {
  it("no JSON", () => {
    expect(opened(EVERYONE).read('{ "kind": ').problem).toMatchObject({ kind: "not-json" });
  });

  it.each([
    ["page", (file: Loose) => (file.page = "other")],
    ["kind", (file: Loose) => (file.kind = "wirework/view")],
    ["version", (file: Loose) => (file.version = 2)],
    ["versions", (file: Loose) => (file.versions = { wirework: 7 })],
  ])("another %s", (what, edit) => {
    expect(problemOf(EVERYONE, edit)).toMatchObject({ kind: "in-page", fault: { kind: "fixed", what }, at: [what] });
  });

  it.each([null, 7, [], "text", {}])("something that is no page: %j", (value) => {
    const { read } = opened(EVERYONE);
    expect(read(JSON.stringify(value)).problem).toMatchObject({ fault: { kind: "fixed", what: "kind" }, at: [] });
  });

  it("another engine for a layout that holds widgets, on the page or in a card; an empty one may change it", () => {
    const at = ["templates", "default", "cells", 1, "templates", "default", "content", "engine"];
    expect(problemOf(EVERYONE, (file) => (file.templates.compact.engine = "grid"))).toMatchObject({
      fault: { kind: "fixed", what: "engine", is: "list" },
      at: ["templates", "compact", "engine"],
    });
    expect(
      problemOf(EVERYONE, (file) => (inText(file.templates.default, "card").templates.default.content.engine = "grid")),
    ).toMatchObject({ fault: { kind: "fixed", what: "engine", is: "list" }, at });
    const empty = trees();
    (empty.viewModels.pages["demo"] as Loose).compact.cells = [];
    const { next } = edited({ saved: empty }, (file) => (file.templates.compact.engine = "grid"));
    expect((next.viewModels.pages["demo"] as Loose).compact.engine).toBe("grid");
  });

  it("a misspelt word, at its place", () => {
    expect(
      problemOf(EVERYONE, (file) => (inText(file.templates.default, "title").templates.default.lable = "x")),
    ).toEqual({
      kind: "in-page",
      fault: { kind: "unknown", what: "word", name: "lable", near: "label" },
      at: ["templates", "default", "cells", 0, "templates", "default", "lable"],
      cell: "title",
    });
  });

  it("what Import only warns about: a version, a role or a widget's details that are not there, at the line", () => {
    const missing = (what: string, name: string, near?: string) => ({ kind: "unknown", what, name, near });
    const admin = (file: Loose) => file.roles.admin;
    const said: [(file: Loose) => unknown, object, (string | number)[]][] = [
      [(file) => (admin(file).view = "admn"), missing("version", "admn", "admin"), ["roles", "admin", "view"]],
      [
        // The version that a role sees, called something else.
        (file) => {
          file.roles.manager.view = "compact";
          file.templates.small = file.templates.compact;
          delete file.templates.compact;
        },
        missing("version", "compact"),
        ["roles", "manager", "view"],
      ],
      [
        (file) => (admin(file).viewCells = { defualt: { title: { settings: { default: { label: "x" } } } } }),
        missing("version", "defualt", "default"),
        ["roles", "admin", "viewCells", "defualt"],
      ],
      [(file) => (file.roles.guest = { view: "compact" }), missing("role", "guest"), ["roles", "guest"]],
      [
        (file) => (inText(file.templates.default, "title").template = "big"),
        { kind: "no-template", name: "big", has: ["default"] },
        ["templates", "default", "cells", 0, "template"],
      ],
      [
        (file) => (file.roles.manager.cells["card/inner"].view = "manger"),
        { kind: "no-template", name: "manger", has: ["default", "manager"] },
        ["roles", "manager", "cells", "card/inner", "view"],
      ],
      [
        (file) => (admin(file).cells.title.settings.big = { label: "x" }),
        { kind: "no-template", name: "big", has: ["default"] },
        ["roles", "admin", "cells", "title", "settings", "big"],
      ],
    ];
    const { input, read, text } = opened(EVERYONE);
    const told = { ...input, checks: { ...checks, knownRoles: ["admin", "manager"] } };
    const readTold = pageTextReader(told);
    expect(readTold(text)).toEqual({});
    for (const [edit, fault, at] of said) {
      const typed = changedText(text, edit);
      expect(readTold(typed).problem).toMatchObject({ kind: "in-page", fault, at });
      const imported = importPageFile(
        { viewModels: input.shown.viewModels, registry, layoutEngines, ...told.checks },
        "demo",
        typed,
      );
      expect("warnings" in imported && imported.warnings.length).toBeGreaterThan(0);
    }
    // A host that does not know its roles takes any.
    expect(read(changedText(text, (file) => (file.roles.guest = { view: "compact" }))).problem).toBeUndefined();
  });

  it("… also what only Import finds: details that a widget of the same id has in one version alone", () => {
    const source = trees();
    (source.viewModels.pages["demo"] as Loose).compact.cells = [cellOf("title", "dial", "widgets.demo.short")];
    (source.viewModels.widgets["demo"] as Loose).short = { default: levelled("Lvl"), big: levelled("LVL") };
    expect(
      problemOf({ saved: source }, (file) => (file.roles.admin.cells.title.settings.big = { label: "x" })),
    ).toMatchObject({
      fault: { kind: "refused", detail: expect.stringContaining('unknown template "big"') as string },
      at: ["templates", "default", "cells", 0],
    });
    // … and what it warned about before may stay, wherever that stands now.
    (source.viewModels.roles as Loose).admin.pages.demo.cells.title.settings.big = { label: "x" };
    const { next } = edited({ saved: source }, (file) => file.templates.default.cells.reverse());
    expect((next.viewModels.pages["demo"]?.["default"] as Loose).cells[2].id).toBe("title");
  });

  it("… nor is what was wrong with a role's settings new by which of two same cards stands first", () => {
    const source = trees();
    (source.viewModels.pages["demo"]?.["default"] as Loose).cells.push(cellOf("card2", "box", "widgets.demo.card"));
    const admin = (tree: EditableTrees) => (tree.viewModels.roles as Loose).admin.pages.demo;
    const { problem } = opened({ saved: source }).read(
      changedText(opened({ saved: source }).text, (file) => {
        file.roles.admin.cells["card2/inner"] = { settings: { deflt: { title: "Deep" } } };
      }),
    );
    expect(problem).toMatchObject({
      fault: { kind: "no-template", name: "deflt" },
      at: ["roles", "admin", "cells", "card2/inner", "settings", "deflt"],
    });
    admin(source).cells["card2/inner"] = { settings: { deflt: { title: "Deep" } } };
    admin(source).view = "admn";
    const { next } = edited({ saved: source }, (file) => file.templates.default.cells.reverse());
    expect((next.viewModels.pages["demo"]?.["default"] as Loose).cells[0].id).toBe("card2");
  });

  it("a key that stands twice: one of the two would be lost without a word", () => {
    const { read, text } = opened(EVERYONE);
    const label = ["templates", "default", "cells", 0, "templates", "default", "label"];
    for (const twice of ['"label": "Mine", "label": "Level"', '"label": "Level", "label": "Mine"']) {
      const typed = text.replace('"label": "Level"', twice);
      expect(typed).not.toBe(text);
      expect(read(typed)).toEqual({
        problem: { kind: "in-page", fault: { kind: "twice", name: "label" }, at: label },
      });
    }
    // … a whole version, too, and what the roles see.
    const again = (key: string) => text.replace(`"${key}": {`, `"${key}": {}, "${key}": {`);
    expect(read(again("compact")).problem).toMatchObject({ at: ["templates", "compact"] });
    expect(read(again("roles")).problem).toMatchObject({ at: ["roles"] });
  });

  it("a cell without its widget's details: they are not gone from the page by that", () => {
    expect(problemOf(EVERYONE, (file) => delete inText(file.templates.default, "title").templates)).toEqual({
      kind: "in-page",
      fault: { kind: "details-gone" },
      at: ["templates", "default", "cells", 0],
      cell: "title",
    });
  });

  it("… nor a widget's that only another version or a role shows", () => {
    const source = trees();
    (source.viewModels.pages["demo"]?.["compact"] as Loose).cells.push(cellOf("card2", "box", "widgets.demo.card2"));
    (source.viewModels.widgets["demo"] as Loose).card2 = {
      default: { title: "Second", content: list(cellOf("deep", "counter", "widgets.demo.deep")) },
    };
    (source.viewModels.widgets["demo"] as Loose).deep = { default: counting("Deep") };
    const gone = { fault: { kind: "details-gone" } };
    const saved = { saved: source };
    const audit = (file: Loose) => inText(file.roles.admin.templates.admin, "audit");
    expect(problemOf(saved, (file) => delete audit(file).templates)).toMatchObject({
      ...gone,
      at: ["roles", "admin", "templates", "admin", "cells", 1],
    });
    const second = (file: Loose) => inText(file.templates.compact, "card2");
    expect(problemOf(saved, (file) => delete second(file).templates)).toMatchObject({ ...gone, cell: "card2" });
    expect(problemOf(saved, (file) => delete second(file).templates.default.content.cells[0].templates)).toMatchObject({
      ...gone,
      cell: "deep",
    });
    // Moved inside its version it is the same cell.
    expect(
      problemOf(saved, (file) => {
        delete audit(file).templates;
        file.roles.admin.templates.admin.cells.reverse();
      }),
    ).toMatchObject(gone);
    // Taken out where its details stood, it stays where another version shows it.
    const { next } = edited(saved, (file) => (file.templates.default.cells = []));
    expect((next.viewModels.widgets["demo"] as Loose).title).toEqual({ default: levelled("Level") });
  });

  it("__proto__, wherever it stands", () => {
    const { read, text } = opened(EVERYONE);
    const slipped = text.replace('"label": "Level"', '"__proto__": { "label": "Level" }');
    expect(slipped).not.toBe(text);
    expect(read(slipped).problem).toMatchObject({ kind: "in-page", fault: { name: "__proto__" } });
  });

  it("what was wrong with the page before may stay", () => {
    const broken = trees();
    (broken.viewModels.widgets["demo"] as Loose).title.default.lable = "x";
    const { next } = edited({ saved: broken }, (file) => (file.on.load = []));
    expect((next.viewModels.on as Loose).demo).toEqual({ load: [] });
  });

  it("a widget this edit took out, details and all, comes back as it is typed", () => {
    const without = edited(EVERYONE, (file) => {
      file.templates.default.cells.shift();
      file.templates.compact.cells = [];
      file.roles.admin.templates.admin.cells.shift();
    }).next;
    const back = { ...cellOf("title", "dial"), templates: { default: levelled("Again") } };
    const { next } = edited({ saved: trees(), shown: without }, (file) => file.templates.default.cells.push(back));
    expect((next.viewModels.widgets["demo"] as Loose).title).toEqual({ default: levelled("Again") });
  });

  /** The card emptied: what stood in it, down to the card in the card, is on the page no more. */
  const emptied = () =>
    edited(EVERYONE, (file) => (inText(file.templates.default, "card").templates.default.content.cells = [])).next;

  it("… also from the inside of a card, to stand somewhere else, and nothing but what is typed is written", () => {
    const { next } = edited({ saved: trees(), shown: emptied() }, (file) =>
      file.templates.default.cells.push({ ...cellOf("count", "counter"), templates: { default: counting("Again") } }),
    );
    expect((next.viewModels.widgets["demo"] as Loose).count).toEqual({ default: counting("Again") });
    expect(Object.keys(next.viewModels.pages["demo"] ?? {})).toEqual(["default", "compact"]);
    expect(next.viewModels.roles).toEqual(trees().viewModels.roles);
  });

  it("… and the text takes no more than before because of it", () => {
    const again = { ...cellOf("count", "counter"), templates: { default: counting("Again") } };
    const theirs = { ...cellOf("o", "counter", "widgets.other.o"), templates: { default: counting("Mine now") } };
    const session = { saved: trees(), shown: emptied() };
    expect(problemOf(session, (file) => file.templates.default.cells.push(again, theirs))).toMatchObject({
      fault: { kind: "refused" },
      at: ["templates", "default", "cells", 4, "templates"],
    });
    // What was wrong with the page may stay there, and is no reason to take it a second time, under whatever name.
    const saved = trees();
    (saved.viewModels.pages["demo"]?.["default"] as Loose).cells.unshift(cellOf("lost", "nowhere"));
    const shown = edited({ saved }, (file) => {
      inText(file.templates.default, "card").templates.default.content.cells = [];
    }).next;
    const { next } = edited({ saved, shown }, (file) => file.templates.default.cells.push(again));
    expect((next.viewModels.widgets["demo"] as Loose).count).toEqual({ default: counting("Again") });
    expect(
      problemOf({ saved, shown }, (file) => {
        file.templates.default.cells.push(again);
        file.templates.saved0 = list(cellOf("lost", "nowhere"));
      }),
    ).toMatchObject({ fault: { kind: "refused", detail: expect.stringContaining("pages.demo.saved0") as string } });
  });
});

it("a cell this edit took out comes back without its details, as they were left", () => {
  const without = edited(EVERYONE, (file) => {
    file.templates.default.cells.shift();
    file.templates.compact.cells = [];
    file.roles.admin.templates.admin.cells.shift();
  }).next;
  const { next } = edited({ saved: trees(), shown: without }, (file) => {
    file.templates.default.cells.unshift(cellOf("title", "dial"));
  });
  expect(next.viewModels.pages["demo"]?.["default"]).toEqual(trees().viewModels.pages["demo"]?.["default"]);
});

it("an edit for oneself writes nothing by this text", () => {
  const { read, text } = opened({ target: "user" });
  expect(read(text).problem).toMatchObject({ fault: { kind: "not-yours" } });
  const own = changedText(text, (file) => (inText(file.templates.default, "title").templates.default.label = "Mine"));
  expect(read(own).problem).toMatchObject({ fault: { kind: "not-yours" } });
});

describe("somebody who tries to get around it: another page", () => {
  const smuggled = (model: string, templates: unknown, id = "x") => ({
    ...cellOf(id, "counter", model),
    templates,
  });
  const theirs = { default: counting("Mine now") };

  it.each([
    ["the same place", "widgets.other.o", theirs],
    ["above it", "widgets.other", { o: theirs, default: counting("x") }],
    ["below it, where something stands", "widgets.other.o.default.on", { default: counting("x") }],
    ["outside the widgets", "roles.admin", theirs],
    ["the page itself", "pages.other", theirs],
    ["a path of no names", "widgets..o", theirs],
    ["a path to every object", "widgets.constructor.prototype", theirs],
  ])("its widget cannot be written: %s", (_, model, templates) => {
    for (const session of [EVERYONE, ADMIN]) {
      const layout = (file: Loose) =>
        session === EVERYONE ? file.templates.default : file.roles.admin.templates.admin;
      expect(problemOf(session, (file) => layout(file).cells.push(smuggled(model, templates)))).toMatchObject({
        kind: "in-page",
        fault: { kind: "refused" },
      });
      // … nor from inside a card in a card.
      expect(
        problemOf(EVERYONE, (file) => {
          const inner = inText(inText(file.templates.default, "card").templates.default.content, "inner");
          inner.templates.default.content.cells.push(smuggled(model, templates));
        }),
      ).toMatchObject({ kind: "in-page", fault: { kind: "refused" } });
      // … nor as a part of its own.
      expect(
        problemOf(EVERYONE, (file) => {
          file.templates.default.cells.push(cellOf("x", "counter", model));
          file.widgets[model] = templates;
        }),
      ).toMatchObject({ kind: "in-page", fault: { kind: "refused" } });
    }
  });

  it("its widget cannot be written: below it, where nothing stands", () => {
    const source = trees();
    delete (source.viewModels.widgets["other"] as Loose).o.default.on;
    expect(
      problemOf({ saved: source }, (file) =>
        file.templates.default.cells.push(smuggled("widgets.other.o.default.on", { default: counting("x") })),
      ),
    ).toMatchObject({ kind: "in-page", fault: { kind: "refused" } });
  });

  it.each([
    ["the widget", "widgets.other.o", (templates: Loose) => (templates.default.label = "Mine now")],
    ["another form of it", "widgets.other.o", (templates: Loose) => (templates.big = counting("Mine now"))],
    ["what is above it", "widgets.other", (templates: Loose) => (templates.o.default.label = "Mine now")],
    ["what is in it", "widgets.other.o.default", (templates: Loose) => (templates.on.changed = [])],
  ])("the whole page's text changes only widgets of this page, by the page as it is saved: %s", (_, model, change) => {
    const saved = trees();
    const shown = trees();
    (shown.viewModels.pages["demo"] as Loose).default.cells.push(cellOf("x", "counter", model));
    (shown.viewModels.roles as Loose).admin.pages.demo.templates.admin.cells.push(cellOf("x", "counter", model));
    for (const session of [EVERYONE, ADMIN]) {
      const problem = problemOf({ ...session, saved, shown }, (file) => {
        const layout = session === EVERYONE ? file.templates.default : file.roles.admin.templates.admin;
        change(inText(layout, "x").templates);
      });
      const detail: unknown = expect.stringContaining("which this page did not hold");
      expect(problem).toMatchObject({ kind: "in-page", fault: { kind: "refused", detail } });
    }
    // The page's own widgets are changed beside it.
    expect(
      problemOf({ ...EVERYONE, saved, shown }, (file) => {
        inText(file.templates.default, "title").templates.default.label = "Typed";
      }),
    ).toBeUndefined();
  });

  it("another page's view, reactions or role's part have no place in the text", () => {
    expect(problemOf(EVERYONE, (file) => (file.pages = { other: {} }))).toMatchObject({ fault: { kind: "unknown" } });
    expect(problemOf(EVERYONE, (file) => (file.roles.admin.pages = { other: {} }))).toMatchObject({
      fault: { kind: "unknown", name: "pages" },
      at: ["roles", "admin", "pages"],
    });
  });

  it("whatever is typed, everything that is not this page's stays the same object", () => {
    const { change: found, next } = edited(EVERYONE, (file) => {
      file.templates.default.cells.pop();
      delete file.roles;
      delete file.on;
    });
    expect(found).toBeDefined();
    expect(next.viewModels.pages["other"]).toEqual(trees().viewModels.pages["other"]);
    expect(next.viewModels.widgets["other"]).toEqual(trees().viewModels.widgets["other"]);
    expect(next.viewModels.roles?.["admin"]?.pages?.["other"]).toEqual(
      trees().viewModels.roles?.["admin"]?.pages?.["other"],
    );
    expect(next.userViewModels).toEqual({});
  });
});

describe("somebody who tries to get around it: an edit for a role", () => {
  const notYours = (role?: string) => ({ kind: "not-yours", ...(role === undefined ? {} : { role }) });
  const innerCard = (file: Loose) => {
    // For the admin role its own version stands first; the card's details are in everybody's.
    return inText(inText(file.templates.default, "card").templates.default.content, "inner");
  };

  it("writes the role's own part and what everybody's widgets are, inside cards too", () => {
    const { next } = edited(ADMIN, (file) => {
      file.roles.admin.templates.admin.cells.reverse();
      inText(file.roles.admin.templates.admin, "audit").templates.default.label = "Audited";
      inText(innerCard(file).templates.default.content, "count").templates.default.label = "Counted";
    });
    const widgets = next.viewModels.widgets["demo"] as Loose;
    expect([widgets.audit.default.label, widgets.count.default.label]).toEqual(["Audited", "Counted"]);
    expect(next.viewModels.roles?.["manager"]).toEqual(trees().viewModels.roles?.["manager"]);
    expect(next.viewModels.pages).toEqual(trees().viewModels.pages);
  });

  it("everybody's versions and reactions are refused, at the line", () => {
    expect(problemOf(ADMIN, (file) => file.templates.compact.cells.pop())).toEqual({
      kind: "in-page",
      fault: notYours(),
      at: ["templates", "compact", "cells"],
    });
    expect(problemOf(ADMIN, (file) => (file.templates.mine = file.roles.admin.templates.admin))).toMatchObject({
      fault: notYours(),
      at: ["templates", "mine"],
    });
    expect(problemOf(ADMIN, (file) => delete file.templates.compact)).toMatchObject({
      fault: notYours(),
      at: ["templates"],
    });
    expect(problemOf(ADMIN, (file) => (file.on.load[0].value = false))).toMatchObject({
      fault: notYours(),
      at: ["on", "load", 0, "value"],
    });
    expect(problemOf(ADMIN, (file) => delete file.on)).toMatchObject({ fault: notYours(), at: [] });
  });

  it("another role's part is refused: changed, added to, taken out, or made", () => {
    expect(problemOf(ADMIN, (file) => (file.roles.manager.view = "compact"))).toEqual({
      kind: "in-page",
      fault: notYours("manager"),
      at: ["roles", "manager", "view"],
    });
    expect(problemOf(ADMIN, (file) => (file.roles.manager.cells.title = { view: "default" }))).toMatchObject({
      fault: notYours("manager"),
    });
    expect(problemOf(ADMIN, (file) => delete file.roles.manager)).toMatchObject({ fault: notYours("manager") });
    expect(problemOf(ADMIN, (file) => (file.roles.guest = { view: "compact" }))).toMatchObject({
      fault: notYours("guest"),
      at: ["roles", "guest"],
    });
  });

  it("a widget that only another role sees is refused, in a card in a card that only that role is shown", () => {
    const approve = (file: Loose) => inText(innerCard(file).templates.manager.content, "approve");
    expect(problemOf(ADMIN, (file) => (approve(file).templates.default.label = "Approved"))).toMatchObject({
      fault: notYours("manager"),
      at: expect.arrayContaining(["manager", "approve", "label"].slice(0, 1)) as unknown,
    });
    // … and so is the card's template itself, which decides what the role sees in it.
    expect(problemOf(ADMIN, (file) => innerCard(file).templates.manager.content.cells.shift())).toMatchObject({
      fault: notYours("manager"),
    });
    expect(problemOf(ADMIN, (file) => (innerCard(file).templates.manager.title = "x"))).toMatchObject({
      fault: notYours("manager"),
    });
    // The manager's own edit may.
    const { next } = edited(MANAGER, (file) => (approve(file).templates.default.label = "Approved"));
    expect((next.viewModels.widgets["demo"] as Loose).approve.default.label).toBe("Approved");
  });

  it("… also when the role's own version is made to show it first, in the same text or one before", () => {
    const shows = (file: Loose) => file.roles.admin.templates.admin.cells.push(cellOf("approve", "counter"));
    const approve = (file: Loose) => {
      const own = inText(file.roles.admin.templates.admin, "approve");
      return own.templates === undefined ? inText(innerCard(file).templates.manager.content, "approve") : own;
    };
    expect(
      problemOf(ADMIN, (file) => {
        shows(file);
        approve(file).templates.default.label = "Approved";
      }),
    ).toMatchObject({ fault: notYours("manager") });
    const shown = edited(ADMIN, shows).next;
    expect(
      problemOf({ ...ADMIN, saved: trees(), shown }, (file) => (approve(file).templates.default.label = "Approved")),
    ).toMatchObject({ fault: notYours("manager") });
  });

  it("… and a template is not put in where only another role's cell would take it up", () => {
    const source = trees();
    // The role names a template the widget has not: it is shown the default until there is one.
    (source.viewModels.roles as Loose).manager.pages.demo.cells.title = { view: "loud" };
    expect(
      problemOf({ ...ADMIN, saved: source }, (file) => {
        inText(file.roles.admin.templates.admin, "title").templates.loud = levelled("LOUD");
      }),
    ).toMatchObject({ fault: notYours("manager") });
  });

  it("… whichever way the other role comes to see it: in a layout put inside a card, or as what stands in for a template", () => {
    const source = trees();
    const manager = (source.viewModels.roles as Loose).manager.pages.demo;
    const demo = source.viewModels.widgets["demo"] as Loose;
    demo.secret = { default: counting("Secret") };
    demo.spare = { default: counting("Spare") };
    manager.viewCells = {
      default: { card: { settings: { default: { content: list(cellOf("secret", "counter")) } } } },
    };
    manager.templates = { manager: list(cellOf("spare", "counter", "widgets.demo.spare", "gone")) };
    const secret = "widgets.demo.secret";
    expect(problemOf({ ...ADMIN, saved: source }, (file) => (file.widgets[secret].default.label = "Known"))).toEqual({
      kind: "in-page",
      fault: notYours("manager"),
      at: ["widgets", secret, "default", "label"],
    });
    expect(
      problemOf({ ...ADMIN, saved: source }, (file) => {
        inText(file.roles.manager.templates.manager, "spare").templates.default.label = "Known";
      }),
    ).toMatchObject({ fault: notYours("manager") });
    // Such a cell cannot hold its details: they stand apart, and are not left out either.
    expect(problemOf({ saved: source }, (file) => (file.widgets = {}))).toMatchObject({
      fault: { kind: "details-gone" },
      cell: "secret",
    });
  });

  it("… nor reached by a path that goes into it", () => {
    const source = trees();
    delete (source.viewModels.widgets["demo"] as Loose).approve.default.on;
    const problem = problemOf({ ...ADMIN, saved: source }, (file) => {
      file.roles.admin.templates.admin.cells.push({
        ...cellOf("x", "dial", "widgets.demo.approve.default.on"),
        templates: { default: levelled("x") },
      });
    });
    expect(problem).toMatchObject({ kind: "in-page" });
  });

  it("the role's part of a page nobody made one for yet, and all of it away again", () => {
    const { next } = edited(MANAGER, (file) => {
      file.roles.manager.templates = { manager: { engine: "list", cells: [cellOf("title", "dial")] } };
      file.roles.manager.view = "manager";
    });
    expect(next.viewModels.roles?.["manager"]?.pages?.["demo"]?.templates).toBeDefined();
    const { next: away } = edited(MANAGER, (file) => delete file.roles.manager);
    expect(away.viewModels.roles?.["manager"]?.pages).toEqual({});
  });
});

describe("whom an edit reaches", () => {
  const reached = (session: Session, edit: (file: Loose) => void) =>
    reachOf(opened(session).input.ctx, session.saved ?? trees(), edited(session, edit).next);
  const nobody = { everyone: false, roles: [], pages: [] };
  const labelled = (cell: Loose) => (cell.templates.default.label = "x");
  const deep = (file: Loose) => inText(inText(file.templates.default, "card").templates.default.content, "inner");

  it("names the roles whose part changed and those that alone see a changed widget, and the other pages that show one", () => {
    expect(reached(EVERYONE, (file) => file.templates.default.cells.reverse())).toEqual(nobody);
    expect(reached(EVERYONE, (file) => (file.roles.admin.view = "compact"))).toEqual({ ...nobody, roles: ["admin"] });
    const approve = (file: Loose) => labelled(inText(deep(file).templates.manager.content, "approve"));
    expect(reached(EVERYONE, approve)).toEqual({ ...nobody, roles: ["manager"] });
    const audit = (file: Loose) => labelled(inText(file.roles.admin.templates.admin, "audit"));
    expect(reached(EVERYONE, audit)).toEqual({ ...nobody, roles: ["admin"] });
    const title = (file: Loose) => labelled(inText(file.templates.default, "title"));
    expect(reached(EVERYONE, title)).toEqual({ ...nobody, pages: ["other"] });
  });

  it("made for a role: not that role, but everybody who has a widget that it set up otherwise", () => {
    expect(reached(ADMIN, (file) => file.roles.admin.templates.admin.cells.reverse())).toEqual(nobody);
    const count = (file: Loose) => labelled(inText(deep(file).templates.default.content, "count"));
    expect(reached(ADMIN, count)).toEqual({ ...nobody, everyone: true });
    // A widget the builder made for the role alone is the role's.
    const placed = (file: Loose) =>
      file.roles.admin.templates.admin.cells.push({
        ...cellOf("custom-9", "counter", "widgets.custom.custom-9"),
        templates: { default: counting("New") },
      });
    expect(reached(ADMIN, placed)).toEqual(nobody);
  });
});

describe("a page file from elsewhere", () => {
  const exported = (source: EditableTrees) => {
    const file = JSON.parse(
      JSON.stringify(pageFileInPlace({ viewModels: source.viewModels, registry, layoutEngines }, "demo")),
    );
    // As Export writes it: only a card's details are in its cell.
    const title = inText(file.templates.default, "title");
    file.widgets["widgets.demo.title"] = title.templates;
    delete title.templates;
    return { ...file, route: { path: "/demo", title: "Demo", menu: true } };
  };

  it("is written in this text's form: the version that is changed first, each widget's details in its place", () => {
    const { input, text, read } = opened(ADMIN);
    const pasted = JSON.stringify(exported(trees()));
    expect(read(pasted)).toEqual({});
    expect(inOwnForm(pasted, input)).toBe(text);
    // … and its own is left as it is.
    expect(inOwnForm(text, input)).toBeUndefined();
  });

  it("stays as it was pasted when something in it is wrong, so that it can be said where", () => {
    const { input } = opened(EVERYONE);
    const file = exported(trees());
    file.templates.default.cells[0].wdith = 3;
    expect(inOwnForm(JSON.stringify(file), input)).toBeUndefined();
    const twice = JSON.stringify(exported(trees())).replace('"title":', '"title":"Mine","title":');
    expect(inOwnForm(twice, input)).toBeUndefined();
    expect(inOwnForm("{", input)).toBeUndefined();
    expect(inOwnForm("[]", input)).toBeUndefined();
  });
});

it("the page this file is about has nothing wrong with it", () => {
  expect(validateViewModels({ viewModels: trees().viewModels, registry, layoutEngines, ...checks }).errors).toEqual([]);
});
