# ADR-0033: The page's structure as text — what "Customize" opens on

- **Status:** Proposed — built, waiting for the owner's review
- **Deciders:** the product owner

## 1. Decision

"Customize for me" — or for everyone, or a role (ADR-0026) — opens on the
page's current STRUCTURE: the shown layout as JSON, in a CodeMirror editor
where the page was. It is read, copied and changed there. Beside it stands
the LIST of the page's widgets by the words they show, each with **Hide** and
its place in the text one press away. **Visual editor** shows the page itself,
to move, resize and set up its widgets in as before; **Text editor** leads to
the text again. **Undo**, **Discard** and **Save** are the edit's own. A text the page
cannot take says why and is not saved. The editor's code is loaded when it is
first shown.

## 2. Problem

**Goal.** Somebody who customizes a page sees what the page is made of now
— which widgets, in which cells, how wide and how tall — and takes it with
them in one press: to a colleague, into a ticket, to an AI assistant. A
change that is quicker to type than to drag is typed.

**Context.** The layout of a page is JSON, and until now a person saw it
only by the way of a file: Share as a file for one view, Export full page
for an administrator. Both open a box to read, and what was changed in the
text came back through another dialog, Import, which makes a new view or
replaces the whole page. To set three widths, that is a long way round.

**Scope.**

- In: the layout shown — the page's, or the one inside a container — as
  text to read, copy and change; its widgets as a list, for whoever does not
  read JSON; the way between the text and the page; what is checked before a
  text is taken.
- Not in: the widgets' own settings, data and reactions, which the widget
  editor changes and the page file carries (ADR-0011); completion or help
  while typing; a comparison with what was saved.

**Acceptance criteria.**

- Customize shows the structure of what is on the screen, at once.
- One press copies the whole text; one press, on a button that says so,
  leads to the page itself, to work on by hand.
- A widget is hidden, and shown again, without reading a line of the text.
- What was changed in the text is then on the page, and is one of the unsaved
  changes the strip counts.
- Undo takes back what was typed, a broken text too. Discard leaves the page
  as it was, and asks first.
- A text the page cannot take is never saved, and says what is wrong.
- Nobody can do more through the text than they could without it.
- A page nobody customizes downloads nothing more.

## 3. Details

### What the text is

The template of the SHOWN layout as its engine validated it, two spaces
deep: `engine`, and the cells with their ids, widgets, models, templates and
places. Inside a container ("Edit content", ADR-0009) it is the layout in
that container. The changes of the open edit are in it. While nobody has
changed the text it follows the page.

### The text belongs to the edit

There is one edit session, `usePageEditing`'s, and the text is a part of it:

- A changed text is ONE unsaved change, however much was typed. The strip
  counts it, and everything that asks before changes are lost — Discard, the
  menu, "Sign in as", a reload — asks for it too.
- **Undo** (`page-undo`) takes the typed text back first, then the changes
  before it, one a press; **Redo** gives it back as it was typed. So a text
  that is broken is one press from the last good one. The text's changes from
  outside — a widget hidden from the list, an Undo — do not enter the
  EDITOR's own history: Ctrl+Z there takes back what was typed and nothing
  else, and never makes a change of its own.
- Visual editor makes it a change of the session like a drag: the
  shown layout replaced whole (`replaceLayoutOp`). So what somebody else
  changes on the page between that press and Save is replaced too; while the
  text is still open, it is noticed (`page-changed`, below).
- Save commits it with the others. It goes where the edit target says
  (ADR-0003, ADR-0012): the shared page, the role's own view, or the
  person's own.
- Save as a new view takes it along, and so does Share: what is copied is
  the view the session's trees show, with the text's change in them.
- A text that says the same in other spacing is no change.
- The end of the edit is the end of the text — also when the next edit
  begins at once, as it does after a layout engine is chosen.

A cell left out of the text goes as a removed cell does: on the shared page
with the builder's own templates; in an overlay it is hidden, and what the
overlay holds for it stays (ADR-0026, "Hidden, not gone"). A cell under
another id is another cell: the settings stay with the old id. An
engine that places its cells in a part of its own — FlexLayout's `model`,
css-grid's `areas` — wants the cell taken out of both, and says so.

### The list beside the text

`structure-list.tsx`, with the bar's `session` (ADR-0026): "On this page",
every widget of the layout by the words it shows (`cellTitle`), in the
layout's order. Beside the text where there is room for both, above it and
short where there is not; its rows scroll inside it.

- A name is a button: its place in the text is found, in sight and marked.
- **Hide** — **Remove** on the shared page, and for a widget that only this
  version of the page has — is a change like any other: counted, taken back
  by Undo. The text follows. The focus goes on to the next row's button.
- What is hidden stays in the list, struck out, with **Show again**: only
  what the page still gives this person (ADR-0026, "Hidden, not gone").
- While the text is changed, or cannot be taken, the list waits and says why:
  a widget hidden then would be hidden from a text nobody has read yet.
- An empty page says that there is nothing on it yet.

### What is checked

On every change of the text, in this order (`readStructure`; the reasons are
codes, `StructureProblem`, and the bar says them in words):

1. `page-changed` — the page is another one than the text was begun on. The
   text replaces the whole layout, so it would undo what came since; Copy
   still takes it.
2. `not-json` — it is no JSON; the parser says where.
3. `invalid-layout` — the layout engine refuses it, or nobody registered it.
4. `other-engine` — it names another engine than the page's. There is no
   conversion between engines.
5. `unknown-key` — a word the layout has no place for, `class` for
   `classes`: the engine's schema would leave it out without a word.
6. `foreign-cell` — in a person's OWN view: a cell this layout does not have
   in any view, by its id, widget, model and template together.
7. `invalid-layout` again — the engine finds fault with it: a tab without a
   cell, a cell without a place. Import refuses the same. FlexLayout also
   says when its library cannot show the document at all.
8. `broken-cell` — a cell would show a problem in place of its widget: a
   widget nobody registered, a template that is not there, an id twice.

A fault or a broken cell that was there before may stay.

While there is a problem, Save is locked and the reason stands under it.
Visual editor asks before it drops the text.

### Security

A person's own view may name any widget over any template of the
application: that is ADR-0019's finding 1, which is open, and Import of a
view is a way to it. The text must not be a shorter one. So for a person's
own view it takes the cells of the layout it shows and no others — moved,
resized, left out, put back. The id belongs to a cell: a role's settings and
the template a role was given for it are found by it, and another id would
shed them. This is the rule ADR-0019 proposes for overlays, kept here at the
text alone; it does not close the finding. A role's view and the
shared page are not held to it: whoever edits those may place widgets.

### On the screen

- The strip holds the buttons, so there is one Undo, one Discard and one
  Save: **Visual editor** (`page-structure-back`) and **Copy**
  (`page-structure-copy`) while the text is shown, **Text editor**
  (`page-structure-show`) while the page is. The owner chose the two names
  (26 December 2026): the first ones, "Edit by drag and drop" and "Edit as
  text", said less than one can do there — a widget's settings and data are
  changed on the page too. Visual editor comes first and is outlined in the theme's accent: it is seen before every other, and
  Save stays the one filled button. The keyboard's focus stays with the strip
  when the two change places. Tab leaves the editor, as it leaves any field.
- The page stays mounted under the text, unseen and inert, as wide as it
  was: its widgets ask for nothing again on the way back, and a form half
  filled in is kept. So what a host shows beside the page — the form that
  adds a widget, the widget editor — goes into `PageStructure` with it.
- "Edit content" of a container and a widget added open the page, not the
  text: the person is at work in it.

### The editor

CodeMirror 6, its own packages and no wrapper: line numbers, folding,
search, undo, JSON's colours. `structure-editor.tsx` is loaded by
`PageStructure` with the adapter's `lazyComponent`, so it is a chunk of its
own; `pnpm check:bundle` fails when it gets into the entry.

### Packages

- `@wirework/builder`: `usePageStructure` (given what `usePageEditing`
  returns), `readStructure`, `structureText`, `replaceLayoutOp`.
- `@wirework/antd-builder`: `PageStructure` around the page, the
  `structure` prop of `CustomizeBar`. A host that gives neither has a
  Customize that opens on the page. `PageStructure`'s `session` and
  `cellTitle` are options: without `session` the text stands alone, without
  the list.
- `@wirework/engine`: `cellProblemMessage`, the boot report's words for a
  cell's problem.

Tested by `use-page-structure.test.tsx`, `page-structure.test.tsx`, the
stories (`page-structure.stories.tsx`) and
`e2e/features/page-structure.feature`.

### For the owner to decide

1. Whether everybody who may edit starts on the text, or administrators
   only: ADR-0026 is for any user, and JSON is not what most of them expect
   to see first. **Decided by the owner on 26 December 2026:** everybody
   starts on the text, and the page itself is one clearly named button away —
   Visual editor.
2. Whether the text should hold the widgets' settings too. Open. Built: the
   layout alone.

## 4. Options weighed

| Question                        | Options                                                     | Chosen, and why                                                                                                                             |
| ------------------------------- | ----------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| What the text holds             | The shown layout; the whole page file                       | The layout: it is what the edit changes, for whoever it is changed for. The page file is the shared page's alone and has Export and Import. |
| Where it stands                 | A dialog; beside the page; in the page's place              | In its place: it is what the edit opens on, and it needs the width. A dialog over the page would be a second Share.                         |
| When a change reaches the page  | On every key; a button of its own; leaving the text or Save | Leaving the text or Save. A page redrawn at every key shows half-typed layouts and loads their data; a third button is one more to explain. |
| Discard                         | One for the text and one for the edit; the edit's alone     | The edit's alone. Two buttons of one name side by side, doing different things, lose somebody's work.                                       |
| What an own view may hold       | Whatever the engine takes, as Import does; the page's cells | The page's cells: a text field is a shorter way to ADR-0019's finding 1 than a file.                                                        |
| The editor                      | A plain text area; CodeMirror; Monaco                       | CodeMirror: folding, search and colours for a layout of hundreds of lines, at a fraction of Monaco's size and without its workers.          |
| The page while the text is seen | Taken away; kept, unseen                                    | Kept: taken away, every widget would ask the server again on the way back.                                                                  |
| For who does not read JSON      | The page first; a list beside the text; one line per widget | A list: the owner wants the text first for everybody. One line per widget is too wide beside it until lines wrap.                           |
