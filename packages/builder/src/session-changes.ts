/**
 * What the changes of an edit COME TO against the layout as it is saved, as a pure function: a layout that is the saved
 * one again — a widget dragged there and back, hidden and shown again, each change undone in its text — is no change
 * (doc/ADR/0033-page-structure-as-text.md). Nothing of it is counted, asked about or saved then, and nobody gets a view
 * of their own that is the one it was made from. What was changed BESIDE the layout stays: a widget's settings, the
 * view a role sees, a layout elsewhere on the page, and whatever else the text of the whole page changed.
 *
 * The session keeps every step all the same (use-edit-history.ts): Undo takes back what was done last, also where it
 * comes to nothing.
 */
import type { PageViewModel } from "@wirework/schema";
import type { Step } from "./use-edit-history";

/** The shown layout as it is saved: its text, and what is in it. */
export interface SavedLayout {
  text: string;
  template: PageViewModel;
  cells: ReadonlySet<string>;
}

export interface SessionChanges {
  /** What there is to save, one for each change a person counts. */
  counted: readonly Step[];
  /** What was changed beside the shown layout. */
  beside: readonly Step[];
  /**
   * … and still says something about the saved one: the settings of a card that this edit made, and that is gone with
   * the layout's other changes, are nobody's.
   */
  left: readonly Step[];
}

/**
 * Whether what is set in a cell is somebody's while the layout is the saved one: always, but for a card that this edit
 * made. A widget that the saved layout only leaves out — hidden, shown again for a moment — keeps its words for when it
 * comes back (doc/ADR/0026-customization-ux.md "Hidden, not gone").
 */
export const settingsLast = (steps: readonly Step[], saved: SavedLayout | undefined, cell: string): boolean =>
  saved?.cells.has(cell) !== false || steps.every((step) => step.added?.includes(cell) !== true);

const lastIndex = <T>(items: readonly T[], fits: (item: T) => boolean): number =>
  items.reduce((found, item, index) => (fits(item) ? index : found), -1);

export function sessionChanges(
  steps: readonly Step[],
  /** The layout edited (`at`), as it is saved, and its text before the first step and after each. */
  {
    at,
    saved,
    texts,
  }: { at: string | undefined; saved: SavedLayout | undefined; texts: readonly (string | undefined)[] },
): SessionChanges {
  const chosen = lastIndex(steps, (step) => step.chose === true);
  const elsewhere = (step: Step, index: number) => index <= chosen || step.at !== at;
  /** The step as it is without the layout's changes: undefined for one that is nothing else. */
  const apart = (step: Step, index: number): Step | undefined => {
    if (elsewhere(step, index)) return step;
    if (step.beside !== undefined) return { ...step, op: step.beside };
    return step.cell === undefined ? undefined : { ...step, op: step.own };
  };
  const stays = (step: Step, index: number) =>
    elsewhere(step, index) ||
    step.beside !== undefined ||
    (step.cell !== undefined && settingsLast(steps, saved, step.cell));
  // What was done to the layout before it was the saved one again is undone; what came after it is not.
  const since = saved === undefined ? 0 : lastIndex(texts, (text) => text === saved.text);
  return {
    counted: steps.filter((step, index) => index >= since || stays(step, index)),
    beside: steps.flatMap((step, index) => apart(step, index) ?? []),
    left: steps.flatMap((step, index) => (stays(step, index) ? (apart(step, index) ?? []) : [])),
  };
}
