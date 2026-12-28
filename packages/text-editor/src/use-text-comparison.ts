/** ALL logic of the comparison on a page beside its two sides (use-side-by-side): the words, and whether both texts are there. */
import { useMemo } from "react";
import type { TextLanguage } from "./contracts";
import { DEFAULT_TEXT_LABELS, type TextLabels } from "./labels";
import { plainEnds } from "./line-ends";

export interface TextComparisonProps {
  /** The text, on the right. Undefined until it is there. */
  value: string | undefined;
  /** What it is compared with, on the left. Undefined until it is there. */
  compareWith: string | undefined;
  /** What is said while one of them is not there; the words of `labels` when absent. */
  nothingToCompare?: string | undefined;
  /** What the comparison is of, for a screen reader. */
  name: string;
  /** Plain text when absent. */
  language?: TextLanguage | undefined;
  /** Words of the caller's own, over the defaults (English); `comparedSide` and `nowSide` name the two. */
  labels?: Partial<TextLabels> | undefined;
}

export function useTextComparison({
  value,
  compareWith,
  nothingToCompare,
  name,
  language = "text",
  labels: own,
}: TextComparisonProps) {
  const labels = useMemo(() => ({ ...DEFAULT_TEXT_LABELS, ...own }), [own]);
  return {
    value: plainEnds(value ?? ""),
    compareWith: plainEnds(compareWith ?? ""),
    /** Undefined when both are there. */
    nothing:
      value === undefined || compareWith === undefined ? (nothingToCompare ?? labels.nothingToCompare) : undefined,
    language,
    labels,
    name,
  };
}
