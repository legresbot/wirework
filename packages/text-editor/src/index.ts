/**
 * @wirework/text-editor — a text to write in and two texts to read side by side, as WIDGETS on a page
 * (doc/ADR/0034-text-editor-widgets.md): CodeMirror's editor, with line numbers, folding, search, undo and a language's
 * colours, what differs from another text marked where it is, and a comparison side by side.
 *
 * LAZY (doc/ADR/0018-lazy-widgets.md): this entry holds the contracts and the definitions, never the editor — its code is
 * asked for by the pages that show one. Nothing imported here may reach `@codemirror/*`. The plain components are
 * `@wirework/text-editor/components`, which is all of it.
 */
import { implementContract, type ComponentLoader } from "@wirework/react";
import type { ContractProps } from "@wirework/schema";
import { textComparisonContract, textEditorContract } from "./contracts";
import type { TextWidgetOptions } from "./options";

export {
  TEXT_COMPARISON_KIND,
  TEXT_EDITOR_KIND,
  TEXT_LANGUAGES,
  textComparisonContract,
  textEditorContract,
} from "./contracts";
export type { TextLanguage } from "./contracts";
export type { TextLabels } from "./labels";
export type { TextWidgetOptions } from "./options";

/** The registry names of the implementations. */
export const TEXT_EDITOR_TYPE = "antd-text-editor";
export const TEXT_COMPARISON_TYPE = "antd-text-comparison";

/**
 * The loader of the editor's component, for a host that wraps the loading in something of its own (its request tracking,
 * a retry): `implementContract(textEditorContract, { type, load })`.
 */
export const loadTextEditor =
  (options: TextWidgetOptions = {}): ComponentLoader<ContractProps<typeof textEditorContract>> =>
  () =>
    import("./widgets/text-editor-widget").then((module) => ({ default: module.createTextEditor(options) }));

/** … and of the comparison's. */
export const loadTextComparison =
  (options: TextWidgetOptions = {}): ComponentLoader<ContractProps<typeof textComparisonContract>> =>
  () =>
    import("./widgets/text-comparison-widget").then((module) => ({ default: module.createTextComparison(options) }));

/** About ten lines, as both have by default: the page does not jump much when the code arrives. */
export const TEXT_PLACEHOLDER = { minHeight: "15rem" };

/** The text editor's definition, its component behind `load`. */
export const createTextEditorWidget = (options: TextWidgetOptions = {}) =>
  implementContract(textEditorContract, {
    type: TEXT_EDITOR_TYPE,
    load: loadTextEditor(options),
    placeholder: TEXT_PLACEHOLDER,
  });

/** The text comparison's. */
export const createTextComparisonWidget = (options: TextWidgetOptions = {}) =>
  implementContract(textComparisonContract, {
    type: TEXT_COMPARISON_TYPE,
    load: loadTextComparison(options),
    placeholder: TEXT_PLACEHOLDER,
  });
