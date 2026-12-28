/**
 * Page edits as pure functions: an op made from a context and applied to
 * plain trees — the routing by target and location without a hook around it.
 * The session that replays them is use-page-editing.test.tsx.
 */
import { describe, expect, it } from "vitest";
import { createMigrations, defineMigration, renameWidget } from "@wirework/engine";
import { DEFAULT_BUILDER_NAMING } from "../use-builder";
import {
  changeLayoutOp,
  isUnnamedView,
  originalUserPage,
  personalDocumentLock,
  plannedInput,
  removeCellOp,
  saveWidgetOp,
  setCellViewOp,
  withoutRefusedPages,
  wrapCellOp,
  type EditContext,
} from "../page-edits";
import type { EditableTrees } from "../use-commit";
import {
  box,
  cell,
  counter,
  enginesWith,
  listEngine,
  registryWith,
  treesWithBoxedCounter,
  treesWithCounter,
} from "./fixtures";

const context = (overrides: Partial<EditContext> = {}): EditContext => ({
  registry: registryWith(counter, box),
  layoutEngines: enginesWith(listEngine),
  page: "demo",
  at: undefined,
  target: "base",
  roles: undefined,
  naming: DEFAULT_BUILDER_NAMING,
  view: "default",
  ...overrides,
});
const emptyList = { engine: "list", cells: [] };
/** An application whose own data is at format 2. */
const formats = () => {
  const migrations = createMigrations();
  migrations.register(defineMigration({ owner: "app", to: 2, cell: renameWidget("old-counter", "counter") }));
  return migrations;
};

describe("isUnnamedView", () => {
  it("knows the names an edit gives from those somebody chose", () => {
    expect(["my-own", "my-own-2", "my-own-17"].every(isUnnamedView)).toBe(true);
    expect(["mine", "my-own-copy", "my-own-", "not-my-own", "my-owner", ""].some(isUnnamedView)).toBe(false);
  });
});

describe("originalUserPage", () => {
  it("leaves the user's other pages alone", () => {
    const other = { view: "my-own", templates: { "my-own": emptyList }, cells: { a: { view: "x" } } };
    const entry = { pages: { demo: { view: "default", templates: { "my-own": emptyList } }, other } };
    expect(originalUserPage(entry, "demo")).toEqual({ pages: { demo: { templates: {} }, other } });
  });
});

describe("plannedInput", () => {
  it("is the page with the user's overlay and roles, or the layout at a chain with the layers ready-made", () => {
    const trees = treesWithBoxedCounter();
    const page = plannedInput(context({ target: "user", roles: ["admin"] }), trees);
    expect(page).toEqual({ page: "demo", viewModels: trees.viewModels, userViewModels: {}, roles: ["admin"] });
    const inside = plannedInput(context({ at: "custom-2" }), trees);
    expect(inside.page).toBe("demo/custom-2");
    expect(inside.viewModels.pages).toEqual({ "demo/custom-2": { default: { engine: "list", cells: [cell()] } } });
    expect(inside.overlays).toEqual([]);
    expect(plannedInput(context({ at: "nobody" }), trees).viewModels.pages).toEqual({ "demo/nobody": {} });
  });
});

describe("personalDocumentLock", () => {
  it("says why the user's own document takes no edit: a newer version saved it, or the page refuses what is in it", () => {
    expect(personalDocumentLock({})).toBeUndefined();
    expect(personalDocumentLock({ pages: { demo: { view: "mine" } } })).toBeUndefined();
    expect(personalDocumentLock({ versions: { wirework: 99 } })).toBe("newer-data");
    const wiring = { settings: { default: { on: {} } } };
    expect(personalDocumentLock({ pages: { demo: { cells: { "custom-1": wiring } } } })).toBe("refused-data");
  });
});

// doc/ADR/0019-security.md: a refused document is kept as it is — but for the pages it is refused for, once its owner gives them up.
describe("withoutRefusedPages", () => {
  const wired = { settings: { default: { on: {}, label: "Mine" } } };
  const refused = { view: "mine", templates: { mine: emptyList }, cells: { "custom-1": wired } };
  const read = { view: "mine", templates: { mine: emptyList } };
  /** As a host may have stored it: anything at all. */
  const documentOf = (stored: unknown) => stored as EditableTrees["userViewModels"];
  const without = (stored: unknown) => withoutRefusedPages(documentOf(stored));

  it("is the document without the refused page's part, whole and unread, and everything else as it is stored", () => {
    const stored = { versions: { wirework: 1 }, pages: { other: read, demo: refused } };
    expect(without(stored)).toEqual({
      document: { versions: { wirework: 1 }, pages: { other: read } },
      pages: ["demo"],
    });
    // The same objects, never a copy that was made by reading them — and what is stored stays as it was.
    expect(without(stored)?.document.pages?.["other"]).toBe(read);
    expect(Object.keys(stored.pages)).toEqual(["other", "demo"]);
    expect(without({ pages: { demo: "no page at all" } })).toEqual({ document: { pages: {} }, pages: ["demo"] });
  });

  it("regression: takes every refused page out at once, for one that is left would lock them all again", () => {
    const out = without({ pages: { gone: refused, other: read, demo: refused } });
    expect(out).toEqual({ document: { pages: { other: read } }, pages: ["gone", "demo"] });
    expect(personalDocumentLock(documentOf(out?.document))).toBeUndefined();
  });

  it.each(["__proto__", "constructor", ""])('takes out a part under the key "%s", which no page can have', (key) => {
    const stored: unknown = JSON.parse(JSON.stringify({ pages: { KEY: refused, demo: read } }).replace("KEY", key));
    const out = without(stored);
    expect(out?.pages).toEqual([key]);
    expect(Object.keys(out?.document.pages ?? {})).toEqual(["demo"]);
    expect(personalDocumentLock(documentOf(out?.document))).toBeUndefined();
  });

  it.each<[string, unknown]>([
    ["nothing is refused", { pages: { demo: read } }],
    ["nothing is stored for a page", { surprise: 1, pages: {} }],
    ["it is refused for something outside the pages", { surprise: 1, pages: { demo: refused } }],
    ["it is of a format from later", { versions: { wirework: 99 }, pages: { demo: refused } }],
    ["it is of a format nobody told of", { versions: { app: 2 }, pages: { demo: refused } }],
    ["it is no document", null],
    ["its pages are none", { pages: [refused] }],
  ])("is no way out when %s", (_when, stored) => {
    expect(without(stored)).toBeUndefined();
  });

  it("reads the application's own data format, when it is told of it", () => {
    const stored = documentOf({ versions: { app: 2 }, pages: { demo: refused } });
    expect(withoutRefusedPages(stored, formats())?.document).toEqual({ versions: { app: 2 }, pages: {} });
  });
});

describe("the ops, by target", () => {
  it("regression: leave a document the page refuses as it is, whoever replays them", () => {
    const trees = treesWithCounter();
    trees.userViewModels = { pages: { demo: { cells: { "custom-1": { settings: { default: { on: {} } } } } } } };
    const mine = context({ target: "user" });
    expect(changeLayoutOp(mine, emptyList)(trees)).toEqual(trees);
    expect(removeCellOp(mine, "custom-1")(trees)).toEqual(trees);
    expect(setCellViewOp(mine, "custom-1", "loud")?.(trees)).toEqual(trees);
  });

  it("edit the shared page in place, an overlay as its own copy, and nothing where the view does not resolve", () => {
    const trees = treesWithCounter();
    expect(changeLayoutOp(context(), emptyList)(trees).viewModels.pages["demo"]).toEqual({ default: emptyList });
    expect(changeLayoutOp(context({ target: "user" }), emptyList)(trees).userViewModels).toEqual({
      pages: { demo: { view: "my-own", templates: { "my-own": emptyList } } },
    });
    const forAdmin = changeLayoutOp(context({ target: { role: "admin" }, roles: ["admin"] }), emptyList)(trees);
    expect(forAdmin.viewModels.roles).toEqual({
      admin: { pages: { demo: { view: "admin", templates: { admin: emptyList } } } },
    });
    expect(forAdmin.viewModels.pages).toBe(trees.viewModels.pages);
    expect(changeLayoutOp(context({ view: undefined }), emptyList)(trees)).toBe(trees);
  });

  it("remove a cell and leave its template where another page shows the same widget", () => {
    const trees = treesWithCounter();
    const pages = {
      ...trees.viewModels.pages,
      other: { default: { engine: "list", cells: [cell({ id: "theirs" })] } },
    };
    const shared = { ...trees, viewModels: { ...trees.viewModels, pages } };
    expect(removeCellOp(context(), "custom-1")(shared).viewModels.widgets).toEqual(trees.viewModels.widgets);
  });

  it("remove a cell with its orphaned template on the shared page; hide it in an overlay, which keeps its entry", () => {
    const trees = treesWithCounter();
    expect(removeCellOp(context(), "custom-1")(trees).viewModels.widgets["custom"]).toEqual({});
    const cells = { "custom-1": { view: "x" } };
    const overlay = { pages: { demo: { cells } } };
    const forUser = removeCellOp(context({ target: "user" }), "custom-1")({ ...trees, userViewModels: overlay });
    expect(forUser.viewModels).toBe(trees.viewModels);
    expect(forUser.userViewModels.pages?.["demo"]).toEqual({
      view: "my-own",
      templates: { "my-own": emptyList },
      cells,
    });

    const forAdmin = removeCellOp(
      context({ target: { role: "admin" }, roles: ["admin"] }),
      "custom-1",
    )({
      ...trees,
      viewModels: { ...trees.viewModels, roles: { admin: overlay } },
    });
    expect(forAdmin.viewModels.widgets).toEqual(trees.viewModels.widgets);
    expect(forAdmin.viewModels.roles?.["admin"]?.pages?.["demo"]).toEqual({
      view: "admin",
      templates: { admin: emptyList },
      cells,
    });
  });

  it("wrap only on the shared page and only in a container; choose a template only for an overlay", () => {
    expect(wrapCellOp(context({ target: "user" }), "custom-1", "box")).toBeUndefined();
    expect(wrapCellOp(context(), "custom-1", "counter")).toBeUndefined();
    const around = { default: { content: { cells: [cell()] } } };
    const wrapped = wrapCellOp(context(), "custom-1", "box")?.(treesWithCounter());
    expect(wrapped?.viewModels.widgets["custom"]).toMatchObject({ "custom-2": around });
    const named = wrapCellOp(context(), "custom-1", "box", "custom-7")?.(treesWithCounter());
    expect(named?.viewModels.widgets["custom"]).toMatchObject({ "custom-7": around });
    expect(setCellViewOp(context(), "custom-1", "loud")).toBeUndefined();
    expect(
      setCellViewOp(context({ target: { role: "ops" } }), "custom-1", "loud")?.(treesWithCounter()).viewModels.roles,
    ).toEqual({
      ops: { pages: { demo: { cells: { "custom-1": { view: "loud" } } } } },
    });
  });

  it("save a widget's wiring on the shared page and its settings alone in an overlay, under the chain key inside a container", () => {
    const trees = treesWithBoxedCounter();
    const definition = counter;
    const inner = {
      key: "custom-1",
      widget: "counter",
      model: "widgets.custom.custom-1",
      template: "default",
      viewModel: {},
      definition,
    };
    const rewired = { inputs: { value: "demo.other" }, on: {} };
    const base = saveWidgetOp(context({ at: "custom-2" }), inner, rewired, { label: "Base" })(trees);
    expect(base.viewModels.widgets["custom"]).toMatchObject({
      "custom-1": { default: { inputs: { value: "demo.other" }, label: "Base" } },
    });
    const user = saveWidgetOp(context({ at: "custom-2", target: "user" }), inner, rewired, { label: "Mine" })(trees);
    expect(user.viewModels).toBe(trees.viewModels);
    expect(user.userViewModels).toEqual({
      pages: { demo: { cells: { "custom-2/custom-1": { settings: { default: { label: "Mine" } } } } } },
    });
  });
});
