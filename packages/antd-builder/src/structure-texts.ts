/**
 * What an edit says in the text editor and in its comparison, where the other text is the SAVED LAYOUT, and in the list
 * beside them (doc/ADR/0033-page-structure-as-text.md). They are loaded with the editor: here and not among the bar's
 * (customize-texts.ts), which every page downloads. A host gives its own through the same `texts`, in `labels`.
 */
import type { TextLabels } from "@wirework/text-editor";

/** The words of the list beside the text. */
export interface StructureListLabels {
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
}

export type StructureLabels = TextLabels & StructureListLabels;

export const DEFAULT_STRUCTURE_LABELS: Partial<TextLabels> & StructureListLabels = {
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
  noDifferences: "Nothing differs from the saved layout",
  compareTitle: "The page's structure, compared with the saved layout",
  comparedSide: "The saved layout — read only",
};
