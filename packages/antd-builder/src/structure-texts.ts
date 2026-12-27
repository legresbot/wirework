/**
 * What "Edit layout" says in the text editor and in its comparison (doc/ADR/0033-page-structure-as-text.md): the other
 * text is the SAVED LAYOUT. They are loaded with the editor: here and not among the bar's (customize-texts.ts), which
 * every page downloads. A host gives its own through the same `texts`, in `labels`.
 */
import type { TextLabels } from "@wirework/text-editor";

export type StructureLabels = TextLabels;

export const DEFAULT_STRUCTURE_LABELS: Partial<StructureLabels> = {
  difference: "{count} difference from the saved layout",
  differences: "{count} differences from the saved layout",
  noDifferences: "Nothing differs from the saved layout",
  compareTitle: "The page's structure, compared with the saved layout",
  comparedSide: "The saved layout — read only",
};
