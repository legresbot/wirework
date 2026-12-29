/**
 * @wirework/antd-builder — the widget builder as Ant Design components.
 *
 * The UI half of @wirework/builder: a palette of live widget previews, the
 * shared form (input ports, settings, one reaction per event with the
 * chosen action's parameters), and the dialog a widget is added and set up in.
 * Render-only throughout — every piece of state and every derived value
 * comes from the headless package's hooks (doc/guidelines.md).
 *
 * A host that has its own design system uses @wirework/builder directly and
 * writes these components itself; this package is then the reference
 * implementation of what they must do.
 *
 * Import `@wirework/antd-builder/styles.css` once, after antd's reset and
 * @wirework/react's styles.
 *
 * The `data-testid`s these components expose are part of the contract — a
 * suite automating the builder drives them. The per-field ids are built by
 * the helpers of `ids.ts`; the fixed ids (the palette,
 * the buttons, the editor) are literals in their components. Renaming any
 * of them is a breaking change for every suite that drives this builder.
 */
// The forms a widget is set up in: their code comes when an edit begins (doc/ADR/0018-lazy-widgets.md).
export { WidgetBuilder, WidgetEditor } from "./lazy-widget-forms";
export type { WidgetBuilderProps } from "./widget-builder";
export type { WidgetAsked } from "./use-add-dialog";
export type { WidgetEditorProps } from "./widget-editor";

// The page's customization in one bar: what it is shown as, "Customize for me", the strip of an open edit (doc/ADR/0026).
export { CustomizeBar } from "./customize-bar";
export type { CustomizeBarProps } from "./customize-bar";
export type { CustomizeSession } from "./edit-strip";
// The page's structure as text, in the page's place while an edit shows it (doc/ADR/0033-page-structure-as-text.md).
export { PageStructure } from "./page-structure";
export type { PageStructureProps } from "./page-structure";
export { AI_HAND_BACK, DEFAULT_CUSTOMIZE_TEXTS, textsOf, viewProblemText } from "./customize-texts";
export type { CustomizeTexts, CustomizeTextsInput } from "./customize-texts";
export type { StructureLabels } from "./structure-texts";
// The question before unsaved changes are lost — for what ends an edit from outside the bar (a host's sign-in, its router).
export { useDiscardGuard } from "./use-customize-ui";
export type { DiscardGuard } from "./use-customize-ui";
// The question before a step that saves on its way — for a host whose layouts are each an edit of their own (doc/ADR/0009-containers.md).
export { useSaveGuard } from "./use-save-guard";
export type { SaveGuard } from "./use-save-guard";

export { WidgetPalette } from "./widget-palette";
export type { WidgetPaletteProps } from "./widget-palette";

export { WidgetForm } from "./widget-form";
export type { WidgetFormProps } from "./widget-form";
export { conditionFieldId, paramFieldId, portFieldId, reactionFieldId, settingFieldId } from "./ids";

// A widget's name in plain words — a kind of widget's, a placed one's, its inside's —, what a form still needs, why Add is locked.
export { cellTitle, DEFAULT_ADD_LOCK_TEXTS, gapText, levelTitle, stillNeeded, widgetTitle } from "./widget-words";
export type { CellTitle, NamedCell } from "./widget-words";

export { PathCombobox } from "./path-combobox";
export type { PathComboboxProps } from "./path-combobox";
