/**
 * What the changes of an edit COME TO against the page as it is saved, as a pure function: a layout that is the saved
 * one again — a widget dragged there and back, hidden and shown again, each change undone in its text — is no change
 * (doc/ADR/0033-page-structure-as-text.md). Nothing of it is counted, asked about or saved then, and nobody gets a view
 * of their own that is the one it was made from. What was changed BESIDE the layout stays: a widget's settings, the
 * view a role sees.
 *
 * One edit is of the page and of every layout inside its widgets (doc/ADR/0009-containers.md), so each layout is
 * compared with itself as it is saved — not only the one shown. What was done inside a widget that this edit added and
 * took away again is nobody's; and what was done inside one that SOMEBODY ELSE took away meanwhile is `lost`: it has
 * nowhere to go, is not counted, and is said before Save.
 *
 * The session keeps every step all the same (use-edit-history.ts): Undo takes back what was done last, also where it
 * comes to nothing.
 */
import type { PageViewModel } from "@wirework/schema";
import { chainSteps } from "@wirework/engine";
import type { Step } from "./use-edit-history";

/** A layout as it is saved: its text, and what is in it. */
export interface SavedLayout {
  text: string;
  template: PageViewModel;
  cells: ReadonlySet<string>;
}

/** A layout the edit changed something in, or changes now. */
export interface EditedLayout {
  /** As it is saved; undefined for one that is not: it is inside a widget the edit added. */
  saved: SavedLayout | undefined;
  /** Its text before the edit's first step and after each; undefined where it was not there. */
  texts: readonly (string | undefined)[];
  /** The ids of the cells it has now. */
  cells: ReadonlySet<string>;
}

export interface SessionChanges {
  /** What there is to save, one for each change a person counts. */
  counted: readonly Step[];
  /** What of it is left once the shown layout is the saved one again. */
  left: readonly Step[];
  /** What was done where there is nothing any more: inside a widget somebody else took off the page. */
  lost: readonly Step[];
  /** The changes to replay for what is saved: all but those of the layouts — the shown one apart — that are the saved ones again. */
  kept: readonly Step[];
  /** … and without the shown layout's either: what is saved once it is the saved one again. */
  restored: readonly Step[];
  /** What was changed beside the shown layout, whatever it comes to: what a widget its text puts back comes back with. */
  beside: readonly Step[];
}

/**
 * Whether what is set in a cell is somebody's while the layout is the saved one: always, but for a card that this edit
 * made. A widget that the saved layout only leaves out — hidden, shown again for a moment — keeps its words for when it
 * comes back (doc/ADR/0026-customization-ux.md "Hidden, not gone").
 */
export const settingsLast = (steps: readonly Step[], saved: SavedLayout | undefined, cell: string): boolean =>
  saved?.cells.has(cell) !== false || steps.every((step) => step.added !== cell);

const lastIndex = <T>(items: readonly T[], fits: (item: T) => boolean): number =>
  items.reduce((found, item, index) => (fits(item) ? index : found), -1);

export function sessionChanges(
  steps: readonly Step[],
  /** The layout shown. */
  at: string | undefined,
  /** Each layout the steps were made in, and the shown one. */
  layoutAt: (at: string | undefined) => EditedLayout,
): SessionChanges {
  const chosen = lastIndex(steps, (step) => step.chose === true);
  const known = new Map<string | undefined, number>();
  /** How many of the steps are undone in a layout: what was done to it before it was the saved one again. */
  const undone = (where: string | undefined): number => {
    const { saved, texts } = layoutAt(where);
    const count = known.get(where) ?? (saved === undefined ? 0 : lastIndex(texts, (text) => text === saved.text));
    known.set(where, count);
    return count;
  };
  const isSaved = (where: string | undefined) => undone(where) === steps.length;
  const isLost = (step: Step, index: number) =>
    step.at !== undefined && index > chosen && layoutAt(step.at).texts[index] === undefined;
  /** Made inside a widget this edit added that is not on the page any more — or is not once the shown layout is the saved one. */
  const isNobodys = (step: Step, back: boolean) =>
    step.at !== undefined &&
    chainSteps(step.at).some(({ cell }, depth, chain) => {
      const above = chain[depth - 1]?.at;
      const { saved, cells } = layoutAt(above);
      const has = back && above === at ? (saved?.cells ?? cells) : cells;
      return !has.has(cell) && steps.some((other) => other.added === cell);
    });
  /** Whether it is a change whatever became of the layout it was made in. */
  const stays = (step: Step, index: number) =>
    index <= chosen || (step.cell !== undefined && settingsLast(steps, layoutAt(step.at).saved, step.cell));
  /** The step as it is without the layout's changes: undefined for one that is nothing else. */
  const apart = (step: Step, index: number): Step | undefined =>
    index <= chosen ? step : step.cell === undefined ? undefined : { ...step, op: step.own };

  const counts = (back: boolean) => (step: Step, index: number) =>
    !isLost(step, index) &&
    !isNobodys(step, back) &&
    ((index >= undone(step.at) && !(back && step.at === at)) || stays(step, index));
  const replays = (back: boolean) => (step: Step, index: number) => {
    if (isLost(step, index) || isNobodys(step, back)) return [];
    if (step.at === at ? !back : !isSaved(step.at)) return step;
    return stays(step, index) ? (apart(step, index) ?? []) : [];
  };
  return {
    counted: steps.filter(counts(false)),
    left: steps.filter(counts(true)),
    lost: steps.filter(isLost),
    kept: steps.flatMap(replays(false)),
    restored: steps.flatMap(replays(true)),
    beside: steps.flatMap((step, index) => (step.at === at ? (apart(step, index) ?? []) : step)),
  };
}
