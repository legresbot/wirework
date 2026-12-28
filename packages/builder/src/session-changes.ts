/**
 * What the changes of an edit COME TO against the page as it is saved, as pure functions: a layout that is the saved
 * one again — a widget dragged there and back, hidden and shown again, each change undone in its text — is no change
 * (doc/ADR/0033-page-structure-as-text.md). Nothing of it is counted, asked about or saved then, and nobody gets a view
 * of their own that is the one it was made from. What was changed BESIDE the layout stays: a widget's settings, the
 * view a role sees, and whatever else the text of the whole page changed.
 *
 * One edit is of the page and of every layout inside its widgets (doc/ADR/0009-containers.md), so each layout is
 * compared with itself as it is saved — not only the one shown —, and what was done inside a widget that this edit
 * added and took away again is nobody's. Such changes are only a GUESS at what can be left out: another change may have
 * had a hand in it — a tab before this one was removed, the widget was wrapped in a card, or reset. So they are left out
 * only while the page is the same without them: what Save writes always gives the page that is shown — and in every other
 * version, where the text of the whole page changed those too, what all the changes made of it.
 *
 * What was done inside a widget that SOMEBODY ELSE took away meanwhile is `lost`: it has nowhere to go, is not counted,
 * and is said before Save.
 *
 * The session keeps every step all the same (use-edit-history.ts): Undo takes back what was done last, also where it
 * comes to nothing.
 */
import type { PageViewModel } from "@wirework/schema";
import { chainSteps } from "@wirework/engine";
import type { Op } from "./page-edits";
import type { WholePage } from "./page-levels";
import { sameContent } from "./same-content";
import type { EditableTrees } from "./use-commit";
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
}

export interface EditedPage {
  /** The layout shown. */
  at: string | undefined;
  /** Each layout the steps were made in, and the shown one. */
  layoutAt: (at: string | undefined) => EditedLayout;
  /** Steps kept on top of the saved trees: those before the first and after each, and the last of them. */
  replay: (steps: readonly Step[]) => { states: readonly EditableTrees[]; trees: EditableTrees };
  /** The page trees give whoever the edit is for. */
  pageOf: (trees: EditableTrees) => WholePage;
  /** Whether two states of the trees give everybody else the same page, where the steps can have changed theirs. */
  sameForOthers: (one: EditableTrees, other: EditableTrees) => boolean;
}

/** What there is to save: one change for each that a person counts, and the trees with all of them — and before each. */
export interface Outcome {
  counted: readonly Step[];
  trees: EditableTrees;
  states: readonly EditableTrees[];
}

export interface SessionChanges {
  now: Outcome;
  /** … once the shown layout is put back to the saved one; undefined where it is not saved. */
  putBack: Outcome | undefined;
  /** What was done where there is nothing any more: inside a widget somebody else took off the page. */
  lost: readonly Step[];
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

/** Up to which step the changes are kept whatever became of a layout: another view of the page was chosen then. */
const lastChosen = (steps: readonly Step[]): number => lastIndex(steps, (step) => step.chose === true);

/** What a step is without the layout's changes: undefined for one that is nothing else. */
const apart = (step: Step): Step | undefined => {
  if (step.beside !== undefined) return { ...step, op: step.beside };
  return step.cell === undefined ? undefined : { ...step, op: step.own };
};

/** What was changed beside the shown layout, whatever it comes to: what a widget its text puts back comes back with. */
export const besideLayout = (steps: readonly Step[], at: string | undefined): readonly Step[] => {
  const chosen = lastChosen(steps);
  return steps.flatMap((step, index) => (step.at === at && index > chosen ? (apart(step) ?? []) : step));
};

/** What takes the place of some of the steps, by their index: nothing, or what is left of one. */
type LeftOut = ReadonlyMap<number, Step | undefined>;

/** `back`: the shown layout put back to the saved one, where it is not (its text says that one again). */
export function sessionChanges(
  steps: readonly Step[],
  { at, layoutAt, replay, pageOf, sameForOthers }: EditedPage,
  back: Op | undefined,
): SessionChanges {
  const chosen = lastChosen(steps);
  const isLost = (step: Step, index: number) =>
    step.at !== undefined && index > chosen && layoutAt(step.at).texts[index] === undefined;
  const leftOut = (fits: (step: Step, index: number) => boolean, rest: (step: Step) => Step | undefined): LeftOut =>
    new Map(
      steps.flatMap((step, index) => (index > chosen && fits(step, index) ? [[index, rest(step)] as const] : [])),
    );

  /** In a layout that is the saved one, what was set in a widget stays, and what a text changed elsewhere on the page. */
  const stays = (step: Step) =>
    step.cell === undefined || settingsLast(steps, layoutAt(step.at).saved, step.cell) ? apart(step) : undefined;
  /** What was done to a layout before it was the saved one, the last time that it was. */
  const undone = (where: string | undefined): LeftOut => {
    const { saved, texts } = layoutAt(where);
    const until = saved === undefined ? 0 : lastIndex(texts, (text) => text === saved.text);
    return leftOut((step, index) => step.at === where && index < until, stays);
  };
  /** What was done inside a widget the edit added that is nowhere on the page. */
  const nobodys = ({ cells }: WholePage): LeftOut =>
    leftOut(
      (step) =>
        step.at !== undefined &&
        chainSteps(step.at).some(
          ({ cell }) => !cells.has(cell) && steps.some((other) => other.added?.includes(cell) === true),
        ),
      () => undefined,
    );

  /** The changes without some of them, and with others after them; and what they make of the trees. */
  const without = (out: readonly LeftOut[], after: readonly Step[]) => {
    const rest = new Map(out.flatMap((some) => [...some]));
    const kept = steps.flatMap((step, index) => {
      if (isLost(step, index)) return [];
      return rest.has(index) ? (rest.get(index) ?? []) : step;
    });
    return { kept: [...kept, ...after], ...replay([...kept, ...after]) };
  };
  /** The fewest of the changes that give the page which all of them give, with these `after` them. */
  const fewest = (guesses: readonly LeftOut[], after: readonly Step[] = []): Outcome => {
    const every = without([], after);
    let best = every;
    const page = pageOf(every.trees);
    const all = [...guesses, nobodys(page)].filter((guess) => guess.size > 0);
    const gives = ({ trees }: typeof best) =>
      sameContent(trees, every.trees) ||
      (sameContent(pageOf(trees).says, page.says) && sameForOthers(trees, every.trees));
    const atOnce = without(all, []);
    if (gives(atOnce)) best = atOnce;
    else {
      // Another change had a hand in one of them: each by itself.
      const out: LeftOut[] = [];
      for (const guess of all) {
        const tried = without([...out, guess], after);
        if (!gives(tried)) continue;
        out.push(guess);
        best = tried;
      }
    }
    const { kept, states, trees } = best;
    // A change that does nothing beside the others is none, and when all of them come to nothing, none is.
    const does = (index: number) => !sameContent(states[index], states[index + 1]);
    return { trees, states, counted: sameContent(states[0], trees) ? [] : kept.filter((_, index) => does(index)) };
  };

  const places = [...new Set(steps.map((step) => step.at))];
  const here: LeftOut = leftOut((step) => step.at === at, stays);
  return {
    lost: steps.filter(isLost),
    now: fewest(places.map(undone)),
    putBack:
      back === undefined
        ? undefined
        : fewest(
            [...places.filter((where) => where !== at).map(undone), here],
            [{ op: back, own: back, at, press: 0, revision: 0 }],
          ),
  };
}
