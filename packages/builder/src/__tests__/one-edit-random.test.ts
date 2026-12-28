/**
 * What Save writes is the page that was shown (doc/ADR/0009-containers.md): changes on every level in any order — in
 * the layouts, and to the widgets that hold them: a tab taken away, a card wrapped or reset, a widget out and another
 * in, a layout put back by its text —, and the page before Save against the page after it. Also while somebody else
 * edits the page and saves in between: then what they did stays, where this edit did nothing. The seeds are fixed.
 */
import { act } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { getPath } from "@wirework/schema";
import { layoutChain, layoutsOf, resolvePage, type ResolvedCell } from "@wirework/engine";
import { chained, plannedInput, type EditTarget } from "../page-edits";
import type { EditableTrees } from "../use-commit";
import { layoutIn } from "../page-cells";
import { withCopy } from "../page-copy";
import { engines, host, nested, noActions, registry, rolesOf, TARGETS } from "./nested-host";

type Host = ReturnType<typeof host>;

/** Numbers below 1 that look random and are the same for a seed (mulberry32). */
function dice(seed: number) {
  let state = seed;
  const next = () => {
    state = (state + 0x6d2b79f5) | 0;
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
  const one = <T>(items: readonly T[]): T | undefined => items[Math.floor(next() * items.length)];
  return { next, one };
}
type Dice = ReturnType<typeof dice>;

const inside = ({ key, definition, viewModel }: ResolvedCell) =>
  definition === undefined ? [] : layoutsOf(definition, viewModel).map(({ path }) => ({ cellId: key, path }));

/** What the tabs of a widget are called; what is in them is seen as a layout. */
const labelsOf = ({ viewModel }: ResolvedCell): unknown => {
  const tabs: unknown = getPath(viewModel, "tabs");
  return Array.isArray(tabs) ? tabs.map((tab) => getPath(tab, "label")) : tabs;
};

/** The page as whoever it is for sees it: every layout, down into the widgets, and what each widget says. */
function seen(trees: EditableTrees, target: EditTarget, idOf = (key: string) => key, at?: string): unknown {
  const where = { layoutEngines: engines, page: "demo", at, target, roles: rolesOf(target) };
  const plan = resolvePage({ ...plannedInput(where, trees), registry, layoutEngines: engines, actions: noActions });
  if (plan.problem !== undefined) return plan.problem;
  return plan.cells.map((cell) => ({
    is: [idOf(cell.key), cell.widget, cell.problem?.kind],
    says: [getPath(cell.viewModel, "label"), getPath(cell.viewModel, "title"), labelsOf(cell)],
    inside: inside(cell).map(({ cellId, path }) => seen(trees, target, idOf, chained(at, layoutChain(cellId, path)))),
  }));
}
const shown = ({ now }: Host, target: EditTarget): string => {
  const { shownViewModels: viewModels, shownUserViewModels: userViewModels = {}, savedId } = now().editing;
  return JSON.stringify(seen({ viewModels, userViewModels }, target, savedId), null, 1);
};

/** How many edits are made up for each audience. */
const SEEDS = 12;

/** What a widget reads and does: a counter works with nothing less. */
const wiring = (widget: string) =>
  widget === "counter"
    ? { inputs: { value: "demo.count" }, on: { changed: [{ set: "demo.count" }] } }
    : { inputs: {}, on: {} };

/** The form of a widget opened, and what is to be typed in it. */
function form({ now }: Host, { next, one }: Dice, step: number, widgets = ["counter", "box", "shelf"]) {
  const cell = one(
    now().editing.cells.filter(({ problem, widget }) => problem === undefined && widgets.includes(widget)),
  );
  if (cell === undefined) return undefined;
  act(() => now().editing.selectCell(cell.key));
  const open = now().editing.editingCell;
  if (open === undefined) return undefined;
  const tabs: unknown = getPath(cell.viewModel, "tabs");
  const bindings = wiring(cell.widget);
  if (!Array.isArray(tabs)) {
    return { open, bindings, settings: { [cell.widget === "box" ? "title" : "label"]: `Said ${step}` } };
  }
  const gone = Math.floor(next() * tabs.length);
  const fewer = tabs.filter((_, index) => index !== gone);
  return {
    open,
    bindings,
    settings: { tabs: next() < 0.7 ? fewer : [...(tabs as unknown[]), { label: `Tab ${step}` }] },
  };
}

/** The shown layout put back to the saved one by its text. */
function backByText({ now }: Host) {
  act(() => now().structure.show());
  act(() => now().structure.change(now().structure.savedText));
  act(() => now().structure.goBack());
}

/** A widget's form filled and taken to the page; `forms`: the widgets that were. */
function fill(page: Host, rolls: Dice, number: number, forms?: Set<string>) {
  const filled = form(page, rolls, number);
  if (filled === undefined) return;
  forms?.add(filled.open.model);
  act(() => page.now().editing.saveWidget(filled.open, filled.bindings, filled.settings));
}

/** One change, or one step in or out: what it was. */
function step(page: Host, rolls: Dice, number: number, forms?: Set<string>): string {
  const { now } = page;
  const { next, one } = rolls;
  const { editing, structure, layout } = now();
  const at = now().at ?? "the page";
  const cellId = one(editing.cells)?.key ?? "";
  const holder = one(editing.cells.flatMap(inside));
  const hidden = one(editing.hiddenCells);
  const widget = one(["counter", "box", "shelf"]) ?? "counter";
  const says = { counter: { label: "New" }, box: { title: "New" }, shelf: { tabs: [{ label: "A" }, { label: "B" }] } };
  /** One press. What takes several does each by itself: the page has to be shown between them. */
  const press = (does: () => unknown) => () => act(() => void does());
  const moves: Record<string, [weight: number, does: () => void]> = {
    in: [holder === undefined ? 0 : 6, press(() => holder && layout.editLayout(holder.cellId, holder.path))],
    up: [now().at === undefined ? 0 : 5, press(() => layout.goUp())],
    "take out": [3, press(() => editing.removeCellById(cellId))],
    "show again": [hidden === undefined ? 0 : 3, press(() => editing.restoreCell(hidden?.id ?? ""))],
    add: [3, press(() => editing.placeWidget(widget, wiring(widget), says[widget as keyof typeof says]))],
    wrap: [3, press(() => editing.wrapCell(cellId, "box"))],
    reset: [
      editing.ownLayoutCells.length === 0 ? 0 : 5,
      press(() => editing.resetLayout(one(editing.ownLayoutCells) ?? "")),
    ],
    form: [4, () => fill(page, rolls, number, forms)],
    "back by text": [3, () => backByText(page)],
    undo: [1, press(() => structure.undo())],
    redo: [1, press(() => structure.redo())],
  };
  let left = next() * Object.values(moves).reduce((sum, [weight]) => sum + weight, 0);
  const [name, [, does]] = Object.entries(moves).find(([, [weight]]) => (left -= weight) < 0) ?? [
    "nothing",
    [0, () => undefined],
  ];
  does();
  return `${name} ${cellId} (${at})`;
}

/** An edit of some steps on a page of its own, with nothing saved yet. */
function edited(target: EditTarget, seed: number, steps: number) {
  const page = host({ target, roles: rolesOf(target) });
  const rolls = dice(seed);
  page.begin();
  const did = Array.from({ length: steps }, (_, number) => step(page, rolls, number));
  return { page, rolls, did };
}

describe("what Save writes is the page that is shown", () => {
  it.each(TARGETS)(
    "%s, whatever was changed on whatever level — and once more on the page it gives",
    (_, target) => {
      for (let seed = 1; seed <= SEEDS; seed += 1) {
        const { page, rolls, did } = edited(target, seed, 12);
        for (const round of [1, 2]) {
          if (round === 2) {
            page.begin();
            for (let number = 12; number < 24; number += 1) did.push(step(page, rolls, number));
          }
          const before = shown(page, target);
          const waiting = page.waiting();
          const outcome = page.save();
          did.push(`Save, ${waiting} waiting: ${outcome ?? ""}`);
          const what = `seed ${seed}: ${did.join("; ")}`;
          expect(shown(page, target), what).toBe(before);
          // Nothing is counted that is not saved, and nothing saved that is not counted.
          expect(outcome, what).toBe(waiting > 0 ? "committed" : "unchanged");
        }
        page.leave();
      }
    },
    60_000,
  );

  it.each(TARGETS)(
    "%s, with something typed that is not taken to the page yet",
    (_, target) => {
      for (let seed = 101; seed <= 100 + SEEDS; seed += 1) {
        // The same edit twice: in one what is typed is taken to the page, and shows what the other has to save.
        const [taken, typed] = [edited(target, seed, 12), edited(target, seed, 12)];
        const asText = seed % 2 === 0;
        for (const { page, rolls } of [taken, typed]) {
          if (asText) {
            act(() => page.now().structure.show());
            act(() => page.now().structure.change(` ${page.now().structure.savedText}`));
          } else {
            // Once a person has a layout of their own in a tab, the tabs in their form are not the ones the page shows.
            const filled = form(page, rolls, 12, target === "base" ? undefined : ["counter", "box"]);
            act(() => filled?.open.typed?.({ bindings: filled.bindings, settings: filled.settings, rewired: false }));
          }
        }
        act(() => taken.page.now().structure.goBack());
        act(() => void taken.page.now().editing.leaveCell());
        const before = shown(taken.page, target);
        typed.page.save();
        expect(shown(typed.page, target), `seed ${seed}: ${typed.did.join("; ")}`).toBe(before);
        taken.page.leave();
        typed.page.leave();
      }
    },
    60_000,
  );
});

/** The nested page with every widget a builder's: what is taken out for everyone is gone, with what it says. */
const built = (): EditableTrees =>
  JSON.parse(
    JSON.stringify(nested()).replaceAll("widgets.team.", "widgets.custom.").replace('"team":', '"custom":'),
  ) as EditableTrees;

/** What each widget of the shared page is called, by the path of its template. */
const words = ({ viewModels }: EditableTrees): Map<string, unknown> =>
  new Map(
    Object.entries(viewModels.widgets["custom"] ?? {}).map(([id, templates]) => [
      `widgets.custom.${id}`,
      getPath(templates, "default.label") ?? getPath(templates, "default.title"),
    ]),
  );

/** Every layout of the shared page, by where it is: the cells in it, what is wrong with them, and the widget it is inside of. */
function layouts(
  trees: EditableTrees,
  at?: string,
  holder?: string,
): [at: string, holds: [string, string | undefined]][] {
  const where = { layoutEngines: engines, page: "demo", at, target: "base" as const, roles: [] };
  const plan = resolvePage({ ...plannedInput(where, trees), registry, layoutEngines: engines, actions: noActions });
  const cells = plan.problem === undefined ? plan.cells : [];
  return [
    [
      at ?? "the page",
      [JSON.stringify([layoutIn(where, trees)?.template, cells.map((cell) => cell.problem?.kind)]), holder],
    ],
    ...cells.flatMap((cell) =>
      inside(cell).flatMap(({ cellId, path }) => layouts(trees, chained(at, layoutChain(cellId, path)), cell.model)),
    ),
  ];
}

describe("somebody else edits the page and saves while the edit is open", () => {
  it.each(TARGETS)(
    "%s: the page that is shown is saved, what they did stays where this edit did nothing, and nothing becomes a change by it",
    (_, target) => {
      const roles = rolesOf(target);
      for (let seed = 201; seed <= 200 + 4 * SEEDS; seed += 1) {
        const forms = new Set<string>();
        const page = host({ target, roles, trees: built() });
        const rolls = dice(seed);
        const did: string[] = [];
        const some = (steps: number) => {
          for (let number = 0; number < steps; number += 1) did.push(step(page, rolls, did.length, forms));
        };
        page.begin();
        some(3);
        // What is taken out and put back is where somebody else's change is lost most easily.
        const out = rolls.one(page.now().editing.cells)?.key;
        act(() => out !== undefined && page.now().editing.removeCellById(out));
        backByText(page);
        did.push(`out and back ${out ?? "nothing"} (${page.now().at ?? "the page"})`);
        some(seed % 3);
        const before = page.waiting();
        const other = host({ target: "base", trees: page.now().stored });
        other.begin();
        fill(other, rolls, 100);
        const theirs = Array.from({ length: 2 }, (_, number) => step(other, rolls, 101 + number));
        other.save();
        const stored = other.now().stored;
        other.leave();
        const said = [...words(stored)].filter(([model, word]) => words(page.now().stored).get(model) !== word);
        page.given({ target, roles, trees: stored });
        did.push(`THEY: a form, ${theirs.join("; ")}`);
        const what = () => `seed ${seed}: ${did.join("; ")}`;
        // A widget shown again is put beside what they added, not among it: that is a change by now.
        const again = did.some((one) => one.startsWith("show again"));
        if (before === 0 && !again) expect(page.waiting(), what()).toBe(0);
        some(seed % 2);
        const [now, waiting] = [shown(page, target), page.waiting()];
        // By the names they are saved under: somebody else's widget has another one in the edit when both chose the same.
        const { savedId } = page.now().editing;
        const [changed, filled] = [page.names().map(savedId), new Set([...forms].map(savedId))];
        const { lost } = page.now().structure.place;
        const outcome = page.save();
        // What has no place any more is said to be left out, and is.
        if (lost === 0) expect(shown(page, target), what()).toBe(now);
        expect(outcome, what()).toBe(waiting > 0 ? "committed" : "unchanged");
        const saved = page.now().stored;
        const kept = said.filter(([model]) => words(saved).has(model) && !filled.has(model));
        expect(
          kept.map(([model]) => [model, words(saved).get(model)]),
          what(),
        ).toEqual(kept);
        const after = new Map(layouts(saved));
        const left = layouts(stored).filter(
          ([at, [, holder]]) =>
            after.has(at) && (target !== "base" || (!changed.includes(at) && !filled.has(holder ?? ""))),
        );
        expect(
          left.map(([at]) => [at, after.get(at)]),
          what(),
        ).toEqual(left);
        page.leave();
      }
    },
    60_000,
  );
});

describe("Save as a new version, for everyone", () => {
  it("where it is not locked the new one is the page that is shown, and the old one keeps every layout, also inside its widgets", () => {
    let copied = 0;
    for (let seed = 301; seed <= 300 + 8 * SEEDS; seed += 1) {
      const page = host({ target: "base", trees: built() });
      const rolls = dice(seed);
      page.begin();
      const did = Array.from({ length: 3 + (seed % 6) }, (_, number) => step(page, rolls, number));
      const { structure, stored } = page.now();
      const where = { registry, layoutEngines: engines, page: "demo", target: "base" as const, roles: [] };
      const template = layoutIn({ ...where, at: undefined }, structure.shownTrees)?.template;
      if (structure.place.everyVersion === undefined && template !== undefined) {
        copied += 1;
        const what = `seed ${seed}: ${did.join("; ")}`;
        const both = withCopy(where, stored, structure.shownTrees, { name: "short", template });
        const old = new Map(layouts(both));
        // A tab that was added is in both: that is said, and takes nothing away.
        const kept = layouts(stored).map(([at]) => [at, old.get(at)]);
        expect(kept, what).toEqual(layouts(stored));
        const short = both.viewModels.pages["demo"]?.["short"] ?? template;
        const alone = { ...both, viewModels: { ...both.viewModels, pages: { demo: { default: short } } } };
        expect(JSON.stringify(seen(alone, "base"), null, 1), what).toBe(shown(page, "base"));
      }
      page.leave();
    }
    expect(copied).toBeGreaterThan(20);
  }, 60_000);
});
