/** ALL logic of the text comparison on a page (guidelines: render-only components): its two texts, and their names. */
import { useMemo } from "react";
import type { ContractViewModel, ReadableStore } from "@wirework/schema";
import { usePort } from "@wirework/react";
import { textComparisonContract } from "../contracts";
import type { TextWidgetOptions } from "../options";
import type { TextComparisonProps } from "../use-text-comparison";

type Contract = typeof textComparisonContract;
const { value: VALUE, compareWith: COMPARE_WITH } = textComparisonContract.io.inputs;

export function useTextComparisonWidget(
  store: ReadableStore,
  { inputs, label, compareWithLabel }: ContractViewModel<Contract>,
  { labels: own }: TextWidgetOptions,
): Pick<TextComparisonProps, "value" | "compareWith" | "name" | "labels"> {
  return {
    value: usePort(store, inputs.value, VALUE),
    compareWith: usePort(store, inputs.compareWith, COMPARE_WITH),
    name: label,
    labels: useMemo(() => ({ ...own, comparedSide: compareWithLabel, nowSide: label }), [own, compareWithLabel, label]),
  };
}
