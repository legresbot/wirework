# ADR-0034: A text on a page — one widget to write it, one to read two side by side

- **Status:** Proposed — built, waiting for the owner's review
- **Deciders:** the product owner

## 1. Decision

A page that wants a text WRITTEN shows the **text editor**; a page that wants
two texts READ side by side shows the **text comparison**. Both are bound to
texts in the page's data. Given a second text, the editor marks what differs
from it, undoes one change alone, and opens the two side by side in a dialog.
They are a package of their own, `@wirework/text-editor`, loaded by the pages
that show one, and "Customize" uses the same editor for a page's layout.

## 2. Problem

**Goal.** Somebody writes a longer text on a page — a configuration, a
template, a note — with the help an editor gives: line numbers, search, undo,
a word on what is wrong. Before it is sent they see what they changed. Somebody
who has to say yes to a change sees the old text and the new one beside each
other.

**Context.** A page had an input of one line and a text area. For a
configuration of fifty lines people copied the text into another program,
changed it there, compared it there, and pasted it back. "Customize"
(ADR-0033) has an editor that does all of this, for one text only: the page's
own layout. A team that needed the same for its data had to build it again.

**Scope.**

- In: a text to write in; what differs from a second text; two texts to read;
  plain text and JSON; the same editor for a page's layout.
- Not in: other languages; several files; merging three texts; reading or saving
  a file. Completion and help while typing are the editor's to draw and a
  caller's to say (`places`, below); the two widgets of a page have neither.

**Acceptance criteria.**

- An author puts either widget on a page with the builder, as any other.
- What is typed is in the page's data at once, and every widget that shows the
  text shows it.
- When the data changes while somebody writes, they see it, and lose neither
  their place nor their undo.
- With a second text, what differs is marked, and each change can be taken back
  alone.
- The comparison marks the same, and nothing in it changes a text.
- Both can be used with the keyboard alone, by touch, and in a narrow cell.
- The editor of a page's layout looks and works as ADR-0033 says.
- A page without them downloads nothing of the editor.

## 3. Details

### The two widgets

|                     | `text-editor` (`antd-text-editor`)                            | `text-comparison` (`antd-text-comparison`) |
| ------------------- | ------------------------------------------------------------- | ------------------------------------------ |
| Input `value`       | the text; `""` while nothing is there                         | the text, on the right                     |
| Input `compareWith` | the text to compare with, if any                              | the other text, on the left                |
| Event               | `changed { value, valid, message? }`, written back to `value` | none                                       |
| `label`             | what the text is called                                       | the same                                   |
| `compareWithLabel`  | what the other text is called                                 | the same                                   |
| `language`          | `text` (the default) or `json`                                | the same                                   |
| `rows`              | the lines in view, 3 to 60, five by default                   | the same                                   |

Both have the same inputs and settings.

- The editor alone has line numbers, folding, search, undo and its language's
  colours. A text that is not valid in its language says so under it.
- With `compareWith` it has the marks, the undo of each group of lines, and
  above the text the buttons **Previous difference**, **Next difference**,
  **Bring back** and **Compare side by side** — ADR-0033, "What changed" and
  "Side by side", with another text in the place of the saved layout.
- The comparison is the inside of that dialog, on the page: two sides level with
  each other, one text above the other with less than 560 pixels, the same
  marks, and the two buttons that lead from one difference to the next.
- A text opens at its first difference. Neither widget moves the PAGE to it: a
  page with an editor half way down opens at its top. The page moves when
  somebody goes to a difference that is out of sight, or comes back from the
  dialog.
- Both ask the builder for a tall cell (`cellSize` in the contract, ADR-0003): in
  a usual one of the grid engines the name and the buttons would take all the
  room, and there would be no line to write in. The AI instructions (ADR-0032)
  say it of them too.

### What is typed, and what comes from the data

The editor is controlled, as every input is (ADR-0004): the text lives in the
page's data, every change a person makes emits `changed`, and the default
reaction stores it. `valid` and `message` go with it for a second reaction: a
Save that is off while the text is wrong. A text that is not valid is stored all
the same.

A page's own reaction can store another text after that: one cut to so many
characters, or the old one again. After every change the editor shows what the
data has. This answer is a part of the person's step: Undo takes back both, and
leads to a text that was there. A key of which nothing was left is a step in
which nothing changes. While an input method makes its signs out of what is typed
(Japanese, Chinese), the answer waits until they are there.

What comes from the data — a server's answer, another widget, a colleague's
change — is shown and is nobody's typing:

- it is put in where it differs, so the caret and the scroll stay;
- Undo does not take it back, and still takes back the person's own steps;
- it is not emitted, so two widgets of one text never answer each other.

Two editors of one text show each other's changes at once, and Undo in each
takes back what was typed in it. A second text that comes later, or changes, is
compared from then on; the caret goes to the first difference only if nobody has
begun to write.

### When a text is not there, or is no text

- Nothing at `value` is an empty text, and the editor is ready to write in.
- `compareWith` bound to a place where there is no text yet: the editor says
  "Nothing to compare yet" where it counts the differences. The buttons have
  their room already, so the page does not jump when the text comes. When it goes
  away while the dialog is open, the dialog closes. The builder suggests a place
  for it, as for every input; an author who wants an editor alone clears it.
- The comparison has its buttons, the two names and the room for the texts from
  the start, and says the same in that room until both are there.
- Something else in a text's place — a number, a list, an object where a server
  sent its JSON as it is — is said by its name: “Draft” is not a text in the
  page's data. The editor then has nothing to write in, so no key writes over it.
  A second text that is none is said where the differences are counted, and
  does not stop the writing.

### Line ends

How a text's lines end is the data's: a text from Windows (CR LF) is given back
with its own ends, also when all of it is selected and typed anew, and two texts
that differ in nothing else do not differ. A text of mixed ends stays as it is
until somebody writes in it; from then on all of its lines end as Windows' do.

### Languages

`languages.ts` has one entry for each: its name, how it is coloured and folded,
and what is wrong with a text. A new language is its name in `TEXT_LANGUAGES`,
which every page downloads, and an entry here, which only pages with an editor
do; the compiler asks for it. An empty text is not wrong in any language: it is a
field nobody has filled in.

### Words

What the widgets say is English by default and a host's to replace, once for all
its pages: `createTextEditorWidget({ labels })`, `createTextComparisonWidget({
labels })`. What the two texts are called is the page author's: `label` and
`compareWithLabel`.

### The package

| Entry                              | Holds                                               | CodeMirror |
| ---------------------------------- | --------------------------------------------------- | ---------- |
| `@wirework/text-editor`            | the contracts, the two definitions, their loaders   | never      |
| `@wirework/text-editor/components` | `TextEditor` and `TextComparison`, plain components | all of it  |
| `@wirework/text-editor/styles.css` | how they look                                       |            |

- The definitions are LAZY (ADR-0018). A host that wraps the loading in
  something of its own takes `loadTextEditor(options)` and
  `loadTextComparison(options)`, as the demo does for its request tracking.
- The plain components know nothing of a page: a text, a function that is called
  with the new one, words, and names for the tests. `/components` is imported in
  a module that is itself loaded on demand, and nowhere else.
- `@wirework/antd-builder` depends on the package: `structure-editor.tsx` gives
  `TextEditor` the words of a layout and the buttons of the strip. Its
  stylesheet begins with this one's, so its host installs and imports nothing
  more.
- `undoneByCaller` is for a caller with an Undo of its own, as that one has: a new
  `value` that nobody typed is a step of it, and the text's Undo begins again
  there. The widgets do not take it: what comes from the data leaves the
  person's steps as they are.
- `places` is for a caller who knows what stands where in a text in JSON, as
  Customize does with the whole page (ADR-0033). It names places by their path in
  the JSON and never by a line, so nothing of it goes wrong while somebody
  types: names drawn at a place's first line and known to Find, what is put away
  at first, where the text opens, where Find looks first, the place of the
  problem — said under its line —, what could be written at the caret, and to be
  told where the caret is. The editor knows no page; it asks and draws. `above`
  is what the caller says between the buttons and the text, and `controls` opens
  Find for a button of the caller's.
- Search is a panel of our own over `@codemirror/search`: it looks in the drawn
  names too, says how many it found and says when there is nothing. Suggestions
  are drawn by `@codemirror/autocomplete`, the one package that came with them.
- Wrapped lines keep their line's indentation, in the widgets as well.
- The two contracts are here and not in `@wirework/widget-contracts`: nobody
  else draws them.

### Size

All ways in share one chunk with CodeMirror, about 400 kB (minified, not compressed).
In what every visitor downloads are the contracts and the loaders, a few of them.
`pnpm check:bundle` looks for a class only CodeMirror's editor has and fails when
it is in the entry, whichever way it came.

### Not built

- A cell of a fixed height, as the grid engines have, scrolls when it is lower
  than `rows` says. The editor does not fill the cell by itself: an author who
  makes the cell higher gives it more `rows` as well. GridStack's tall cell is 140
  pixels: with a second text two or three lines are in sight, and the rest scrolls.
- The builder shows a live preview of each widget, so opening its list loads the
  editor (ADR-0018, phase 2).

Tested by `packages/text-editor/src/__tests__`, the stories of
`text-widgets.stories.tsx` and `text-editor.stories.tsx`, and
`e2e/features/text-widgets.feature`.

## 4. Options weighed

| Question                                    | Options                                                             | Chosen, and why                                                                                                                               |
| ------------------------------------------- | ------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| One widget or two                           | One that does both; two                                             | Two. An author chooses by what the page is for, writing or reading, and finds each in the list by that.                                       |
| Where the code lives                        | In `@wirework/antd-builder`; in `@wirework/antd-widgets`; a package | A package, as for AG Grid (ADR-0024): a page with an editor needs no builder, and an application without either installs no CodeMirror.       |
| The editor of a page's layout               | An editor of its own; the same                                      | The same: what is put right in one is right in both.                                                                                          |
| When the data has the text                  | At every key; on leaving the field; with a button                   | At every key, as with every input: what else shows the text shows it as it is.                                                                |
| The data changes under a person             | Keep theirs and say so; show the data's                             | The data's: the page has one truth, and other widgets show it already. It comes in where it differs, so little of the person's place is lost. |
| A text that is not valid                    | Not stored; stored, with `valid`                                    | Stored. A half-written JSON is wrong most of the time, and nobody wants to lose it.                                                           |
| Something in a text's place that is no text | Shown as a text; taken for an empty one; said                       | Said. Whoever writes in it would turn an object into a text, or lose it, with one key.                                                        |
| The language                                | Found out from the text; a setting                                  | A setting: `[1]` is a text as well.                                                                                                           |
| The demo's stand-in for a heavy editor      | Keep it; the real one                                               | The real one takes its place: it is heavy, and it is of use.                                                                                  |
