/**
 * What Save writes is the page that was shown (doc/ADR/0009-containers.md): changes on every level in any order — in
 * the layouts, and to the widgets that hold them: a tab taken away, a card wrapped or reset, a widget out and another
 * in, a layout put back by its text —, and the page before Save against the page after it. The seeds are fixed.
 */
import { act } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { getPath } from "@wirework/schema";
import { layoutChain, layoutsOf, resolvePage, type ResolvedCell } from "@wirework/engine";
import { chained, plannedInput, type EditTarget } from "../page-edits";
import type { EditableTrees } from "../use-commit";
import { engines, host, noActions, registry, rolesOf, TARGETS } from "./nested-host";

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

/** The page as whoever it is for sees it: every layout, down into the widgets, and what each widget says. */
function seen(trees: EditableTrees, target: EditTarget, at?: string): unknown {
  const where = { layoutEngines: engines, page: "demo", at, target, roles: rolesOf(target) };
  const plan = resolvePage({ ...plannedInput(where, trees), registry, layoutEngines: engines, actions: noActions });
  if (plan.problem !== undefined) return plan.problem;
  return plan.cells.map((cell) => ({
    is: [cell.key, cell.widget, cell.problem?.kind],
    says: [getPath(cell.viewModel, "label"), getPath(cell.viewModel, "title"), getPath(cell.viewModel, "tabs")],
    inside: inside(cell).map(({ cellId, path }) => seen(trees, target, chained(at, layoutChain(cellId, path)))),
  }));
}
const shown = ({ now }: Host, target: EditTarget): string => {
  const { shownViewModels: viewModels, shownUserViewModels: userViewModels = {} } = now().editing;
  return JSON.stringify(seen({ viewModels, userViewModels }, target), null, 1);
};

/** How many edits are made up for each audience. */
const SEEDS = 12;

const NO_WIRING = { inputs: {}, on: {} };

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
  if (!Array.isArray(tabs)) return { open, settings: { [cell.widget === "box" ? "title" : "label"]: `Said ${step}` } };
  const gone = Math.floor(next() * tabs.length);
  const fewer = tabs.filter((_, index) => index !== gone);
  return { open, settings: { tabs: next() < 0.7 ? fewer : [...(tabs as unknown[]), { label: `Tab ${step}` }] } };
}

/** One change, or one step in or out: what it was. */
function step(page: Host, rolls: Dice, number: number): string {
  const { now } = page;
  const { next, one } = rolls;
  const { editing, structure, layout } = now();
  const at = now().at ?? "the page";
  const cellId = one(editing.cells)?.key ?? "";
  const holder = one(editing.cells.flatMap(inside));
  const hidden = one(editing.hiddenCells);
  const widget = one(["counter", "box", "shelf"]) ?? "counter";
  const says = { counter: { label: "New" }, box: { title: "New" }, shelf: { tabs: [{ label: "A" }, { label: "B" }] } };
  const moves: Record<string, [weight: number, does: () => unknown]> = {
    in: [holder === undefined ? 0 : 6, () => holder && layout.editLayout(holder.cellId, holder.path)],
    up: [now().at === undefined ? 0 : 5, () => layout.goUp()],
    "take out": [3, () => editing.removeCellById(cellId)],
    "show again": [hidden === undefined ? 0 : 3, () => editing.restoreCell(hidden?.id ?? "")],
    add: [3, () => editing.placeWidget(widget, NO_WIRING, says[widget as keyof typeof says])],
    wrap: [3, () => editing.wrapCell(cellId, "box")],
    reset: [editing.ownLayoutCells.length === 0 ? 0 : 5, () => editing.resetLayout(one(editing.ownLayoutCells) ?? "")],
    form: [
      4,
      () => {
        const filled = form(page, rolls, number);
        if (filled !== undefined) now().editing.saveWidget(filled.open, NO_WIRING, filled.settings);
      },
    ],
    "back by text": [
      3,
      () => {
        act(() => structure.show());
        act(() => now().structure.change(now().structure.savedText));
        now().structure.goBack();
      },
    ],
    undo: [1, () => structure.undo()],
    redo: [1, () => structure.redo()],
  };
  let left = next() * Object.values(moves).reduce((sum, [weight]) => sum + weight, 0);
  const [name, [, does]] = Object.entries(moves).find(([, [weight]]) => (left -= weight) < 0) ?? [
    "nothing",
    [0, () => 0],
  ];
  act(() => void does());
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
            act(() => filled?.open.typed?.({ bindings: NO_WIRING, settings: filled.settings, rewired: false }));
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
