/**
 * What a person's OWN view may hold (doc/ADR/0019-security.md, finding 1):
 * the cells the page gives them at each place, and nothing they bring. The
 * attacks are documents, read from `hostile/`; what must go on working —
 * a view of one's own, a role's additions, the templates everybody may
 * choose — is written here.
 */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import {
  pageViewModelSchema,
  widgetBindingsSchema,
  NO_EVENTS,
  type AnyWidgetDefinition,
  type CellBase,
  type UserViewModels,
  type ViewModels,
  type WidgetEvents,
  type WidgetUserViewModel,
} from "@wirework/schema";
import { overlayLayers, shownLayers, viewLayoutCells, type Overlays } from "../index";
import { createMigrations, defineMigration, renameWidget, upgradeTrees } from "../migrations";
import { innerCellKey, innerOverlays, layoutsOf, locateLayoutAt, overlaysNamed } from "../nesting";
import { resolveCells, resolvePage, type ResolvedCell } from "../resolve";
import { resolveTemplate } from "../layout-engines";
import { validateViewModels } from "../validate";
import { enginesWith, listEngine, registryWith } from "./fixtures";

/* The small application the hostile documents are aimed at. */
const value = { inputs: { value: { description: "a value", value: z.unknown() } } };
const changed = {
  changed: { description: "next", payload: z.object({ value: z.unknown() }), primary: "value" },
} satisfies WidgetEvents;
const clicked = { clicked: { description: "pressed", payload: z.object({}) } } satisfies WidgetEvents;
const nothing = { inputs: {} };
const label = { label: z.string().optional() };
const widgets: AnyWidgetDefinition[] = [
  { type: "echo", io: value, events: NO_EVENTS, viewModel: widgetBindingsSchema(value, NO_EVENTS).extend(label) },
  { type: "field", io: value, events: changed, viewModel: widgetBindingsSchema(value, changed).extend(label) },
  { type: "button", io: nothing, events: clicked, viewModel: widgetBindingsSchema(nothing, clicked).extend(label) },
  {
    type: "box",
    io: nothing,
    events: NO_EVENTS,
    viewModel: widgetBindingsSchema(nothing, NO_EVENTS).extend({
      title: z.string().optional(),
      content: pageViewModelSchema.optional(),
      tabs: z.array(z.object({ key: z.string(), content: pageViewModelSchema.optional() })).optional(),
    }),
    contains: ["content", "tabs"],
  },
].map((definition) => ({ ...definition, component: () => null }));
const registry = registryWith(...widgets);
const layoutEngines = enginesWith(listEngine);

/** The boundary: a file of the corpus is JSON; what it is for is what these tests find out. */
const hostile = (name: string) =>
  JSON.parse(readFileSync(new URL(`./hostile/${name}.json`, import.meta.url), "utf8")) as unknown;
const viewModels = hostile("page") as ViewModels;
const ownViews = Object.entries(
  hostile("own-views") as Record<string, { refused: string[]; userViewModels: UserViewModels }>,
);
const viewFiles = Object.entries(
  hostile("view-files") as Record<
    string,
    { refused: string; template: { engine: string }; cells?: Record<string, WidgetUserViewModel> }
  >,
);

/** The boundary: a stored document may be anything, whatever its type says. */
const refusedDocuments = Object.entries(hostile("refused-documents") as Record<string, UserViewModels>);

const input = { viewModels, registry, layoutEngines, page: "desk" };

/** Every cell of the page as a renderer meets them, the ones inside containers by their keys. */
function everyCell(roles: string[], userViewModels: UserViewModels | undefined, tree = viewModels) {
  const inside = (cells: readonly ResolvedCell[], overlays: Overlays, prefix: string): [string, ResolvedCell][] =>
    cells.flatMap((cell): [string, ResolvedCell][] => [
      [`${prefix}${cell.key}`, cell],
      ...(cell.problem === undefined
        ? layoutsOf(cell.definition, cell.viewModel).flatMap(({ path, template }) => {
            const inner = innerOverlays(overlays, "desk", cell, path);
            const resolved = resolveTemplate(layoutEngines, template);
            const found = resolveCells(resolved.cells ?? [], { ...input, viewModels: tree, overlays: inner });
            return inside(found, inner, `${prefix}${innerCellKey(cell.key, path, "")}`);
          })
        : []),
    ]);
  const plan = resolvePage({ ...input, viewModels: tree, roles, userViewModels });
  if (plan.problem !== undefined) throw new Error(plan.problem);
  expect(plan.overlayProblem).toBeUndefined();
  return new Map(inside(plan.cells, shownLayers(tree, overlayLayers(tree, roles, userViewModels), "desk"), ""));
}
const what = ({ widget, model, template }: ResolvedCell) => `${widget} over ${model}, ${template}`;
const working = (cells: Map<string, ResolvedCell>) =>
  [...cells].flatMap(([key, cell]) => (cell.problem === undefined ? [`${key}: ${what(cell)}`] : []));
const refused = (cells: Map<string, ResolvedCell>) =>
  [...cells].flatMap(([key, cell]) => (cell.problem === undefined ? [] : [`${key}: ${cell.problem.kind}`]));

const list = (...cells: CellBase[]) => ({ engine: "list", cells });
const cell = (id: string, widget: string, template = "default"): CellBase => ({
  id,
  widget,
  model: `widgets.desk.${id}`,
  template,
});
const mine = (template: { engine: string }, rest: object = {}): UserViewModels => ({
  pages: { desk: { view: "mine", templates: { mine: template }, ...rest } },
});

describe("a person's own view reaches for what the page does not give them", () => {
  const given = new Set([...working(everyCell(["qa"], undefined)), ...working(everyCell([], undefined))]);

  it.each(ownViews)(
    "regression: %s: nothing of it works, and the rest does",
    (_, { refused: keys, userViewModels }) => {
      const cells = everyCell(["qa"], userViewModels);
      expect(refused(cells)).toEqual(keys.map((key) => `${key}: foreign-cell`));
      expect(working(cells).filter((line) => !given.has(line))).toEqual([]);
    },
  );

  it.each(ownViews)(
    "regression: %s: boot validation says so when no role could give it",
    (_, { refused: keys, userViewModels }) => {
      const { errors } = validateViewModels({ ...input, userViewModels, knownRoles: ["qa", "admin"] });
      // What an administrator is given may be an administrator's view: that is for the session to say, not the boot.
      const nobodys = keys.filter((key) => key !== "danger");
      expect(errors.map(({ location }) => location.startsWith("user pages.desk"))).toEqual(errors.map(() => true));
      expect(new Set(errors.flatMap(({ message }) => /no cell "([^"]+)"/.exec(message)?.[1] ?? []))).toEqual(
        new Set(nobodys.map((key) => key.slice(key.lastIndexOf("/") + 1))),
      );
    },
  );

  it.each(ownViews)(
    "regression: %s: its containers are not opened for editing either",
    (_, { refused: keys, userViewModels }) => {
      const layers = shownLayers(viewModels, overlayLayers(viewModels, ["qa"], userViewModels), "desk");
      for (const key of keys) {
        // The cell itself leads to no layout, and the one it stands in — shown as a page of its own — refuses it as the page does.
        expect(locateLayoutAt(layoutEngines, viewModels, layers, "desk", key)?.template).toBeUndefined();
        const at = key.slice(0, Math.max(0, key.lastIndexOf("/")));
        if (at === "") continue;
        const located = locateLayoutAt(layoutEngines, viewModels, layers, "desk", at);
        const plan = resolvePage({
          ...input,
          viewModels: { ...viewModels, pages: { opened: { default: located?.template as { engine: string } } } },
          page: "opened",
          overlays: overlaysNamed(located?.overlays ?? [], "desk", "opened"),
        });
        if (plan.problem !== undefined) throw new Error(plan.problem);
        expect(plan.cells.filter(({ problem }) => problem?.kind === "foreign-cell").map((found) => found.key)).toEqual([
          key.slice(key.lastIndexOf("/") + 1),
        ]);
      }
    },
  );

  it("a page only the person has gives nothing", () => {
    const own = { pages: { elsewhere: { templates: { default: list(cell("roles", "echo")) } } } };
    const plan = resolvePage({ ...input, page: "elsewhere", userViewModels: own });
    expect(plan.problem === undefined && plan.cells.map(({ problem }) => problem?.kind)).toEqual(["foreign-cell"]);
  });

  it("a document of an older data format is held to the same", () => {
    const migrations = createMigrations();
    migrations.register(
      defineMigration({
        owner: "wirework",
        to: 2,
        cell: renameWidget("input", "field"),
      }),
    );
    const old = mine(list({ ...cell("roles", "input") }, { ...cell("note", "input") }));
    const read = upgradeTrees(
      { viewModels: { ...viewModels, versions: { wirework: 2 } }, userViewModels: old },
      { migrations, registry },
    );
    expect(read.problems).toEqual([]);
    const plan = resolvePage({
      ...input,
      viewModels: read.viewModels ?? viewModels,
      userViewModels: read.userViewModels,
      migrations,
    });
    expect(plan.problem === undefined && plan.cells.map(({ key, problem }) => [key, problem?.kind])).toEqual([
      ["roles", "foreign-cell"],
      ["note", undefined],
    ]);
  });
});

describe("a person's document the page refuses", () => {
  it.each(refusedDocuments)("regression: %s: makes no layer, for nobody who asks", (_, userViewModels) => {
    const roles = ["qa", "admin"];
    expect(overlayLayers(viewModels, roles, userViewModels)).toEqual(overlayLayers(viewModels, roles, undefined));
  });

  it.each(refusedDocuments)("%s: the page is as if there were none, and says why", (_, userViewModels) => {
    const plan = resolvePage({ ...input, roles: ["qa"], userViewModels });
    const without = resolvePage({ ...input, roles: ["qa"] });
    expect(plan.overlayProblem).toMatch(/^user view models ignored: /);
    expect({ ...plan, overlayProblem: undefined }).toEqual({ ...without, overlayProblem: undefined });
  });

  it("is said of a layout inside a container too: its layers are ready-made, so the reason comes with them", () => {
    const plan = resolvePage({ ...input, overlays: [], overlayProblem: "ignored: a reason" });
    expect(plan.overlayProblem).toBe("ignored: a reason");
  });

  it("is refused once and for all: what is changed in it afterwards is not read", () => {
    const settings: Record<string, unknown> = { label: "Mine" };
    const document: UserViewModels = { pages: { desk: { cells: { note: { settings: { default: settings } } } } } };
    const before = overlayLayers(viewModels, [], document);
    settings["inputs"] = { value: "app.user.roles" };
    expect(before.at(-1)?.pages?.["desk"]?.cells?.["note"]?.settings).toEqual({ default: { label: "Mine" } });
    expect(overlayLayers(viewModels, [], document)).toEqual(before);
  });
});

describe("the plan of a page", () => {
  it("carries the layers it was read through, as the shown view reads them: nobody folds them again", () => {
    const own: UserViewModels = {
      pages: {
        desk: { view: "short", viewCells: { short: { note: { settings: { default: { label: "Short" } } } } } },
      },
    };
    const plan = resolvePage({ ...input, roles: ["qa", "admin"], userViewModels: own });
    expect(plan.overlays).toEqual(shownLayers(viewModels, overlayLayers(viewModels, ["qa", "admin"], own), "desk"));
    expect(plan.overlays.at(-1)?.pages?.["desk"]?.cells).toHaveProperty("note");
    expect(resolvePage({ ...input, page: "nowhere", userViewModels: own }).overlays).toEqual([]);
  });
});

describe("what a person's own view may do", () => {
  it("holds the page's cells in any order, from any view of it, and fewer of them", () => {
    const cells = everyCell(["qa"], mine(list(cell("panel", "box"), cell("note", "field"))));
    expect(refused(cells)).toEqual([]);
    expect([...cells.keys()]).toEqual(["panel", "panel/how", "note"]);
  });

  it("holds what a ROLE of theirs is given, on the page and inside a card — and no longer once the role is gone", () => {
    const approved = list(cell("approve", "button"));
    const own = mine(list(cell("danger", "box"), cell("panel", "box", "admin")), {
      viewCells: { mine: { panel: { settings: { admin: { content: approved, title: "Mine" } } } } },
    });
    const asAdmin = everyCell(["qa", "admin"], own);
    expect(refused(asAdmin)).toEqual([]);
    expect([...asAdmin.keys()]).toEqual(["danger", "danger/reset", "panel", "panel/approve"]);
    const later = everyCell(["qa"], own);
    expect(refused(later)).toEqual(["danger: foreign-cell"]);
    expect([...later.keys()]).toEqual(["danger", "panel", "panel/how"]);
  });

  it("chooses a template nobody is singled out for, and falls back from another role's — reported on the cell", () => {
    const loud = everyCell(["qa"], { pages: { desk: { cells: { note: { view: "loud" } } } } });
    expect(loud.get("note")).toMatchObject({ template: "loud", viewModel: { label: "NOTE" } });
    const reached = everyCell(["qa"], { pages: { desk: { cells: { panel: { view: "admin" } } } } });
    expect(reached.get("panel")).toMatchObject({
      template: "default",
      fallback: { requested: "admin", used: "default" },
    });
    expect(everyCell(["qa", "admin"], undefined).get("panel")).toMatchObject({ template: "admin" });
  });

  it("is given a model's template by the model, not by the cell a role picks it for", () => {
    // The same card twice, and the role picks its template for one of them: the other is no way in.
    const twice: ViewModels = {
      ...viewModels,
      pages: { desk: { default: list(cell("panel", "box"), { ...cell("panel", "box"), id: "panel-2" }) } },
    };
    const cells = everyCell(["qa"], { pages: { desk: { cells: { "panel-2": { view: "admin" } } } } }, twice);
    expect(cells.get("panel-2")).toMatchObject({ template: "default" });
  });

  it("keeps its tabs in another order", () => {
    const seen = { key: "one", content: list(cell("seen", "echo")) };
    const own = {
      pages: {
        desk: { cells: { tabs: { settings: { default: { tabs: [{ key: "two", content: list() }, seen] } } } } },
      },
    };
    expect(refused(everyCell(["qa"], own))).toEqual([]);
  });

  it("is not asked of a role's own view: the page's authors write it", () => {
    const tree: ViewModels = {
      ...viewModels,
      roles: { qa: { pages: { desk: { view: "qa", templates: { qa: list(cell("reset", "button")) } } } } },
    };
    expect(working(everyCell(["qa"], undefined, tree))).toEqual(["reset: button over widgets.desk.reset, default"]);
    // And what it gives is the person's to arrange.
    expect(refused(everyCell(["qa"], mine(list(cell("note", "field"), cell("reset", "button"))), tree))).toEqual([]);
  });
});

describe("a view file from somebody else", () => {
  const read = (roles: string[], template: { engine: string }, cells?: Record<string, WidgetUserViewModel>) =>
    viewLayoutCells({ ...input, overlays: overlayLayers(viewModels, roles, {}), roles }, template, cells);

  it.each(viewFiles)("regression: %s: the cell is named", (_, { refused: key, template, cells }) => {
    expect(read(["qa"], template, cells).foreign).toEqual([key]);
  });

  it("is held to what those it is for are given", () => {
    const danger = list(cell("note", "field"), cell("danger", "box"));
    expect(read(["qa", "admin"], danger).foreign).toEqual([]);
    expect(read([], danger).foreign).toEqual(["danger"]);
  });
});
