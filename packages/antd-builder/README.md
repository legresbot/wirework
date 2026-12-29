# @wirework/antd-builder

The Wirework page builder as Ant Design components: the customize bar (the
version of the page that is shown, "Customize for me" and the page as a
file), a palette of live widget previews, the shared widget form
(input ports, settings, per event the write-back it does by default and
its list of reactions, each with the chosen action's parameters, and the
rows of the condition under which the widget shows), and the dialog a widget
is added and set up in. Render-only throughout — every piece of
state comes from `@wirework/builder`'s hooks, which this package is the
reference implementation of.

Peers: `react`, `react-dom`, `antd`, `@ant-design/icons`. Depends on `@wirework/builder`,
`@wirework/react`, `@wirework/engine`, `@wirework/schema` and
`@wirework/text-editor` (the editor of a page's layout, on CodeMirror).

```ts
import "@wirework/antd-builder/styles.css"; // after antd's reset and @wirework/react/styles.css
import { CustomizeBar, WidgetBuilder, WidgetEditor } from "@wirework/antd-builder";
```

- `CustomizeBar` (doc/ADR/0026-customization-ux.md) takes what
  `usePageToolbar` returns (`toolbar`) and, optionally, what `usePageViews`
  (`views`), `usePageExport` (`exporting`), `usePageImport`
  (`importing`) and `usePageInstructions` (`instructing` — "Export AI
  instructions…": the text an AI assistant is handed to change this page,
  doc/ADR/0032-ai-instructions.md; give `usePageInstructions` the exported
  `AI_HAND_BACK` as `handBack` — it names this bar's menu — and
  `usePageViews`' `shown` as `shown`) return, and `texts`
  over `DEFAULT_CUSTOMIZE_TEXTS` (type a translation as
  `CustomizeTextsInput`: a word the bar gained since is then said in English;
  `CustomizeTexts` asks for every word there is). One line
  above the page: what it is shown as — "Showing **Original page**" or **My
  version**, a list where there are several, with **Back to the original**,
  which is also the way out where what a person stored is refused, on this page
  or another: the question then names the pages that lose it, by what your
  `pageTitle(page)` calls them —;
  a **⋯** menu (Save as a new version, Rename, Share as a file, Import a
  version, Delete version, See the page as, the page as a file under "Admin",
  each locked one saying why under its name — what the code calls a view is a
  VERSION in every word on the screen); the layout engine while the layout is
  empty; and **Customize for me**, with everyone and every role behind its
  arrow, each with a line saying what it means, and "Add a role…" at the foot.
  While the page is changed, a strip in its place says for whom, who will see
  it and how many changes wait, with Discard and Save. Every action asks in a
  dialog, every success is a toast, and nothing that would throw changes away
  happens without asking. The dialogs' code is a chunk of its own, asked for
  when the first of them opens; when it does not arrive the bar says so, with
  Load again and Close.
- Inside a widget (`at`) the bar puts a line above the strip with the way back:
  "Back to Settings", the names on the way as antd's Breadcrumb, and, while the
  strip is scrolled away, how many changes wait. It stays at the top of the
  window: the element the bar is in has to be as tall as the page. A host with a
  bar of its own there says on `html` how tall that is, `--ww-way-top: 3rem`.
  What the keyboard comes to while the line is there is scrolled to under it.
  `levelTitle` names a level (`usePageToolbar`'s `titleOf`), by the words the
  widget shows.
- `CustomizeBar`'s `session` (what `usePageEditing` returns) puts **Undo**,
  **Redo** and **Hidden** into the strip, and the sentence "Nothing is kept
  until you save": give it only where that is true, an added widget included
  (`placeWidget` of `usePageEditing`). `onAddWidget` is what **Add a widget**
  in the strip does. `cellTitle` calls a widget by the words it shows
  (`cellTitle(id, cell, read)`; give it the store's `get`). Without them the
  bar has neither the buttons nor the sentence — Undo and Redo it has with
  `structure` alone, too.
- `PageStructure` (doc/ADR/0033-page-structure-as-text.md) goes AROUND the
  page, and takes what `usePageStructure` returns (`structure`) — which the
  bar is given too. An edit then opens on the page's structure as text, the
  editor of `@wirework/text-editor` in the page's place, with Visual editor, Copy and Compare
  side by side in the strip. Visual editor shows the page itself; the page,
  and whatever else is inside, stays mounted under the text, and Text editor
  leads from there to the text again. So put `WidgetEditor` inside it: what is
  half typed there is kept, and a text that takes that widget away asks before
  its settings close. What differs from the saved layout is marked in the text
  — changed, added and removed lines, and the characters inside a changed one
  —, each group of lines with a button that undoes it alone; above the text
  stand Previous and Next difference, which one it is, and Bring back. Compare
  side by side shows the saved layout and the text beside each other in a
  dialog that is resized by its edges, and one above the other where there is
  no room; the text can be changed there too. The editor's code is a chunk of
  its own, asked for when it is first shown. Where the session has `wholePage`,
  a switch above the text shows the whole page, every widget with its details,
  with **Find** beside it. For that `PageStructure` takes `session` (whose `cells`
  name the widgets), `cellTitle`, `catalog` (`() => describeCatalog(…)`, asked for
  only then) and `store`: with the last two it says what a setting is and what
  stands at a path now, and offers what could be written.
- `useSaveGuard(toolbar, texts, asText)` asks before a step that SAVES on its
  way (`guarded(step)`, `holder`): "Edit content" of a container, in a host in
  which each layout is an edit of its own (`useLayoutNavigation`'s `save`).
  Give it the whole toolbar: by its `editLock` and `cancel` it asks, once the
  permission went, whether to discard what cannot be saved.
- `useDiscardGuard(toolbar, texts, asText)` is the question before changes are
  thrown away, on its own, for what ends an edit from OUTSIDE the bar — a
  host's sign-in, its router leaving the page: `guarded(action)` asks before
  running it while changes are unsaved, `ask(discard, keep)` says which was
  answered, `holder` is rendered once; while changes are unsaved the browser
  asks before the page is reloaded or closed. `asText`, the structure's `open`,
  leaves the number out of both questions, as the strip does while the text is
  shown.
- `WidgetBuilder` takes the registries, the store, the actions, the
  predicates a condition may pick (optional: the standard ones alone), the
  page name, `addLock` (why adding is not offered right now, or
  `undefined`), `lockTexts` (its words, `DEFAULT_ADD_LOCK_TEXTS` unless you
  say otherwise), `onAdd` and, where it goes with an edit, `onSetUp`
  (`usePageEditing`'s `setUnplaced`: Save, and a step into another layout, then
  ask before they leave a widget out that is set up and not added).
  With `onClose` it is a DIALOG beside the place the widget goes to
  (doc/ADR/0026-customization-ux.md, "Adding a widget"), there while `asked` is:
  `{ place?, beside?, opener? }`, what `PageView`'s `onNewWidget` says — or,
  without a `place`, the button that asks for a widget anywhere, as
  `CustomizeBar`'s `onAddWidget` says it: the dialog stands at that button, under
  the whole strip —, a new object each time. `spot` is where it goes (`usePageEditing().spotFor(asked.place)`),
  said at its foot, and `placeWidget(…, asked.place)` puts it there. First which
  widget, then the one or two fields that make it useful, with a picture of it
  while one types; More options shows the rest in four steps. It is dragged by
  its title and sized at its corner, and as large the next time; Escape closes
  it, on the page too where nothing else answers it, and asks first when
  something was typed. It stands on the body, below
  `--ww-way-top`.
  Without `onClose` it is one card, "Add a widget": **1 · Choose a widget** (the
  catalog, each widget named in plain words; a pick closes it
  at once and the chosen widget's card takes the focus), **2 · Set it
  up** (the chosen widget as a card with Change, the form in sections), and
  **Add to page** at the foot — while it cannot be pressed it says what is
  still needed (`stillNeeded` / `gapText` word the form's `missing`, and the
  line is Add's description); an added widget is a toast. `widgetTitle`
  names a widget in plain words ("Infinite table") — exported with
  `gapText` and `stillNeeded` for a host's own UI. `WidgetEditor` says what
  Save still needs the same way (`widget-save-missing`).
- `WidgetEditor` takes the cell (`usePageEditing`'s `editingCell`), the
  store, the actions, the predicates, `templates` (the builder's
  `TemplateChoice`: the cell's widget templates to pick from when editing for
  a role, shown as `cell-template`) and `onSave` / `onCancel`. By the cell's
  `wiring` it shows what the widget reads and does locked, with where it can
  be changed (`bindings-locked`), or says that it changes for everyone
  (`wiring-for-everyone`); `bindingsLocked` locks it whatever the cell says.
  It is the same dialog, beside the widget (`data-cell`), wherever the host
  renders it.
- The code of `WidgetBuilder` and `WidgetEditor` is a chunk of its own, asked
  for by the bar when an edit begins — without the bar, by the first of them
  that is rendered. Until it is there their place is kept (`cell-loading`),
  and when it does not arrive it says so there, with Load again.
  `WidgetForm`, `WidgetPalette` and `PathCombobox` come with whoever imports
  them.

The edit session and where pages are saved are the host's — see
`@wirework/builder`.

## The test-id contract

These components expose `data-testid`s that a suite drives the builder
through: `layout-toolbar` (with `data-mode`), `layout-way` (the line inside a
widget), `layout-back`, `layout-crumbs`, `layout-crumb`,
`layout-crumbs-between` (the levels folded away), `layout-crumb-between`,
`layout-way-changes`, `lost-changes`, `engine-select` (while the layout is empty), `page-edit`,
`edit-lock-reason` (its reason when locked, the button's
`aria-describedby`), `edit-banner` (with `data-audience`: `me`, `everyone`
or `role`), `edit-banner-note`, `page-save`, `save-others` (the arrow beside
it, where the bar is given `views`) with `save-as-new` behind it (in an edit
for everyone locked where every version would have the change: inside a
container, on the page once something inside one was changed or a tab was taken
away, `save-as-new-reason` saying which),
`save-lock-reason` (why both are locked while changes wait), `page-cancel`, `pending-changes`, `page-undo`,
`page-redo`, `page-hidden`, `hidden-widget` (with `data-cell`),
`page-add-widget`, `page-structure`, `page-structure-text` (the editor's text
field), `page-structure-copy`, `page-structure-compare`,
`page-structure-back`, `page-structure-show`, `page-structure-problem`,
`page-structure-page` (what is under the text), `structure` (the editor with
the buttons above it), `structure-undo` (one for each group of changed lines, with `data-kind`: `changed`, `added` or `removed`; the
lines themselves carry `data-change`), `structure-differences` (which one it
is, or how many there are), `structure-previous`, `structure-next` and
`structure-bring-back` (in the dialog too), `structure-view` (the switch between
layout and whole page) with `structure-view-hint`, `structure-find-open`,
`structure-said` (the line about the caret), `structure-name` (one for each name
drawn in the text) and `structure-problem-at-line`, the dialog's `structure-compare`
with `structure-compare-saved` and `structure-compare-now` (its two sides; the
saved one is not there where there is room for one text only),
`structure-compare-differences`, `structure-compare-problem` and
`structure-compare-grip` (with `data-edge`: `n`, `e`, `se` …; the element
they resize carries `data-resizable`), `dialogs-dismiss` (Close, when the
dialogs' code did not arrive), `edit-target` (with `data-audience`,
while nothing is edited), `edit-audience` (the arrow), `audience-option`
(with `data-audience`), `add-role-open`, `add-role`, `add-role-problem`,
`page-views` (with `data-audience`, `data-kind` and `data-shown`),
`page-view-select` (where there is a choice) or `page-view-only`,
`page-original`, `page-mine`, `view-actions` (three dots and no word) and
the actions in its menu `view-save-as`, `view-rename`, `view-share`,
`view-import`, `view-delete` (a locked one's reason `<id>-reason`), its
submenu `page-see-as` with `see-as-<audience>`, and its
"Admin" submenu `view-admin`, `page-view-panel` (with
`data-panel`), `view-name`, `view-audience`, `view-follows`, `view-also`,
`view-json`, `view-drop`,
`view-copy`, `view-download`, `view-problem`, `view-apply`, `view-cancel`,
the page's file in the "Admin" submenu `page-export-open`,
`page-import-open` (each with `<id>-reason`; the submenu is there only when
the bar is given `exporting` / `importing` — give them to administrators
only, the bar knows no roles; a bar given no `views` keeps them in a menu
of its own, `page-actions`), `page-export-panel`,
`page-export-json`, `page-export-copy`, `page-export-download`,
`page-export-close`, `page-import-panel`, `page-import-json`,
`page-import-summary`, `page-import-problem`, `page-import-warnings`,
`page-import-choose`, `page-import-apply`, `page-import-close`,
`page-ai-open` (with `page-ai-open-reason`), `page-ai-panel` (with
`data-all`), `page-ai-text`, `page-ai-all`, `page-ai-copy`,
`page-ai-download`, `page-ai-close`,
`widget-builder` and `widget-editor` (the dialogs, with `data-sheet` on a
phone), `dialog-head`, `dialog-corner`, `dialog-close`, `dialog-back`,
`dialog-more`, `widget-group` (with `data-group`), `widget-look` (the picture),
`widget-basics` (what is asked first), `widget-step-<first|settings|inputs|events|conditions>`,
`add-widget`,
`add-widget-locked`, `add-widget-missing`, `widget-selected` (with
`data-widget`), `widget-change`, `widget-inputs`, `widget-palette`, `widget-search`,
`widget-browse`, `widget-card`, `cell-template`, `widget-save`,
`widget-cancel`, `bindings-locked`, `wiring-for-everyone`, `widget-conditions`,
`widget-conditions-always`, `widget-condition` (with `data-index`), and per
field `port-input-<port>`, `setting-<name>` (a named list's entries under
it: `setting-<name>-label`, `setting-<name>-2-label`, an entry's other
fields by name, `setting-<name>-remove`, and `setting-<name>-add`;
`setting-item` with `data-setting` and `data-index` per row), `reaction-<event>-<part>`,
`condition-<part>` (`condition-2-<part>` for the second row: `path`, `is`,
`to`, `not`, `sentence`, `problem`, `remove`, `expression` for saved words
the form cannot read; inside a constructor `condition-part-<at>-<part>`
for a test at its place — `0`, `1.0` — and `condition-group-<at>-<part>`
for a group — `root` for the first — with `join`, `not`, `add-test`,
`add-group`, `remove`; `condition-add` for the section and
`condition-appear` / `condition-disappear` for how a conditional widget appears and disappears) — built by the helpers of `@wirework/antd-builder/ids`, which a
suite imports without the components. Renaming any of them is a breaking
change.
