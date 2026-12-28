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
packages and no wrapper. Peers: `react`, `antd`, `@ant-design/icons`,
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

A host that imports `@wirework/antd-builder/styles.css` has the styles already.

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

Both have the same inputs and settings. `value` is the text and `compareWith` the
text it is compared with, which the editor can do without. `language` is `text`
(the default) or `json`, `rows` the lines in view, from 3 to 60 (5 when nothing is
said).

- The editor emits `changed` with `{ value, valid, message? }` for every change a
  person makes, and `value` is written back where it was read. What comes from
  the data is shown and not emitted: it goes in where it differs, the caret
  stays, and Undo takes back the person's own steps alone. It is controlled: when a
  reaction stores another text, or the old one again, the editor shows what the
  data has, and Undo takes that back with the person's step.
- A text that is not valid in its language is stored all the same; `valid` is for
  a reaction that wants to know.
- Nothing at `value` is an empty text. Something that is NO text — a number, an
  object — is said in the editor's place, and nothing writes over it.
- While there is no second text both say "Nothing to compare yet", and have their
  room already.
- Windows' line ends are no difference, and what is typed keeps them.
- Both open at the first difference and leave the page where it is; it moves when
  somebody goes to a difference that is out of sight.
- A builder gives a new cell with one of them twice the usual room
  (`cellSize: "tall"` in the contract).
- In a narrow place the comparison is one text, the old lines above the new
  ones.

What they say is English and a host's to replace, in part or whole:
`createTextEditorWidget({ labels: { noDifferences: "…" } })` (`TextLabels`).

## The plain components

`TextEditor` and `TextComparison` of `@wirework/text-editor/components` are for a
UI that is not a widget of a page; the editor of a page's layout in
`@wirework/antd-builder` is one. This entry is all of CodeMirror, about 400 kB:
import it only in a module that is itself loaded with `import()`.

```tsx
<TextEditor
  value={text}
  onChange={setText}
  name="Release notes"
  compareWith={saved} // optional
  problem={problem} // why the text cannot be taken, said under it
/>
```

It is controlled: what `value` is after `onChange` is what it shows. While a second
text is on its way, `nothingToCompare` is what it says instead of a count. It is as high as `--ww-text-height` says. A caller who has a button of its own
for the dialog gives `comparison={{ open, onClose }}`, and one who says the
problem elsewhere gives `describedBy`, the id of that element. `testIds` names
the parts for a test (below), where a page has several texts. `undoneByCaller` is
for a caller with an Undo of its own over what changes `value`: the text's Undo
begins again there, where it otherwise still takes back what was typed before.

A caller who knows what stands where in a text in JSON gives `places`: each is a
path into the JSON (`["cells", 0, "id"]`).

| `places`                    | What the editor does with it                                              |
| --------------------------- | ------------------------------------------------------------------------- |
| `names`                     | draws a name at the end of the place's first line; Find knows it          |
| `foldedAtFirst`, `foldedAs` | puts these places away when the text opens, and what stands in their room |
| `opensAt`, `findsFirstIn`   | where the text opens, and where Find looks first                          |
| `problemAt`                 | says `problem` under this place's line, too                               |
| `onProblemLine`             | is told that line, and undefined once there is no problem                 |
| `suggest`                   | is asked what could be written at the caret, and offers it                |
| `onCaret`                   | is told which place the caret is in                                       |

`above` is shown between the buttons and the text. `controls` is a ref with
`find()`, for a button that opens Find.

## A language more

Its name in `TEXT_LANGUAGES` (`src/contracts.ts`) and its entry in
`src/languages.ts`: how it is coloured, and what is wrong with a text.

## Test ids

`text-editor`, `text-editor-text` (the text field), `text-editor-problem`,
`text-editor-nothing` (what is said in its place when the data has no text there),
`text-editor-undo` (one for each group of changed lines, with `data-kind`),
`text-editor-differences` (which one it is, or how many there are),
`text-editor-previous`, `-next` and `-bring-back` (in the dialog too),
`text-editor-name` (a name drawn in the text), `text-editor-problem-at-line`,
`text-editor-compare-open`; the dialog's `text-editor-compare`, `-compare-now` and `-compare-with` (its two sides),
`-compare-differences`, `-compare-problem` and `-compare-grip` (with
`data-edge`). The comparison on a page: `text-comparison`, `-now`,
`-compare-with`, `-differences`, `-previous`, `-next` and `-nothing` (what is said
until both texts are there). A marked line has
`data-change`: `changed`, `added` or `removed`.
