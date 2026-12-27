/**
 * The words of the text editor, of the list beside it and of its comparison (doc/ADR/0033-page-structure-as-text.md).
 * They are loaded with the editor: here and not among the bar's (customize-texts.ts), which every page downloads. A
 * host gives its own through the same `texts`, in `labels`.
 */
export interface StructureLabels {
  /** The list beside the text: its name, for the page and for the layout inside a widget; what it is for, why it waits, that it is empty; its buttons. */
  onThisPage: string;
  insideWidget: string;
  listHint: string;
  listHintRemove: string;
  listHintShared: string;
  listWaits: string;
  listWaitsBroken: string;
  listEmpty: string;
  hide: string;
  remove: string;
  showAgain: string;
  /** What differs from the saved layout: how many places, or the one the caret is in. */
  difference: string;
  differences: string;
  differenceAt: string;
  noDifferences: string;
  /** The way to the one before and after, and back again what was undone last. */
  previousDifference: string;
  nextDifference: string;
  bringBack: string;
  bringBackHint: string;
  /** Each one's undo, whose `{lines}` are `atLine` or `atLines`. */
  undoChanged: string;
  undoAdded: string;
  undoRemoved: string;
  atLine: string;
  atLines: string;
  /** The comparison: the dialog's title, its two sides, and its corner to pull. */
  compareTitle: string;
  savedSide: string;
  nowSide: string;
  /** … and, where there is room for one text only, the lines between two changes; `$` is how many. */
  unchangedLines: string;
  resize: string;
}

export const DEFAULT_STRUCTURE_LABELS: StructureLabels = {
  onThisPage: "On this page",
  insideWidget: "Inside this widget",
  listHint: "Hide what you do not need. A name shows its place in the text.",
  listHintRemove: "What says “Remove” is only in this version: once you save, it cannot be shown again.",
  listHintShared: "Remove takes a widget off everyone's page. A name shows its place in the text.",
  listWaits:
    "You changed the text, so this list waits. Undo takes your change back; “Visual editor” keeps it and shows the page.",
  listWaitsBroken: "The text cannot be used as it is, so this list waits. Put the text right, or press Undo.",
  listEmpty: "There is nothing here yet.",
  hide: "Hide",
  remove: "Remove",
  showAgain: "Show again",
  difference: "{count} difference from the saved layout",
  differences: "{count} differences from the saved layout",
  differenceAt: "Difference {current} of {count}",
  noDifferences: "Nothing differs from the saved layout",
  previousDifference: "Previous difference",
  nextDifference: "Next difference",
  bringBack: "Bring back",
  bringBackHint: "Bring back what you undid last",
  undoChanged: "Undo the change in {lines}",
  undoAdded: "Undo what was added in {lines}",
  undoRemoved: "Undo what was removed before {lines}",
  atLine: "line {from}",
  atLines: "lines {from}–{to}",
  compareTitle: "The page's structure, compared with the saved layout",
  savedSide: "The saved layout — read only",
  nowSide: "The text as it is now",
  unchangedLines: "$ unchanged lines",
  resize: "Resize: drag, or press the arrow keys",
};
