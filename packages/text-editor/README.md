# @wirework/text-editor

Two widgets for a text in a page's data, and the same as plain React
components (doc/ADR/0034-text-editor-widgets.md):

- the **text editor**, to WRITE a text: line numbers, folding, search, undo,
  the colours of its language and a word on what is wrong. With a second text
  it marks what differs, undoes one change alone, and shows the two side by
  side in a dialog;
- the **text comparison**, to READ two texts side by side, with what differs
  between them marked.

They are drawn with [CodeMirror 6](https://codemirror.net) (MIT), its own
packages and no wrapper. Peers: `react`, `antd`, `@ant-design/icons`, `zod`,
`@wirework/schema` and `@wirework/react`.

## The widgets

```ts
import {
  createTextComparisonWidget,
  createTextEditorWidget,
  textComparisonContract,
  textEditorContract,
} from "@wirework/text-editor";
import "@wirework/text-editor/styles.css"; // after antd's reset and @wirework/react/styles.css

contracts.register(textEditorContract); // kind "text-editor"
contracts.register(textComparisonContract); // kind "text-comparison"
registry.register(createTextEditorWidget()); // widget type "antd-text-editor"
registry.register(createTextComparisonWidget()); // widget type "antd-text-comparison"
```

They are LAZY: this entry holds the contracts and the definitions, CodeMirror
is asked for by the pages that show one. A host that wraps the loading in
something of its own (request tracking, a retry) takes `loadTextEditor(options)`
and `loadTextComparison(options)` and calls `implementContract` itself.

```json
{
  "inputs": { "value": "plan.draft", "compareWith": "plan.published" },
  "label": "Draft",
  "compareWithLabel": "Published",
  "language": "json",
  "rows": 20
}
```

This is a template of either. `value` is the text and `compareWith` the text it
is compared with: the editor does without it, the comparison shows nothing until
both are there. `language` is `text` (the default) or `json`, `rows` the lines
in view, from 3 to 60.

- The editor emits `changed` with `{ value, valid, message? }` for every change a
  person makes, and `value` is written back where it was read. What comes from
  the data is shown and not emitted: it goes in where it differs, the caret
  stays, and Undo takes back the person's own steps alone.
- A text that is not valid in its language is stored all the same; `valid` is for
  a reaction that wants to know.
- Both open at the first difference and leave the page where it is.
- In a narrow place the comparison is one text, the old lines above the new
  ones.

What they say is English and a host's to replace, in part or whole:
`createTextEditorWidget({ labels: { noDifferences: "…" } })` (`TextLabels`).

## The plain components

`TextEditor` and `TextComparison` of `@wirework/text-editor/components` are for a
UI that is not a widget of a page; "Edit layout" of `@wirework/antd-builder` is
one. This entry is all of CodeMirror, about 400 kB: import it only in a module
that is itself loaded with `import()`.

```tsx
<TextEditor
  value={text}
  onChange={setText}
  name="Release notes"
  compareWith={saved} // optional
  problem={problem} // why the text cannot be taken, said under it
/>
```

It is as high as `--ww-text-height` says. A caller who has a button of its own
for the dialog gives `comparison={{ open, onClose }}`, and one who says the
problem elsewhere gives `describedBy`, the id of that element. `testIds` names
the parts for a test (below), where a page has several texts.

## A language more

Its name in `TEXT_LANGUAGES` (`src/contracts.ts`) and its entry in
`src/languages.ts`: how it is coloured, and what is wrong with a text.

## Test ids

`text-editor`, `text-editor-text` (the text field), `text-editor-problem`,
`text-editor-undo` (one for each group of changed lines, with `data-kind`),
`text-editor-differences` (which one it is, or how many there are),
`text-editor-previous`, `-next` and `-bring-back` (in the dialog too),
`text-editor-compare-open`; the dialog's `text-editor-compare`, `-compare-now` and `-compare-with` (its two sides),
`-compare-differences`, `-compare-problem` and `-compare-grip` (with
`data-edge`). The comparison on a page: `text-comparison`, `-now`,
`-compare-with`, `-differences`, `-previous` and `-next`. A marked line has
`data-change`: `changed`, `added` or `removed`.
