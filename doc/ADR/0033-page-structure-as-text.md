# ADR-0033: The page's structure as text — what "Customize" opens on

- **Status:** Proposed — built, waiting for the owner's review
- **Deciders:** the product owner

## 1. Decision

"Customize for me" — or for everyone, or a role (ADR-0026) — opens on the
page's current STRUCTURE: the shown layout as JSON, in a CodeMirror editor
where the page was. It is read, copied and changed there. Beside it stands
the LIST of the page's widgets by the words they show, each with **Hide** and
its place in the text one press away. What differs from the saved layout is
marked in the text, line by line and character by character, and each group of
changed lines has its own undo. **Compare side by side** shows the saved
layout and the text beside each other, in a dialog of any size. **Visual
editor** shows the page itself: there widgets are moved, resized, added and
hidden, and their settings and what they read are changed. **Text editor**
leads to the text again. **Undo**, **Discard** and **Save** are the edit's
own. A text the page cannot take says why and is not saved. The editor's code
is loaded when it is first shown.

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
  text to read, copy and change; what changed in it since it was saved; its
  widgets as a list, for whoever does not read JSON; the way between the text
  and the page; what is checked before a text is taken.
- Not in: the widgets' own settings, data and reactions, which the widget
  editor changes and the page file carries (ADR-0011); completion or help
  while typing.

**Acceptance criteria.**

- Customize shows the structure of what is on the screen, at once.
- One press copies the whole text; one press, on a button that says so,
  leads to the page itself, to edit it by eye.
- A widget is hidden, and shown again, without reading a line of the text.
- What was changed in the text is then on the page, and is one of the unsaved
  changes the strip counts there.
- What was changed in this edit, in the text or by dragging, is seen in the
  text at once — nothing else is —, and any one change of it can be taken back
  alone.
- The saved layout and the text can be seen beside each other, as large as the
  window allows; on a phone, one above the other.
- A layout that is the saved one again is no unsaved change.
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

- A changed text is ONE unsaved change, however much was typed, and everything
  that asks before changes are lost — Discard, the menu, "Sign in as", a
  reload — asks for it too.
- While the text is shown, the strip says **Changes, not saved yet.** and no
  number, and the question "Discard unsaved changes?": the differences are
  counted above the text, and two numbers of two things contradict each other.
- A text that says what is saved, however it came to that — an undo arrow, a
  key, typed back, in whatever spacing —, is no change, and neither are the
  changes of the layout made before it was opened: nothing is asked, and the
  button says Done, so nobody gets a view of their own that is the shared one.
  A changed setting of a widget is not in the text; it stays counted and is
  saved, and beside "Nothing differs from the saved layout" the strip says
  **Settings of a widget, not saved yet.** But the settings of a card which
  this edit put around a widget, and which is gone with the rest, are nobody's
  and are not saved.
- Visual editor makes a changed text a change of the session like a drag: the
  shown layout replaced whole (`replaceLayoutOp`). So what somebody else
  changes on the page between that press and Save is replaced too; while the
  text is still open, it is noticed (`page-changed`, below).
- Save commits it with the others. It goes where the edit target says
  (ADR-0003, ADR-0012): the shared page, the role's own view, or the
  person's own.
- Save as a new version takes it along, and so does Share: what is copied is
  the view the session's trees show, with the text's change in them.
- A text that says the same in other spacing is no change of the page. It is
  marked all the same, and the strip says why there is nothing to save: "The
  text differs, the page does not."
- The end of the edit is the end of the text — also when the next edit
  begins at once, as it does after a layout engine is chosen.

A cell left out of the text goes as a removed cell does: on the shared page
with the builder's own templates; in an overlay it is hidden, and what the
overlay holds for it stays (ADR-0026, "Hidden, not gone"). A cell under
another id is another cell: the settings stay with the old id. An
engine that places its cells in a part of its own — FlexLayout's `model`,
css-grid's `areas` — wants the cell taken out of both, and says so.

### Two ways to take something back

- The strip's **Undo** (`page-undo`) takes back the last change of the EDIT.
  A typed text is one: it goes first, whole, then the changes before it, one a
  press. **Redo** gives it back as it was typed. So a text that is broken is
  one press from the last good one.
- In the text, Ctrl or Cmd+Z, the undo at a difference and Bring back are
  steps of the TEXT: they take back what was typed, or bring it back, and
  nothing else. What somebody else saves comes into a text that nobody changed
  where it differs, and is no step: the caret stays in its line, and each step
  can still be undone where it was done.
- A step of the edit — a widget hidden from the list, the strip's Undo — ends
  the text's own steps: they begin anew there. Else the key would bring the old
  text back, as a change nobody made.
- A text put back to the saved layout to the letter is on the page at once, as
  one change that the strip's Undo takes back. So nothing waits for Visual
  editor, and the list beside the text can be used again.

### The list beside the text

`structure-list.tsx`, with the bar's `session` (ADR-0026): "On this page",
every widget of the layout by the words it shows (`cellTitle`), in the
layout's order, a hidden one after the widget it follows on the page. Beside
the text where there is room for both, above it and short where there is not;
its rows scroll inside it, and a shadow lies at the edge where there are more.

- A name is a button: its place in the text is brought in sight, and its line
  has a frame until the caret goes on. The frame is not one of the marks of
  what changed.
- **Hide** — **Remove** on the shared page, and for a widget that only this
  version of the page has — is a change like any other: taken back by Undo,
  and marked in the text, which follows. The focus goes on to the next row's
  button.
- What is hidden stays in the list, struck out, with **Show again**: only
  what the page still gives this person (ADR-0026, "Hidden, not gone").
- While the text is changed, or cannot be taken, the list waits and says why:
  a widget hidden then would be hidden from a text nobody has read yet.
- An empty page says that there is nothing on it yet.

### What changed

The text is compared with the layout as it is SAVED, and what differs is
marked where it is, for as long as it differs. The saved layout is not a copy
made when the edit began: it is the shown layout read from the trees the
session keeps its edits on top of, without them (`savedLayoutText`). So
what was dragged on the page before the text was opened is marked too; and when
somebody else saves the page meanwhile, the marks go on saying what Save would
change. What a layout engine's library fills in by itself is no change, and the
engine keeps it out of the layout (ADR-0003, FlexLayout).

- Lines that differ and follow each other are one GROUP, of one kind, in the
  colours of a code editor (IntelliJ IDEA): **changed** blue, **added** green,
  **removed** grey. A bar stands beside the line numbers and a sign before the
  line (`~`, `+`, `−`), so nobody needs the colour. In a changed line the
  characters that changed are stronger, and underlined.
- The lines removed, and those a change replaced, stand where they were. They
  are not part of the text: they are never selected or copied with it, Save does
  not know them, and keys pressed after a click on them change nothing, but for
  Undo and Redo. Pressed, they can be selected and copied by themselves.
- Each group has ONE button, a curved arrow at its first line, always in
  sight. It puts the group back as it is saved and leaves the others; the
  caret is there then. It is reached with Tab from the text. Its name says what
  it undoes and in which lines; a screen reader is also told what was saved
  there. For a finger it is 43 pixels large.
- Above the text stand **Previous difference**, **Next difference** and **Bring
  back**, and which difference it is: "Difference 2 of 3", or how many there are
  while the caret is in none. The one it is at has a second bar. The keyboard's
  focus stays on the button, to press it again; Tab leads from there into the
  text, at that difference. Bring back is the way back after an undo arrow,
  for who has no Ctrl or Cmd+Z. A button with nothing to do is off, and stays
  where it is.
- The text opens at its first difference. Without one it opens at its start.
- On the way to a difference only the text scrolls, to the middle of what the
  window shows of it; the page stays, and the buttons with it. So the text
  scrolls on past its last line. The page moves only where the window shows less
  than a third of the text, or not its first line.
- Long lines are wrapped: scrolled sideways, a line's sign and its undo would be
  the first to go out of sight.
- Unchanged lines are not folded away: the text is there to read the structure
  in, and a fold would hide it. The two buttons are for the long ones.
- The text is compared, not what it means: other spacing is marked, though it
  is no change of the page.

`@codemirror/merge` draws this, but with a comparison of our own
(`compare-texts.ts` of `@wirework/text-editor`): by lines first, and by characters inside those that
differ. Its own goes by characters alone. With every cell of a large layout
changed it marks the whole text, or, without its limit, takes long, and the text
is compared at every key: for 500 cells 15 ms when each is one row lower, half a
second when they stand in another order, three seconds when they are other
cells. Ours takes less than 20 ms for each of these.

### Side by side

**Compare side by side** opens a dialog over the text: the saved layout on the
left, to read, and on the right the text as it is now, to change. Without a
difference the button is disabled, not gone: the strip's buttons do not move
while somebody types, and it is seen that there is such a thing.

- The marks are the text's own, for lines and characters. Both sides scroll
  together, lines that did not change stand level, and between the sides a band
  leads from a group's lines on the left to its lines on the right. On it is
  the group's undo, the same button as in the text.
- They stand level after every change of size too: a quick pull, a window made
  larger at once, a phone turned round. The library sets them level only when
  it has measured, and skips that right after it has drawn, so it is told to
  (`use-side-by-side.ts`). It also only estimates the lines out of sight; in
  some sizes two estimates answer each other for ever, so it is stopped after
  eight in a row. At the very end of a text of some 700 lines the last ones can
  therefore be a few lines apart.
- The saved side is to read, select and copy, and says so: "read only". The side
  that has the keyboard's focus has a frame.
- With less than 560 pixels for the two — a phone held upright, a dialog pulled
  narrow — there is ONE text, as in the editor: what is saved stands above what
  it became. The lines that nothing happened to are put away but for eight
  around each change ("51 unchanged lines", which a press opens, or Enter), and above
  the text stands what its signs mean. When one form becomes the other, the
  caret and the keyboard's focus stay where they were in the text.
- There is ONE text, the editor's. The right side repeats what is done there,
  and what is typed or undone in the dialog is done there at once, so Undo is
  one too: it takes back in either what was changed in the other. Closing the
  dialog neither keeps nor drops anything. Pressed before the editor is there,
  the dialog waits for it.
- Above the sides stand the same buttons and count as above the text; below
  them, why the page cannot take the text, as in the strip.
- It opens on the difference the text is at, or on the first. Every edge and
  corner can be pulled; the opposite one stays. It never leaves the window, and
  is no smaller than 480 by 320 pixels unless the window is. The lower right
  corner is also a button that the arrow keys pull. The size is kept until the
  text is closed; a window made smaller takes the dialog along, and once it is
  larger again the dialog is as somebody pulled it. A phone that shows a part of a wider page is moved to it when
  it opens.
- Escape and the close button close it. The keyboard's focus goes back to
  Compare side by side, or into the text when nothing differs any more. The
  text shows the difference that was gone to last.
- Folding and search are the editor's alone.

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
6. `foreign-cell` — in a person's OWN view: a cell the page does not give them
   there, by its id, widget and model, or not in the template it names
   (Security, below). Import refuses the same.
7. `invalid-layout` again — the engine finds fault with it: a tab without a
   cell, a cell without a place. Import refuses the same. FlexLayout also
   says when its library cannot show the document at all.
8. `broken-cell` — a cell would show a problem in place of its widget: a
   widget nobody registered, a template that is not there, an id twice.

A fault, a broken cell or a cell the page does not give may stay where the
layout had it before, and be put back where this edit took it out: the page
shows it as it did, with a problem in its place.

While there is a problem, Save is locked and the reason stands under it. Visual
editor asks before it drops the text.

### Security

A person's own view arranges what the page gives them, and brings nothing of
its own (ADR-0019, "A personal view arranges what the page gives"). The text
has no rule of its own for that. It asks the one the page is shown by and a
view file is imported by (engine `given.ts`), so it neither refuses a cell the
page shows nor takes one it does not: a cell is one the page has there for this
person, in whatever view or for a role they hold, under its own id and in a
template the page shows them that cell in. It is moved, resized, left out and
put back. One case differs: where a role or the person picks another template
for a container than its layout names, Edit content opens the named one, and the
text is held to that. A view that holds another cell already can be edited
around it, and is rid of it by leaving it out. A role's view and the shared
page are not held to this: whoever edits those may place widgets.

While the page refuses a person's whole document, "Customize for me" is locked,
and with it the text (`refused-data`, ADR-0019). Customizing for a role or for
everyone stays open.

### On the screen

- The strip holds the buttons, so there is one Undo, one Discard and one
  Save: **Visual editor** (`page-structure-back`), **Copy**
  (`page-structure-copy`) and **Compare side by side**
  (`page-structure-compare`) while the text is shown, **Text editor**
  (`page-structure-show`) while the page is. Visual editor comes first and is
  outlined in the theme's accent: it is seen before every other, and Save
  stays the one filled button. The keyboard's focus stays with the strip when
  the two change places. Tab leaves the editor, as it leaves any field.
- The page stays mounted under the text, unseen and inert, as wide as it
  was: its widgets ask for nothing again on the way back, and a form half
  filled in is kept. So what a host shows beside the page — the form that
  adds a widget, the widget editor — goes into `PageStructure` with it.
- A widget's form that stands open stays open under the text. What is typed in
  it is a change already (ADR-0026) and is saved with the rest. A form that is
  not finished is no change, so Save and a copy under a name lead to it first,
  on the page. Only a text that leaves its widget out, or makes another of it,
  would lose what is typed there. So Visual editor, Save, a copy and a step up
  the breadcrumb ask before: "Close the settings of “Visits”?".
- "Edit content" of a container and a widget added open the page, not the
  text: the person is at work in it.

### The editor

It is `TextEditor` of `@wirework/text-editor`, the one that a page has as a
widget (ADR-0034), with the words of a layout (`structure-texts.ts`), the
strip's button for its dialog and the list beside it: `structure-editor.tsx`.
The list tells it which place to show (`find`), and it is told that the edit has
an Undo of its own (`undoneByCaller`): only then its Undo begins again after a
step of the edit. It is CodeMirror 6, its own packages and no wrapper: line
numbers, folding, search, undo, JSON's colours, and the marks of what changed
(`marks.ts`). The rules of the marks hold inside `.ww-changes` alone, so another
CodeMirror of the application looks as before. The dialog (`compare-dialog.tsx`)
is the `MergeView` of `@codemirror/merge` with the same marks and the same
comparison; it is resized by a small hook of our own (`use-resizable.ts`), since
antd's dialog cannot be. `PageStructure` loads the editor with the adapter's
`lazyComponent`, so it is in a chunk apart, with the list, the dialog and the
words of both; `pnpm check:bundle` fails when it gets into the entry.

### Packages

- `@wirework/builder`: `usePageStructure` (given what `usePageEditing`
  returns), `readStructure`, `structureText`, `replaceLayoutOp`.
- `@wirework/antd-builder`: `PageStructure` around the page, the
  `structure` prop of `CustomizeBar`. A host that gives neither has a
  Customize that opens on the page. `PageStructure`'s `session` and
  `cellTitle` are options: without `session` the text stands alone, without
  the list.
- `@wirework/text-editor`: the editor and its dialog, as plain components. Its
  stylesheet comes with that of `@wirework/antd-builder`.
- `@wirework/engine`: `cellProblemMessage`, the boot report's words for a
  cell's problem; `givenAt` and `ownPlace`, what the page gives a person where
  a plan's layout stands.

Tested by `use-page-structure.test.tsx`, `use-page-editing.test.tsx`,
`page-structure.test.tsx`, the tests and stories of `@wirework/text-editor`, the
stories of `page-structure.stories.tsx`,
`e2e/features/page-structure.feature` and, for a
person's own view, `e2e/features/own-view.feature`.

### For the owner to decide

1. Whether everybody who may edit starts on the text, or administrators
   only: ADR-0026 is for any user, and JSON is not what most of them expect
   to see first. **Decided by the owner on 26 December 2026:** everybody
   starts on the text, and the page itself is one clearly named button away.
   It was called Edit by drag and drop; since more is done there than
   dragging, the owner had it renamed the same day: **Visual editor**, and
   the way back **Text editor**.
2. Whether the text should hold the widgets' settings too. Open. Built: the
   layout alone.

## 4. Options weighed

| Question                        | Options                                                     | Chosen, and why                                                                                                                             |
| ------------------------------- | ----------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| What the text holds             | The shown layout; the whole page file                       | The layout: it is what the edit changes, for whoever it is changed for. The page file is the shared page's alone and has Export and Import. |
| Where it stands                 | A dialog; beside the page; in the page's place              | In its place: it is what the edit opens on, and it needs the width. A dialog over the page would be a second Share.                         |
| When a change reaches the page  | On every key; a button of its own; leaving the text or Save | Leaving the text or Save. A page redrawn at every key shows half-typed layouts and loads their data; a third button is one more to explain. |
| Discard                         | One for the text and one for the edit; the edit's alone     | The edit's alone. Two buttons of one name side by side, doing different things, lose somebody's work.                                       |
| Undo                            | One history for the text and the edit; one each             | One each: the key in a text takes back what was typed, as everywhere; the strip's button what was done, also on the page.                   |
| What an own view may hold       | A rule of the text's own; the one of the page and of Import | The one rule (ADR-0019): with two, the text would refuse what the page shows, or take what it does not.                                     |
| The editor                      | A plain text area; CodeMirror; Monaco                       | CodeMirror: folding, search and colours for a layout of hundreds of lines, at a fraction of Monaco's size and without its workers.          |
| What the text is compared with  | The page's text when it was opened; the saved layout        | The saved layout: it is what Discard brings back and Save replaces, so what was dragged before the text was opened shows as well.           |
| Where the change is seen        | A list of changes; beside the text; in the text             | In the text, without pressing anything: a person sees it where they made it. Beside it in a dialog, for who asks.                           |
| The right side of the dialog    | To read, with the undo; to change as well                   | To change: a difference seen is put right where it is seen. It is a second view of the one text, not a second text.                         |
| The page while the text is seen | Taken away; kept, unseen                                    | Kept: taken away, every widget would ask the server again on the way back.                                                                  |
| For who does not read JSON      | The page first; a list beside the text; one line per widget | A list: the owner wants the text first for everybody. One line per widget would be wrapped into several again beside it.                    |
