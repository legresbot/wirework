/**
 * The text editor and the text comparison (@wirework/text-editor) as this host registers them: the package's LAZY
 * definitions, with their loaders put through the demo's request tracking (`loadedCode`), so a scenario can hold the
 * code back like a server's answer and read that it arrived (`wirework.loaded()`).
 */
import {
  loadTextComparison,
  loadTextEditor,
  TEXT_COMPARISON_TYPE,
  TEXT_EDITOR_TYPE,
  TEXT_PLACEHOLDER as placeholder,
  textComparisonContract,
  textEditorContract,
} from "@wirework/text-editor";
import { implementContract } from "@wirework/react";
import { loadedCode } from "../api/requests";

const editor = loadTextEditor();
const comparison = loadTextComparison();

export const textContracts = [textEditorContract, textComparisonContract];
export const textWidgets = [
  implementContract(textEditorContract, {
    type: TEXT_EDITOR_TYPE,
    load: () => loadedCode(TEXT_EDITOR_TYPE, editor),
    placeholder,
  }),
  implementContract(textComparisonContract, {
    type: TEXT_COMPARISON_TYPE,
    load: () => loadedCode(TEXT_COMPARISON_TYPE, comparison),
    placeholder,
  }),
];
