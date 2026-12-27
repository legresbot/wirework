/**
 * What an edit says in the text editor and in its comparison (doc/ADR/0033-page-structure-as-text.md): the other text is
 * the SAVED LAYOUT, or the saved page. They are loaded with the editor: here and not among the bar's
 * (customize-texts.ts), which every page downloads. A host gives its own through the same `texts`, in `labels`.
 */
import type { TextLabels } from "@wirework/text-editor";

export interface StructureLabels extends TextLabels {
  /** The switch above the text: its name, what the text can show, a line on each — and why the second one is locked. */
  textShows: string;
  showLayout: string;
  showPage: string;
  layoutHint: string;
  pageHint: string;
  pageOwn: string;
  /** What the text is called, and what is said of its changes, while it is the whole page. */
  pageText: string;
  pageDifference: string;
  pageDifferences: string;
  pageNoDifferences: string;
  pageCompareTitle: string;
  pageComparedSide: string;
  /** The names in the text that are not a widget's; where a widget's details stand; and how many are put away. */
  roleSees: string;
  detailsAbove: string;
  detailsBelow: string;
  widgetPutAway: string;
  widgetsPutAway: string;
}

export const DEFAULT_STRUCTURE_LABELS: Omit<StructureLabels, keyof TextLabels> & Partial<TextLabels> = {
  difference: "{count} difference from the saved layout",
  differences: "{count} differences from the saved layout",
  noDifferences: "Nothing differs from the saved layout",
  compareTitle: "The page's structure, compared with the saved layout",
  comparedSide: "The saved layout — read only",
  textShows: "What the text shows",
  showLayout: "Layout",
  showPage: "Whole page",
  layoutHint: "Which widgets the page has, and where they stand.",
  pageHint: "Each widget with what it reads, what it does and how it is set up.",
  pageOwn:
    "The whole page cannot be changed for yourself: what a widget reads and does is the same for everybody. Customize for everyone or for a role to change it.",
  pageText: "The whole page",
  pageDifference: "{count} difference from the saved page",
  pageDifferences: "{count} differences from the saved page",
  pageNoDifferences: "Nothing differs from the saved page",
  pageCompareTitle: "The whole page, compared with the saved one",
  pageComparedSide: "The saved page — read only",
  roleSees: "What the {role} role sees",
  detailsAbove: "details above",
  detailsBelow: "details below",
  widgetPutAway: "{count} widget",
  widgetsPutAway: "{count} widgets",
};
