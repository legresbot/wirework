/**
 * Hidden widgets shown again, in EVERY layout engine this application registers (doc/ADR/0026-customization-ux.md,
 * "Hidden, not gone"). It stands here because the builder package knows no engine and no engine knows the builder:
 * the application is where they meet. The press on a button is another file's; here it is the ops an edit replays.
 */
import { describe, expect, it } from "vitest";
import type { AnyLayoutEngine, PageUserViewModel, PageViewModel } from "@wirework/schema";
import {
  DEFAULT_BUILDER_NAMING,
  hiddenCells,
  placeOf,
  removeCellOp,
  restoreCellOp,
  type EditableTrees,
  type EditContext,
  type Op,
} from "@wirework/builder";
import { createLayoutEngines, createRegistry } from "@wirework/engine";
import { cssGridEngine } from "@wirework/engine-css-grid";
import { flexRowsEngine } from "@wirework/engine-flex-rows";
import { flexLayoutEngine } from "@wirework/engine-flexlayout";
import { gridstackEngine } from "@wirework/engine-gridstack";
import { reactGridLayoutEngine } from "@wirework/engine-react-grid-layout";

type Box = { x: number; y: number; w: number; h: number };
const cell = (id: string) => ({ id, widget: "note", model: `widgets.${id}`, template: "default" });
const IDS = ["a", "b", "c", "d"];
/** The view an edit makes for a person who has none. */
const OWN = "my-own";

/** `a` over the full width, `b` and the higher `c` side by side, `d` under both — in each engine's own words. */
const boxes: Record<string, Box> = {
  a: { x: 0, y: 0, w: 12, h: 2 },
  b: { x: 0, y: 2, w: 5, h: 3 },
  c: { x: 5, y: 2, w: 7, h: 4 },
  d: { x: 0, y: 6, w: 12, h: 1 },
};
const grid = (engine: string) => ({ engine, cells: IDS.map((id) => ({ ...cell(id), ...boxes[id] })) });
const tabset = (weight: number, ...ids: string[]) => ({
  type: "tabset",
  weight,
  children: ids.map((id) => ({ type: "tab", id, name: id, component: "cell" })),
});

/** The grids' drawing libraries close every gap upwards and report where the cells stand then; the others report nothing. */
function closed(layout: PageViewModel): PageViewModel {
  const cells = (layout as unknown as { cells: (Box & { id: string })[] }).cells;
  const meets = (a: Box, b: Box) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
  const placed: (Box & { id: string })[] = [];
  for (const one of [...cells].sort((a, b) => a.y - b.y || a.x - b.x)) {
    let { y } = one;
    while (y > 0 && !placed.some((other) => meets({ ...one, y: y - 1 }, other))) y -= 1;
    placed.push({ ...one, y });
  }
  return { ...layout, cells: cells.map((one) => placed.find(({ id }) => id === one.id)) } as PageViewModel;
}

const engines: [string, AnyLayoutEngine, PageViewModel, (layout: PageViewModel) => PageViewModel][] = [
  ["react-grid-layout", reactGridLayoutEngine, grid("react-grid-layout"), closed],
  ["gridstack", gridstackEngine, grid("gridstack"), closed],
  [
    "flex-rows",
    flexRowsEngine,
    {
      engine: "flex-rows",
      rows: [
        { cells: [{ ...cell("a"), classes: "w-full" }] },
        { classes: "items-center", cells: [cell("b"), { ...cell("c"), classes: "flex-1" }] },
        { cells: [cell("d")] },
      ],
    } as PageViewModel,
    (layout) => layout,
  ],
  [
    "css-grid",
    cssGridEngine,
    {
      engine: "css-grid",
      areas: ["a a", "b c", ". c", "d d"],
      rows: ["auto", "4rem", "1fr", "auto"],
      cells: IDS.map(cell),
    } as PageViewModel,
    (layout) => layout,
  ],
  [
    "flexlayout",
    flexLayoutEngine,
    {
      engine: "flexlayout",
      cells: IDS.map(cell),
      model: {
        global: {},
        borders: [],
        layout: { type: "row", children: [tabset(60, "a", "b"), tabset(40, "c", "d")] },
      },
    } as PageViewModel,
    (layout) => layout,
  ],
];

/** Every way to take `count` of the ids, in every order. */
const orders = (count: number, from: readonly string[] = IDS): string[][] =>
  count === 0
    ? [[]]
    : from.flatMap((id) =>
        orders(
          count - 1,
          from.filter((other) => other !== id),
        ).map((rest) => [id, ...rest]),
      );

/** An edit of a person's own view: what it hides and shows again, each press seen by the library that draws it. */
function editOf(engine: AnyLayoutEngine, page: PageViewModel, reported: (layout: PageViewModel) => PageViewModel) {
  const layoutEngines = createLayoutEngines();
  layoutEngines.register(engine);
  const registry = createRegistry();
  const where = { registry, layoutEngines, page: "demo", at: undefined, target: "user", roles: undefined } as const;
  let shown: EditableTrees = {
    viewModels: {
      pages: { demo: { default: page } },
      widgets: Object.fromEntries(IDS.map((id) => [id, { default: {} }])),
    },
    userViewModels: {},
  };
  const states = [shown];
  const own = (): PageUserViewModel => shown.userViewModels.pages?.["demo"] ?? {};
  const layout = () => own().templates?.[OWN] as PageViewModel;
  const press = (op: (ctx: EditContext) => Op) => {
    const ctx = { ...where, naming: DEFAULT_BUILDER_NAMING, view: own().view ?? "default" };
    shown = op(ctx)(shown);
    const demo = { ...own(), templates: { [OWN]: reported(layout()) } };
    shown = { ...shown, userViewModels: { pages: { demo } } };
    states.push(shown);
  };
  return {
    layout,
    hide: (id: string) => press((ctx) => removeCellOp(ctx, id)),
    show: (id: string) => {
      const hidden = hiddenCells(where, states).find((candidate) => candidate.id === id);
      if (hidden === undefined) throw new Error(`"${id}" is not hidden`);
      press((ctx) => restoreCellOp(ctx, hidden, placeOf(where, states, hidden)));
    },
  };
}

describe.each(engines)("widgets hidden and shown again in %s", (_name, engine, page, reported) => {
  it.each([1, 2, 3])("%i of them come back each to its own place, first or last hidden first", (count) => {
    const wrong = orders(count).flatMap((hidden) =>
      [hidden, [...hidden].reverse()]
        .filter((again) => {
          const edit = editOf(engine, page, reported);
          hidden.forEach(edit.hide);
          again.forEach(edit.show);
          return JSON.stringify(edit.layout()) !== JSON.stringify(page);
        })
        .map((again) => `hidden ${hidden.join(", ")}; shown ${again.join(", ")}`),
    );
    expect(wrong).toEqual([]);
  });
});
