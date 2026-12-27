/** ALL logic of the text comparison on a page (guidelines: render-only components): its two texts, and their names. */
import { useMemo } from "react";
import type { ContractViewModel, ReadableStore } from "@wirework/schema";
import type { textComparisonContract } from "../contracts";
import { DEFAULT_TEXT_LABELS, filled } from "../labels";
import type { TextWidgetOptions } from "../options";
import type { TextComparisonProps } from "../use-text-comparison";
import { usePageText } from "./use-page-text";

type Contract = typeof textComparisonContract;

export function useTextComparisonWidget(
  store: ReadableStore,
  { inputs, label, compareWithLabel }: ContractViewModel<Contract>,
  { labels: own }: TextWidgetOptions,
): Pick<TextComparisonProps, "value" | "compareWith" | "nothingToCompare" | "name" | "labels"> {
  const text = usePageText(store, inputs.value);
  const other = usePageText(store, inputs.compareWith);
  const { notText } = { ...DEFAULT_TEXT_LABELS, ...own };
  const wrong = [...(other.notText ? [compareWithLabel] : []), ...(text.notText ? [label] : [])];
  return {
    value: text.text,
    compareWith: other.text,
    nothingToCompare: wrong.length === 0 ? undefined : wrong.map((name) => filled(notText, { name })).join(" "),
    name: label,
    labels: useMemo(() => ({ ...own, comparedSide: compareWithLabel, nowSide: label }), [own, compareWithLabel, label]),
  };
}
