/**
 * @wirework/text-editor/components — the editor and the comparison as plain React components, for a UI that is not a
 * widget of a page (the one of a page's layout in @wirework/antd-builder is one).
 *
 * All of it is CODEMIRROR's, about 400 kB: import this entry only in a module that is itself loaded with `import()`
 * (doc/ADR/0018-lazy-widgets.md). What every page may have — the contracts, the widgets' definitions — is the package's
 * main entry.
 */
export { TextEditor, type TextEditorControls, type TextEditorProps } from "./text-editor";
export { TextComparison, type TextComparisonProps } from "./text-comparison";
export { textProblem } from "./languages";
export { DEFAULT_TEXT_LABELS } from "./labels";
export type { TextLabels } from "./labels";
export type { PlaceName, Suggestion, TextPath, TextPlaces, Written } from "./places";
export type { TextTestIds } from "./test-ids";
