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
  /** What the comparison is of, for a screen reader. */
  name: string;
  /** Plain text when absent. */
  language?: TextLanguage | undefined;
  /** Words of the caller's own, over the defaults (English); `comparedSide` and `nowSide` name the two. */
  labels?: Partial<TextLabels> | undefined;
}

export function useTextComparison({ value, compareWith, name, language = "text", labels: own }: TextComparisonProps) {
  const labels = useMemo(() => ({ ...DEFAULT_TEXT_LABELS, ...own }), [own]);
  const texts =
    value === undefined || compareWith === undefined
      ? undefined
      : { value: plainEnds(value), compareWith: plainEnds(compareWith) };
  return { texts, language, labels, name };
}
