/** ALL logic of the text editor on a page (guidelines: render-only components): its two texts, and what it emits. */
import { useCallback, useMemo } from "react";
import type { ContractViewModel, Emit, ReadableStore } from "@wirework/schema";
import { usePort } from "@wirework/react";
import { textEditorContract } from "../contracts";
import type { TextWidgetOptions } from "../options";
import { DEFAULT_TEXT_LABELS, filled } from "../labels";
import { textProblem } from "../languages";
import type { TextEditorProps } from "../use-text-editor";

type Contract = typeof textEditorContract;
const { value: VALUE, compareWith: COMPARE_WITH } = textEditorContract.io.inputs;

export function useTextEditorWidget(
  store: ReadableStore,
  emit: Emit<Contract["events"]>,
  { inputs, label, compareWithLabel, language }: ContractViewModel<Contract>,
  { labels: own }: TextWidgetOptions,
): Pick<TextEditorProps, "value" | "compareWith" | "problem" | "onChange" | "labels"> {
  const value = usePort(store, inputs.value, VALUE) ?? "";
  const other = usePort(store, inputs.compareWith, COMPARE_WITH);
  const words = useMemo(() => ({ ...DEFAULT_TEXT_LABELS, ...own }), [own]);
  const labels = useMemo(
    () => ({ ...words, comparedSide: filled(words.readOnly, { name: compareWithLabel }), nowSide: label }),
    [words, compareWithLabel, label],
  );
  // The widget only EMITS; the default reaction stores the text. Whether it is valid goes with it, for a second
  // reaction: a page that locks its Save, a line that says what is wrong.
  const onChange = useCallback(
    (next: string) => {
      const message = textProblem(next, language, words);
      emit("changed", { value: next, valid: message === undefined, ...(message === undefined ? {} : { message }) });
    },
    [emit, language, words],
  );
  return {
    value,
    // Bound, and not there yet: nothing to compare with, so nothing differs. The buttons have their place already.
    compareWith: inputs.compareWith === undefined ? undefined : (other ?? value),
    problem: useMemo(() => textProblem(value, language, words), [value, language, words]),
    onChange,
    labels,
  };
}
