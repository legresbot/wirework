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
  type PageUserViewModel,
  type UserViewModels,
  type ViewModels,
  type WidgetEvents,
  type WidgetUserViewModel,
} from "@wirework/schema";
import { overlayLayers, shownLayers, viewLayoutCells, type Overlays } from "../index";
import { createMigrations, defineMigration, renameWidget, upgradeTrees } from "../migrations";
import { innerCellKey, innerOverlays, layoutChain, layoutsOf, locateLayoutAt, overlaysNamed } from "../nesting";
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
/** `refused`: the cells that do not work. `passedOver`: the ones the page shows as it would without the document. */
const ownViews = Object.entries(
  hostile("own-views") as Record<string, { refused: string[]; passedOver?: string[]; userViewModels: UserViewModels }>,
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

/** The cells of the layout `at` a container, opened as the builder's "Edit content" opens it: as a page of its own. */
function openedAt(
  at: string,
  roles: string[] | undefined,
  userViewModels: UserViewModels | undefined,
  tree = viewModels,
) {
  const layers = shownLayers(tree, overlayLayers(tree, roles, userViewModels), "desk");
  const located = locateLayoutAt(layoutEngines, tree, layers, "desk", at);
  if (located?.template === undefined) return undefined;
  const plan = resolvePage({
    ...input,
    viewModels: { ...tree, pages: { opened: { default: located.template as { engine: string } } } },
    page: "opened",
    overlays: overlaysNamed(located.overlays, "desk", "opened"),
  });
  if (plan.problem !== undefined) throw new Error(plan.problem);
  return plan.cells;
}
/** The layouts inside the containers that work, by the chain to each, with the cells the page shows there. */
const containers = (cells: Map<string, ResolvedCell>) =>
  [...cells].flatMap(([key, cell]) =>
    cell.problem !== undefined
      ? []
      : layoutsOf(cell.definition, cell.viewModel).map(({ path }) => {
          const prefix = innerCellKey(key, path, "");
          const inside = [...cells].filter(([k]) => k.startsWith(prefix) && !k.slice(prefix.length).includes("/"));
          return { at: layoutChain(key, path), shown: inside.map(([, found]) => found) };
        }),
  );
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
/** The page with the templates given for one of its widgets, beside the ones it has. */
const withTemplates = (tree: ViewModels, name: string, templates: object): ViewModels => {
  // The boundary: the page is a file of the corpus, and its widgets are templates by their names.
  const desk = tree.widgets["desk"] as Record<string, object>;
  return { ...tree, widgets: { desk: { ...desk, [name]: { ...desk[name], ...templates } } } };
};
/** The page with a layout in the second of its tabs: `tabs/tabs.1.content`. */
const withTab = (tree: ViewModels, content: { engine: string }): ViewModels =>
  withTemplates(tree, "tabs", {
    default: {
      tabs: [
        { key: "one", content: list() },
        { key: "two", content },
      ],
    },
  });

describe("a person's own view reaches for what the page does not give them", () => {
  const given = new Set([...working(everyCell(["qa"], undefined)), ...working(everyCell([], undefined))]);

  it.each(ownViews)(
    "regression: %s: nothing of it works, and the rest does",
    (_, { refused: keys, passedOver = [], userViewModels }) => {
      const cells = everyCell(["qa"], userViewModels);
      expect(refused(cells)).toEqual(keys.map((key) => `${key}: foreign-cell`));
      expect(working(cells).filter((line) => !given.has(line))).toEqual([]);
      for (const key of passedOver) {
        const { fallback, ...cell } = cells.get(key) ?? {};
        expect(cell).toEqual(everyCell(["qa"], undefined).get(key));
        expect(fallback).toMatchObject({ used: "default" });
      }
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
    "regression: %s: a container opened for editing shows what the page shows inside it",
    (_, { refused: keys, userViewModels }) => {
      const layouts = containers(everyCell(["qa"], userViewModels));
      expect(layouts.length + keys.length).toBeGreaterThan(0);
      for (const { at, shown } of layouts) expect([at, openedAt(at, ["qa"], userViewModels)]).toEqual([at, shown]);
      // A cell that is refused leads to no layout.
      for (const key of keys) expect(openedAt(key, ["qa"], userViewModels)).toBeUndefined();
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

  describe("a template of a cell", () => {
    const loud: UserViewModels = { pages: { desk: { cells: { note: { view: "loud" } } } } };
    const shownIn = (tree: ViewModels, roles: string[], own: UserViewModels, key: string) =>
      everyCell(roles, own, tree).get(key)?.template;
    const page = (templates: Record<string, { engine: string }>): ViewModels => ({
      ...viewModels,
      pages: { desk: { ...viewModels.pages?.["desk"], ...templates } },
    });
    const role = (name: string, desk: PageUserViewModel): ViewModels => ({
      ...viewModels,
      roles: { ...viewModels.roles, [name]: { pages: { desk } } },
    });

    it("is one the page shows that cell in, in whatever view — and the fallback from any other is reported", () => {
      expect(shownIn(page({ large: list(cell("note", "field", "loud")) }), ["qa"], loud, "note")).toBe("loud");
      expect(everyCell(["qa"], loud).get("note")).toMatchObject({
        template: "default",
        fallback: { requested: "loud", used: "default" },
      });
      // For another cell of the same model it says nothing.
      const other = { ...cell("note", "field", "loud"), id: "note-2" };
      expect(shownIn(page({ large: list(other) }), ["qa"], loud, "note")).toBe("default");
    });

    it("is one a role they hold shows it in: by the role's layout, by its choice, by its choice for one view", () => {
      const ways: PageUserViewModel[] = [
        { templates: { large: list(cell("note", "field", "loud")) } },
        { cells: { note: { view: "loud" } } },
        { viewCells: { short: { note: { view: "loud" } } } },
      ];
      for (const way of ways) {
        const tree = role("lead", way);
        expect(shownIn(tree, ["qa", "lead"], loud, "note")).toBe("loud");
        expect(shownIn(tree, ["qa"], loud, "note")).toBe("default");
      }
    });

    it("inside a card is one that card shows it in, or a role they hold", () => {
      const own: UserViewModels = { pages: { desk: { cells: { "review/remark": { view: "approval" } } } } };
      expect(shownIn(viewModels, ["qa"], own, "review/remark")).toBe("default");
      const forOne = role("lead", { viewCells: { default: { "review/remark": { view: "approval" } } } });
      expect(shownIn(forOne, ["qa", "lead"], own, "review/remark")).toBe("approval");
      expect(shownIn(forOne, ["qa"], own, "review/remark")).toBe("default");
      // The administrator's own card shows it so to the administrator, whatever their document says.
      const shared: UserViewModels = { pages: { desk: { view: "default" } } };
      expect(shownIn(viewModels, ["qa", "admin"], shared, "review/remark")).toBe("approval");
    });

    it("falls back to the one the page names for the cell, not to the one of the name default", () => {
      const tree: ViewModels = { ...viewModels, pages: { desk: { default: list(cell("note", "field", "loud")) } } };
      expect(shownIn(tree, ["qa"], mine(list(cell("note", "field", "default"))), "note")).toBe("loud");
      expect(shownIn(tree, ["qa"], mine(list(cell("note", "field", "gone"))), "note")).toBe("loud");
      // Where the page names one that is not there, everybody is shown the default.
      const missing: ViewModels = { ...viewModels, pages: { desk: { default: list(cell("note", "field", "gone")) } } };
      expect(shownIn(missing, ["qa"], mine(list(cell("note", "field", "gone"))), "note")).toBe("default");
    });

    it("falls back to the shared page's before a role's, and to the page's first view before the next", () => {
      const large = { large: list(cell("note", "field", "loud")) };
      const own = mine(list(cell("note", "field", "gone")));
      expect(shownIn(role("lead", { templates: large }), ["qa", "lead"], own, "note")).toBe("default");
      expect(shownIn(page(large), ["qa"], own, "note")).toBe("default");
    });

    it("is the page's new one once its authors switch, without what the person set for the old one", () => {
      const own = mine(list(cell("note", "field")), {
        cells: { note: { settings: { default: { label: "Mine" } } } },
      });
      const shown = (tree: ViewModels) => everyCell(["qa"], own, tree).get("note");
      const switched = { ...viewModels, pages: { desk: { default: list(cell("note", "field", "loud")) } } };
      expect(shown(viewModels)).toMatchObject({ template: "default", viewModel: { label: "Mine" } });
      expect(shown(switched)).toMatchObject({ template: "loud", viewModel: { label: "NOTE" } });
      const file = (tree: ViewModels) =>
        viewLayoutCells({ ...input, viewModels: tree, overlays: [] }, list(cell("note", "field")), undefined).foreign;
      expect([file(viewModels), file(switched)]).toEqual([[], ["note"]]);
    });

    it("that nobody is shown the cell in is warned about at the start, with what to do; one that a role is shown is not", () => {
      const warnings = (tree: ViewModels, key: string, view: string) => {
        const userViewModels = { pages: { desk: { cells: { [key]: { view } } } } };
        const found = validateViewModels({ ...input, viewModels: tree, userViewModels }).warnings;
        return new Set(found.flatMap(({ location, message }) => (location.startsWith("user ") ? [message] : [])));
      };
      const picked = (key: string, view: string) => role("lead", { cells: { [key]: { view } } });
      const passedOver = (name: string, view: string) =>
        `template "${view}" is not one the page shows this cell in at "widgets.desk.${name}" — falling back to "default"`;
      expect(warnings(viewModels, "note", "loud")).toEqual(
        new Set([`${passedOver("note", "loud")}; to offer it, name it for this cell in a layout of the page`]),
      );
      expect(warnings(page({ large: list(cell("note", "field", "loud")) }), "note", "loud")).toEqual(new Set());
      expect(warnings(picked("note", "loud"), "note", "loud")).toEqual(new Set());
      // Inside a card, and in a tab, a layout of the page offers nothing: there it takes a role.
      for (const key of ["outer/panel", "tabs/tabs.1.content/panel"]) {
        const tree = (from: ViewModels) => withTab(from, list(cell("panel", "box")));
        const advised = new Set([`${passedOver("panel", "admin")}; to offer it, let a role pick it for this cell`]);
        expect(warnings(tree(viewModels), key, "admin")).toEqual(advised);
        expect(warnings(tree(page({ large: list(cell("panel", "box", "admin")) })), key, "admin")).toEqual(advised);
        expect(warnings(tree(picked(key, "admin")), key, "admin")).toEqual(new Set());
      }
      // One that is not there cannot be offered.
      expect(warnings(viewModels, "note", "gone")).toEqual(
        new Set(['template "gone" missing at "widgets.desk.note" — falling back to "default"']),
      );
    });

    it("regression: is the same in a card that is opened for editing, whatever else the page shows the cell in", () => {
      const tree = page({ large: list(cell("panel", "box", "admin")) });
      const own: UserViewModels = { pages: { desk: { cells: { "outer/panel": { view: "admin" } } } } };
      for (const document of [own, {}, undefined]) {
        const onThePage = everyCell(["qa"], document, tree).get("outer/panel");
        expect(openedAt("outer", ["qa"], document, tree)?.[0]).toEqual(onThePage);
        expect(onThePage?.template).toBe("default");
      }
    });

    it("leads into the same card when it is opened for editing", () => {
      const inOuter = list(cell("panel", "box", "admin"));
      const own: UserViewModels = {
        pages: { desk: { cells: { outer: { settings: { default: { content: inOuter } } } } } },
      };
      expect(openedAt("outer/panel", ["qa"], own)?.map(({ key }) => key)).toEqual(["how"]);
      // A role that is shown it so there is led to that one.
      const tree = role("lead", { cells: { "outer/panel": { view: "admin" } } });
      expect(openedAt("outer/panel", ["qa"], own, tree)?.map(({ key }) => key)).toEqual(["how"]);
      expect(openedAt("outer/panel", ["qa", "lead"], own, tree)?.map(({ key }) => key)).toEqual(["approve"]);
      // And a template that everybody is shown the cell in stays what it is there.
      const everyones: ViewModels = {
        ...viewModels,
        widgets: {
          desk: {
            ...(viewModels.widgets?.["desk"] as object),
            outer: { default: { content: list(cell("panel", "box", "admin")) } },
          },
        },
      };
      expect(openedAt("outer", ["qa"], {}, everyones)?.map(({ template }) => template)).toEqual(["admin"]);
    });
  });

  describe("inside a card", () => {
    const withContent = (name: string, content: object): UserViewModels => ({
      pages: { desk: { cells: { [name]: { settings: { default: { content } } } } } },
    });
    const inPanel = (roles: ViewModels["roles"], held: string[], ...cells: CellBase[]) =>
      refused(everyCell(held, withContent("panel", list(...cells)), { ...viewModels, roles }));

    it("arranges what the card holds in the template and in the version of every role they hold", () => {
      const roles = {
        qa: withContent("panel", list(cell("note", "field"))),
        lead: withContent("panel", list(cell("approve", "button"))),
      };
      const all = [cell("how", "echo"), cell("note", "field"), cell("approve", "button")];
      expect(inPanel(roles, ["qa", "lead"], ...all)).toEqual([]);
      expect(inPanel(roles, ["qa"], ...all)).toEqual(["panel/approve: foreign-cell"]);
      expect(inPanel(roles, ["lead"], ...all)).toEqual(["panel/note: foreign-cell"]);
    });

    it("arranges what the roles they hold make of the card together, and for one view alone", () => {
      // The card holds nothing of its own: one role says the engine, the other the cells.
      const roles = {
        qa: withContent("empty", { engine: "list" }),
        lead: withContent("empty", { cells: [cell("approve", "button")] }),
        chief: {
          pages: {
            desk: {
              viewCells: { short: withContent("empty", list(cell("reset", "button"))).pages?.["desk"]?.cells ?? {} },
            },
          },
        },
      };
      const tree: ViewModels = {
        ...viewModels,
        roles,
        pages: { desk: { default: list(cell("empty", "box")) } },
        widgets: { desk: { ...(viewModels.widgets?.["desk"] as object), empty: { default: {} } } },
      };
      const own = withContent("empty", list(cell("approve", "button"), cell("reset", "button")));
      const inEmpty = (held: string[]) => refused(everyCell(held, own, tree));
      expect(inEmpty(["qa", "lead", "chief"])).toEqual([]);
      expect(inEmpty(["qa", "lead"])).toEqual(["empty/reset: foreign-cell"]);
      expect(inEmpty(["qa", "chief"])).toEqual(["empty/approve: foreign-cell"]);
    });

    it("regression: shows a layout the widget's schema brings by default, and arranges it", () => {
      const kit: AnyWidgetDefinition = {
        type: "kit",
        io: nothing,
        events: NO_EVENTS,
        viewModel: widgetBindingsSchema(nothing, NO_EVENTS).extend({
          title: z.string().optional(),
          content: pageViewModelSchema.default(list(cell("note", "field"), cell("how", "echo"))),
        }),
        contains: ["content"],
        component: () => null,
      };
      const tree: ViewModels = {
        ...viewModels,
        pages: { desk: { default: list(cell("kit", "kit")) } },
        widgets: { desk: { ...(viewModels.widgets?.["desk"] as object), kit: { default: {} } } },
      };
      const inKit = (own: UserViewModels) => {
        const kits = { ...input, viewModels: tree, registry: registryWith(...widgets, kit) };
        const plan = resolvePage({ ...kits, roles: ["qa"], userViewModels: own });
        const [found] = plan.problem === undefined ? plan.cells : [];
        if (found === undefined || found.problem !== undefined) throw new Error("the kit does not work");
        const [held] = layoutsOf(found.definition, found.viewModel);
        const overlays = innerOverlays(plan.overlays, "desk", found, "content");
        const cells = resolveTemplate(layoutEngines, held?.template).cells ?? [];
        expect(validateViewModels({ ...kits, userViewModels: own }).ok).toBe(!cells.some(({ id }) => id === "roles"));
        const shown = resolveCells(cells, { ...kits, overlays });
        // A view file with the same layout is held to the same.
        const file = viewLayoutCells(
          { ...kits, overlays: [] },
          list(cell("kit", "kit")),
          own.pages?.["desk"]?.cells ?? {},
        );
        expect(file.foreign).toEqual(shown.flatMap(({ key, problem }) => (problem ? [`kit/${key}`] : [])));
        return shown.map(({ key, problem }) => [key, problem?.kind]);
      };
      expect(inKit({})).toEqual([
        ["note", undefined],
        ["how", undefined],
      ]);
      expect(inKit({ pages: { desk: { cells: { kit: { settings: { default: { title: "Mine" } } } } } } })).toEqual([
        ["note", undefined],
        ["how", undefined],
      ]);
      expect(inKit(withContent("kit", list(cell("how", "echo"), cell("roles", "field"))))).toEqual([
        ["how", undefined],
        ["roles", "foreign-cell"],
      ]);
    });
  });

  it("is told apart from what may still be theirs while their roles are not known", () => {
    const own = mine(list(cell("note", "field"), cell("danger", "box"), cell("roles", "field")));
    const plan = resolvePage({ ...input, userViewModels: own });
    expect(plan.problem === undefined && plan.cells.map(({ key, problem }) => [key, problem?.kind])).toEqual([
      ["note", undefined],
      ["danger", "awaiting-roles"],
      ["roles", "foreign-cell"],
    ]);
    expect(refused(everyCell([], own))).toEqual(["danger: foreign-cell", "roles: foreign-cell"]);
  });

  it("leads into a container of the shown view when a view of their own holds another cell of that id", () => {
    const tree: ViewModels = {
      ...viewModels,
      pages: { desk: { ...viewModels.pages?.["desk"], large: list(cell("panel", "box")) } },
    };
    const other = list({ ...cell("panel", "box"), model: "widgets.desk.danger" });
    const own: UserViewModels = { pages: { desk: { view: "large", templates: { default: other } } } };
    expect(openedAt("panel", ["qa"], own, tree)?.map(({ key }) => key)).toEqual(["how"]);
  });

  it("regression: is measured by one walk of the page, however many cells it has", () => {
    let walks = 0;
    const counted = { ...listEngine, cells: (template: never) => ((walks += 1), listEngine.cells(template)) };
    let widgetsRead = 0;
    const watched = new Proxy(viewModels.widgets ?? {}, {
      ownKeys: (target) => ((widgetsRead += 1), Reflect.ownKeys(target)),
    });
    const large = { ...input, viewModels: { ...viewModels, widgets: watched }, layoutEngines: enginesWith(counted) };
    const read = (...cells: CellBase[]) => {
      walks = 0;
      widgetsRead = 0;
      resolvePage({ ...large, roles: ["qa"], userViewModels: mine(list(...cells)) });
      viewLayoutCells({ ...large, overlays: [], roles: ["qa"] }, list(...cells), {
        panel: { settings: { default: { content: list(...cells) } } },
      });
      return [walks, widgetsRead];
    };
    const one = read(cell("panel", "box", "admin"));
    const same = Array.from({ length: 500 }, () => cell("panel", "box", "admin"));
    const foreign = same.map((found, index) => ({ ...found, id: `panel-${index}` }));
    expect(read(...same, ...foreign, ...foreign)).toEqual(one);
    expect(one[1]).toBeLessThan(5);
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
  const read = (
    roles: string[],
    template: { engine: string },
    cells?: Record<string, WidgetUserViewModel>,
    tree = viewModels,
  ) =>
    viewLayoutCells({ ...input, viewModels: tree, overlays: overlayLayers(tree, roles, {}), roles }, template, cells);

  it.each(viewFiles)("regression: %s: the cell is named", (_, { refused: key, template, cells }) => {
    expect(read(["qa"], template, cells).foreign).toEqual([key]);
  });

  it("is held to what those it is for are given", () => {
    const danger = list(cell("note", "field"), cell("danger", "box"));
    expect(read(["qa", "admin"], danger).foreign).toEqual([]);
    expect(read([], danger).foreign).toEqual(["danger"]);
    // Inside a card by the template the layout is for: the administrator's card holds the button, everybody's does not.
    const inPanel = (name: string) => ({
      panel: { settings: { [name]: { content: list(cell("approve", "button")) } } },
    });
    const panel = list(cell("panel", "box"));
    expect(read(["qa", "admin"], panel, inPanel("admin")).foreign).toEqual([]);
    expect(read(["qa", "admin"], panel, inPanel("default")).foreign).toEqual(["panel/approve"]);
    // And by the version of the card that a role of theirs is shown.
    const lead = { pages: { desk: { cells: inPanel("default") } } };
    const tree = { ...viewModels, roles: { ...viewModels.roles, lead } };
    expect(read(["qa", "lead"], panel, inPanel("default"), tree).foreign).toEqual([]);
    expect(read(["qa"], panel, inPanel("default"), tree).foreign).toEqual(["panel/approve"]);
  });

  it("brings no other widget under an id that a role of theirs picks a template for", () => {
    const panel = { ...cell("panel", "box", "admin") };
    expect(read(["qa", "admin"], list(panel)).foreign).toEqual([]);
    expect(read(["qa", "admin"], list({ ...panel, widget: "field" })).foreign).toEqual(["panel"]);
    expect(read(["qa", "admin"], list({ ...panel, model: "widgets.desk.danger" })).foreign).toEqual(["panel"]);
  });

  it("brings a layout for every template the card is shown in, the view's or not", () => {
    const large = { large: list(cell("panel", "box", "admin")) };
    const tree = { ...viewModels, pages: { desk: { ...viewModels.pages?.["desk"], ...large } } };
    const cells = {
      panel: {
        settings: {
          default: { content: list(cell("how", "echo")) },
          admin: { content: list(cell("approve", "button")) },
        },
      },
    };
    expect(read(["qa"], list(cell("panel", "box")), cells, tree)).toMatchObject({ cells, foreign: [] });
    expect(read(["qa"], list(cell("panel", "box")), cells).foreign).toEqual(["panel"]);
  });

  /** A layout for the administrator's version of the panel. */
  const forAdmin = { settings: { admin: { content: list(cell("approve", "button")) } } };

  it("is refused for one template the card is not shown in, also after others that it is", () => {
    const how = { content: list(cell("how", "echo")) };
    const large = { desk: { ...viewModels.pages?.["desk"], large: list(cell("panel", "box", "wide")) } };
    const tree = { ...withTemplates(viewModels, "panel", { wide: how }), pages: large };
    const good = { default: how, wide: how };
    const panel = list(cell("panel", "box"));
    expect(read(["qa"], panel, { panel: { settings: good } }, tree).foreign).toEqual([]);
    expect(read(["qa"], panel, { panel: { settings: { ...good, ...forAdmin.settings } } }, tree).foreign).toEqual([
      "panel",
    ]);
  });

  it("is held to the same for a card in a tab: the template a role of theirs picks for it THERE", () => {
    const key = "tabs/tabs.1.content/panel";
    const lead = { pages: { desk: { cells: { [key]: { view: "admin" } } } } };
    const tree = withTab({ ...viewModels, roles: { ...viewModels.roles, lead } }, list(cell("panel", "box")));
    const tabs = list(cell("tabs", "box"));
    expect(read(["qa", "lead"], tabs, { [key]: forAdmin }, tree).foreign).toEqual([]);
    expect(read(["qa"], tabs, { [key]: forAdmin }, tree).foreign).toEqual([key]);
  });

  it("is held to the version of the outer card its view names, not to another one", () => {
    const wide = { wide: { content: list(cell("panel", "box", "admin")) } };
    const large = { desk: { ...viewModels.pages?.["desk"], large: list(cell("outer", "box", "wide")) } };
    const tree = { ...withTemplates(viewModels, "outer", wide), pages: large };
    const inOuter = (template: string, name: string) =>
      read(
        ["qa"],
        list(cell("outer", "box", template)),
        { "outer/panel": { settings: { [name]: { content: list() } } } },
        tree,
      ).foreign;
    expect([inOuter("default", "default"), inOuter("wide", "admin")]).toEqual([[], []]);
    expect([inOuter("default", "admin"), inOuter("wide", "default")]).toEqual([["outer/panel"], ["outer/panel"]]);
  });
});
