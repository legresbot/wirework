/**
 * What a test finds the parts by (`data-testid`). A page can hold several texts, and the editor of a page's layout had
 * names of its own before the editor was everybody's: so whoever shows a text can say how its ids begin.
 */
export interface TextTestIds {
  /** The text itself. */
  text: string;
  /** How the ids of all the other parts begin: `<parts>-next`, `<parts>-undo`, `<parts>-compare` … */
  parts: string;
  /** The side of the comparison that holds the other text. */
  compared: string;
}

export const DEFAULT_TEST_IDS: TextTestIds = {
  text: "text-editor-text",
  parts: "text-editor",
  compared: "text-editor-compare-with",
};
