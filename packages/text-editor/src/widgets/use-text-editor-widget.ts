/** ALL logic of the text editor on a page (guidelines: render-only components): its two texts, and what it emits. */
import { useCallback, useMemo } from "react";
import type { ContractViewModel, Emit, ReadableStore } from "@wirework/schema";
import { textEditorContract } from "../contracts";
import type { TextWidgetOptions } from "../options";
import { DEFAULT_TEXT_LABELS, filled } from "../labels";
import { textProblem } from "../languages";
import type { TextEditorProps } from "../use-text-editor";
import { usePageText } from "./use-page-text";

type Contract = typeof textEditorContract;

export interface TextEditorWidgetState {
  /** What is said in the editor's place: the page's data has no text there, and nothing here writes over it. */
  notText: string | undefined;
  editor: Pick<TextEditorProps, "value" | "compareWith" | "nothingToCompare" | "problem" | "onChange" | "labels">;
}

export function useTextEditorWidget(
  store: ReadableStore,
  emit: Emit<Contract["events"]>,
  { inputs, label, compareWithLabel, language }: ContractViewModel<Contract>,
  { labels: own }: TextWidgetOptions,
): TextEditorWidgetState {
  const { text, notText } = usePageText(store, inputs.value);
  const other = usePageText(store, inputs.compareWith);
  const value = text ?? textEditorContract.io.inputs.value.default;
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
  const problem = useMemo(() => textProblem(value, language, words), [value, language, words]);
  // Bound, and no text there: the buttons have their place, and say so.
  const nothingToCompare = other.notText ? filled(words.notText, { name: compareWithLabel }) : words.nothingToCompare;
  return {
    notText: notText ? filled(words.notText, { name: label }) : undefined,
    editor: {
      value,
      compareWith: other.text,
      nothingToCompare: inputs.compareWith === undefined ? undefined : nothingToCompare,
      problem,
      onChange,
      labels,
    },
  };
}
