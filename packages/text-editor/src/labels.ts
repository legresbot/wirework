/**
 * The words of the text editor and of its comparison (doc/ADR/0034-text-editor-widgets.md). They speak of a text and of
 * the one it is compared with, and know nothing of what either is: whoever shows them says that — the editor of a page's
 * layout that the other one is the saved layout, a page's author how the two are called —, in `labels`, over these
 * (English).
 */
export interface TextLabels {
  /** What differs from the other text: how many places, or the one the caret is in. */
  difference: string;
  differences: string;
  differenceAt: string;
  noDifferences: string;
  /** … and in their place while there is no text to compare with, or one of two is missing. */
  nothingToCompare: string;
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
  /** The button that opens the comparison, the dialog's title, its two sides, and its corner to pull. */
  compare: string;
  compareTitle: string;
  comparedSide: string;
  nowSide: string;
  /** … and, where there is room for one text only, the lines between two changes; `$` is how many. */
  unchangedLines: string;
  resize: string;
  /** Said after the name of the side that is only read, where the other one is changed. */
  readOnly: string;
  /** Find: the field and its buttons, how many there are, and that there is nothing. */
  find: string;
  findNext: string;
  findPrevious: string;
  matchCase: string;
  pattern: string;
  wholeWords: string;
  replace: string;
  /** Where there is no room: the button that shows the field and the two buttons of it. */
  showReplace: string;
  replaceAll: string;
  closeFind: string;
  foundCount: string;
  foundAt: string;
  foundNothing: string;
  /** What is wrong with a text; `{language}` and `{detail}` are filled in. */
  notValid: string;
  /** What the page's data has in the place of the text `{name}` is something else: a number, a list, an object. */
  notText: string;
}

export const DEFAULT_TEXT_LABELS: TextLabels = {
  difference: "{count} difference",
  differences: "{count} differences",
  differenceAt: "Difference {current} of {count}",
  noDifferences: "No differences",
  nothingToCompare: "Nothing to compare yet",
  previousDifference: "Previous difference",
  nextDifference: "Next difference",
  bringBack: "Bring back",
  bringBackHint: "Bring back what you undid last",
  undoChanged: "Undo the change in {lines}",
  undoAdded: "Undo what was added in {lines}",
  undoRemoved: "Undo what was removed before {lines}",
  atLine: "line {from}",
  atLines: "lines {from}–{to}",
  compare: "Compare side by side",
  compareTitle: "Compare side by side",
  comparedSide: "Compared with — read only",
  nowSide: "The text as it is now",
  unchangedLines: "$ unchanged lines",
  resize: "Resize: drag, or press the arrow keys",
  readOnly: "{name} — read only",
  find: "Find",
  findNext: "Next",
  findPrevious: "Previous",
  matchCase: "Match case",
  pattern: "Pattern",
  wholeWords: "Whole words",
  replace: "Replace",
  showReplace: "Replace…",
  replaceAll: "Replace all",
  closeFind: "Close",
  foundCount: "{count} found",
  foundAt: "{current} of {count}",
  foundNothing: "Nothing found",
  notValid: "The text is not valid {language}: {detail}",
  notText: "“{name}” is not a text in the page's data, so it cannot be shown.",
};

/** A text with its `{fact}` slots filled from the facts given. */
export const filled = (text: string, facts: Record<string, string>): string =>
  text.replace(/\{(\w+)\}/g, (slot, fact: string) => facts[fact] ?? slot);
