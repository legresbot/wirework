# ADR-0013: CSS grid — a page laid out by template areas, every widget an area of its own

- **Status:** Accepted — built
- **Deciders:** the product owner

## 1. Decision

A layout engine, `css-grid`, draws a page as a grid of slots. The layout
is a picture made of the widgets' ids, in the form CSS itself uses. The
person who builds the page draws it on the page itself: widgets are
moved, areas are drawn, rows and columns are added and sized where they
are. The mouse, the keyboard and a finger can do all of it. No move is
refused: two widgets change places, and one that loses its slot waits
under the grid. A second picture for narrow screens is not built.

## 2. Problem

**Goal.** Some pages have a fixed skeleton: a header across the top, a
side column, a main part, a footer. The person building the page draws
that skeleton on the page, and the saved page reads like the same
picture.

**Context.** Our drag-and-resize grids let you put a tile anywhere, but
they have no skeleton. Our row layout has rows, but nothing that spans
several rows and columns. CSS has a feature for exactly this — named
areas of a grid. Written by hand it is fragile: one wrong word and the
browser ignores the whole picture without a message.

**Scope.**

- In: a new layout engine on that CSS feature; drawing the layout on the
  page: widgets, areas without a widget, rows, columns and their sizes.
- Not in: another picture for narrow screens; converting a page from
  another layout engine.

**Acceptance criteria.**

- A widget is dragged onto a slot of the grid, and stretched over
  several slots by an edge.
- Its width and its height are pulled at its corner, both in one, whether
  the sizes are relative or fixed.
- The skeleton can come first: an area is drawn over empty slots, stays
  empty when the page is saved, and gets its widget later.
- A row or a column comes exactly where somebody wants it, also between
  two others.
- Before anything is let go, the user reads what will happen and sees
  whom it touches. Escape gives it up.
- What is under the pointer is what is meant, also after the page has
  scrolled or grown under the hand.
- No move is refused. A widget dropped onto another swaps places with
  it. A widget that loses its place is not deleted: it waits in a tray
  under the grid, with a warning, until it is placed again.
- A layout the browser would ignore (an area that is not a rectangle) is
  pointed out in the builder and on the page, and the page still shows.
- The size of a row or a column is chosen in words, and typed or pulled.
- All of it works with the keyboard alone, and by touch on a phone.
- Whoever only reads the page downloads none of the tools.
- The engine is a separate package, and it works inside a card too.

What the decision rests on:

- There were four engines: two grids that drag and resize, a docking
  layout, and flex-rows. None can say a whole page's skeleton as one
  picture, with areas over several rows and columns (ADR-0003,
  ADR-0010).
- A new engine is a package of its own. It brings its template, its
  checks and its way of editing.
- Every cell has a stable id, whatever the engine.
- What a card holds is a layout of any engine (ADR-0009). So a new
  engine works inside a card without extra work.

## 3. Details

The engine is the package `@wirework/engine-css-grid`. Choose it for a
page with a skeleton; choose flex-rows (ADR-0010) for rows that wrap and
grow.

### The template

```json
{
  "engine": "css-grid",
  "columns": ["1fr", "1fr", "12rem"],
  "areas": ["title title title", "counter empty-1 empty-1"],
  "emptyAreas": ["empty-1"],
  "cells": [
    { "id": "title", "widget": "antd-label", "model": "widgets.demo.title", "template": "default" },
    { "id": "counter", "widget": "antd-counter", "model": "widgets.demo.counter", "template": "default" }
  ]
}
```

- `areas` is CSS's `grid-template-areas`: a string for each row, a word
  for each slot. A word is a cell's id, and `.` is an empty slot. So a
  cell's id is its area, and a cell says nothing else about its place.
- `emptyAreas` are the areas that wait for a widget, in the order they
  were drawn: `empty-1`, `empty-2`, and no other name. A reader sees an
  empty space there. A page that has none has no such key.
- `columns` gives the number and the size of the columns. Without it the
  longest row gives the number, and each column is `1fr`. `rows` are
  `auto` when they are not given. `gap` is the space between slots.
- An id must be a word CSS accepts: no space, no digit at the start.
- A cell whose id is not in the picture has no slot. On the page it
  stands after the grid. While editing it waits in the tray.
- A widget hidden by its condition keeps its slot (ADR-0008).

### The operations

- A widget that is added goes where a person pointed: into that area, or
  onto those slots. The page may have changed since they were pointed at.
  When rows or columns came or went, the slots are followed: the place is
  kept with the picture it was pointed at in, and a line is told by who
  stands in it. With as many rows as before they are the same ones: a widget
  moved to another row takes no row along. Two empty rows one beside the other
  cannot be told apart. When the area is filled by then, another widget stands
  in one of the slots, or their row is gone, it is as if nobody had pointed.
- Added without a place, it fills the empty area drawn last. Without one
  it gets a new row across all columns; a card gets two. So adding makes
  a stack, which the author then arranges.
- `spotFor` says beforehand which of these it will be: "Empty area 1",
  "row 2, column 2", "a new row at the end".
- A widget that is removed leaves empty slots, and the rows it had to
  itself go with it. A row that was empty before stays: somebody put it
  there. A widget that is hidden and shown again comes back to its
  place, with its row.
- Every change is one of two kinds: the picture (`areas`, with the sizes
  and the empty areas that change with it), or the sizes (`tracks`). So
  one drop is one change and one Undo.
- A row or a column keeps its own size when another one comes or goes. A
  widget that is moved or resized leaves the sizes as they are written,
  as long as no row comes or goes with it.

The functions are in `operations.ts`, the arithmetic of the picture in
`areas.ts` and `edit/redraw.ts`.

### Validation

`validate` warns about:

- an area that is not a rectangle;
- a word that is neither a cell nor an empty area;
- a cell without a slot;
- rows of different length, or a number of `columns` that does not fit;
- a size CSS does not know.

CSS ignores a whole picture when one area is wrong, and says nothing. So
the page uses the picture only while all of it can be drawn. A broken
one is shown as a plain flow of widgets with the warning above it. It
does not disappear. In edit mode the grid is drawn all the same. A word
that names nobody and an area that is no rectangle have a button beside
the warning that puts them right; anything else is put right in the text
(ADR-0033).

### On the page

While a page is edited, its own grid is the drawing, at its real sizes:

- **Heads.** Every column has a head above it and every row one beside
  it, with its number and its size. Between two heads stands a "+". The
  columns' heads stay in sight while the page scrolls, below whatever the
  host keeps at the window's top. Nobody has to say how high that is.
- **Slots.** Every empty slot is outlined.
- **A bar** on every widget: its grip, its name, the page's own buttons,
  and a box "⋯" with "Move…", "Change size…" and "Take off the grid".
- **The tray**, "Off the grid", under the grid. While a widget waits in
  it, it stays in sight at the window's lower edge.
- **"Only names"** hides what the widgets show, so that a long page fits
  into the window. Every gesture works the same there, but the corner's:
  no real sizes are shown.

| What one does                          | What happens                                                                                          |
| -------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| Drop a widget on an empty slot         | It keeps its size, where it was grabbed, or with its corner there. Without room it takes the one slot |
| Drop it on another widget              | The two change places, and sizes if they differ                                                       |
| Drop it on the line between two rows   | It gets a new row there. Its old row goes if nothing else is in it                                    |
| Drop it on an empty area               | It fills the area                                                                                     |
| Drop it on the tray                    | It leaves the grid                                                                                    |
| Drop a widget from the tray on another | It takes that one's place, and that one goes to the tray                                              |
| Pull an edge                           | It takes the slots it covers. A neighbour shrinks to the rectangle it has left, or loses its slot     |
| Pull its corner                        | Its width and its height change: its last column's and its last row's size. It keeps its slots        |
| Pull over empty slots                  | An empty area, and a list of what could go in: a new widget, and the widgets of the page              |
| Press an empty slot or an empty area   | The same list                                                                                         |
| Press "+"                              | A row or a column exactly there                                                                       |
| Press a head                           | Its menu: the size, one more before or after it, and remove                                           |
| Pull the line between two heads        | Two columns share their width anew; a row gets another height                                         |

- "A new widget…" is the list's first line where a widget may be added.
  The engine does not know who may: it is there when the host gives
  `onNewWidget`, and only asks the host for one at that place (ADR-0026,
  "Adding a widget"). It has the focus when the list opens, so Enter twice
  on an empty slot asks for a new widget there.
- A drop never makes a column. The line between two columns lies beside
  every widget's grip and is hit by accident.
- A row or a column cannot be removed while a widget has its only slots
  there. The menu says whose they are.
- An edge takes a slot when it is half way into it, or 64 pixels where
  the slot is large. A slip of a few pixels takes nothing.
- A dragged rectangle stays a rectangle, so no gesture makes a broken
  picture.

### Before it is let go

The preview is the change itself, worked out by the same function
(`outcomes.ts`).

- One sentence at the pointer says what will happen: "swaps places with
  Status run". Whoever moves, shrinks or leaves is marked, with a word.
- The aim is what lies under the pointer now. It is worked out anew when
  the page scrolls or grows. The page scrolls by itself when the pointer
  rests at the window's edge.
- A widget held up to 24 pixels outside the grid means the nearest slot.
  Farther away the sentence says that nothing changes.
- Escape, a click with another button, a window that loses the focus and
  the end of the edit give a gesture up. If somebody else saves the page
  meanwhile, nothing is dropped, and that is said.
- The drag uses pointer events and no library.

### Sizes

A size is chosen in the menu of a head, in words, with what it means for
this page beside it: "2 of 3 parts: twice as wide as column 2".

| In the menu    | Column                               | Row                   |
| -------------- | ------------------------------------ | --------------------- |
| Flexible       | `2fr`                                | `2fr`                 |
| Fixed          | `200px`, `12rem`, `20%`              | `200px`, `12rem`      |
| As its content | `auto`, `min-content`, `max-content` | `auto`                |
| At least       | —                                    | `minmax(120px, auto)` |

A choice applies at once, a number on Enter or when the field is left.
Changing the unit keeps the length. Any other size CSS knows, such as
`minmax(8rem, 1fr)`, is written as text (ADR-0033); the menu shows it and
leaves it alone until one chooses. The gap has its field above the grid.

A size is also pulled: a column's or a row's at the line after its head,
or both in one at the corner of a widget that ends there. That is one
change, so one Undo takes it back. A size keeps its kind.

- **Fixed** stays fixed in its own unit: pixels in steps of 8, `rem` in
  halves, a column's `%` in whole ones. A row's `%` is a part of a height
  that follows from the rows themselves: pulled, it gets pixels. A row
  gets no lower than its content, which would run over the row below it
  for whoever reads the page. In the menu any number can be typed.
- **Flexible columns** share the room of the two anew, and every other
  column keeps its own. Where one of those has a share the text editor
  wrote, `minmax(0, 1fr)`, that stays as it is, and the two get decimals.
  Beside a fixed column that one changes.
- **Flexible rows** have no free height to share: the fullest of them
  says how much one share is. So the pulled row gets the share that makes
  it as tall as the pointer asks for, never less than its content, and
  the page is laid out with it to say how tall it really gets.
- **The only flexible row**, or one beside others with nothing in them,
  has none to be in step with. It becomes "at least", and the words say
  why.
- **As its content** becomes fixed for a column, "at least" for a row.

A pull takes the step nearest to the pointer, and none against its own
direction. Where that changes nothing on the page, nothing is written:
a line that is back at its start leaves the size as it was.

The corner of a widget in the last column cannot follow the pointer
sideways where a column is flexible: the grid is as wide as its place.
The sentence then says that the width is pulled at the line on its left.
Until it is let go, the outline is the box the widget will have, the
heads show the new sizes, and the sentence says them as they are saved
and in pixels: "Column 1: 2 fr, 475 px wide".

### With the keyboard, and with a finger

- Tab goes through the heads, then the empty slots, then the widgets and
  the areas in the order one reads them. Enter or Space on a widget's bar
  picks it up, the arrows take it from place to place, Enter puts it down,
  Escape gives it up. Shift with an arrow changes its size, or draws an
  area from an empty slot on, as far as the grid goes.
- What will happen is read out, in the words the pointer shows, and after
  it who gets narrower or shorter, and who loses its place: "Run 3
  columns wide, 1 row tall. Retry goes off the grid." What has happened
  is read out the same way.
- "Move…" in a widget's box opens a panel with the same steps as
  buttons, for whoever cannot drag or does not know the keys.
- On a phone the page opens as "Only names". A tap on a widget opens the
  panel. A finger drags a widget by its grip alone; everywhere else it
  scrolls the page. Edges are not pulled with a finger: the panel does
  it. The corner is, in "Whole page".
- The heads' menus have every size, for the keyboard and for a finger.

### What a reader downloads

The tools are a part of their own, `src/edit/`, fetched with the first
edit (ADR-0018). `pnpm check:bundle` fails when they get into what every
visitor downloads.

- Until they are there the page stays as it is read, with a line above
  it. If they do not come, the line says so and has "Load again".
- They are drawn over the page and never around it: the widgets stay
  mounted, and keep what they hold and how far they were scrolled. That
  takes a portal, so `react-dom` is a peer of the package.
- `styles.css` has their styles too, and every reader loads it.

### How it is tested

By `css-grid.feature`, by stories that drag in a real browser, and by
unit tests of the arithmetic, the gestures and the keyboard. The
playground's run page (`/demo/runs/:runId`) uses the engine.

### Risks that stand

- A hole is easier to see in a grid than in a row. An empty slot or area
  shows nothing, and a hidden widget keeps its slot.
- It does not adapt to the screen. One picture cannot be right on a desk
  and on a phone.

### Not built

- Pages read from right to left. The mouse takes the first column for the
  leftmost one, so it cannot move a widget there.
- A picture for each screen width, `areasBelow: { "md": [...] }`. The
  template leaves the key free.
- Areas with names of their own and a list that says which widget fills
  which. It could be added on top if a host wants to share skeletons
  between pages.
- "Copy as css-grid" from a page of the engine react-grid-layout. The
  project decided against converting between engines (ADR-0003,
  "Choosing an engine"). This is the one pair that would convert without
  loss. To be looked at again when a page wants to move.

## 4. Options weighed

How does a page say "this widget here, over that many slots", so that
nobody has to type a string?

- Areas with names such as `header`, and each cell names its area.
  Dropped. A cell has an id already; a second name must be invented and
  kept in step.
- The cell's id is its area. Chosen. There is nothing to match and
  nothing to mistype, and a reader sees the page in the JSON. Any other
  form, such as a nested list or an object for each area, would be a
  second grammar to learn.
- Tailwind's grid classes on a row of flex-rows. Not a replacement. Such
  a grid cannot span several rows, and what is needed is a drawing, not
  a string of classes. Both engines stay.

Where is the picture drawn?

- On a drawing of the slots beside the page. Dropped. The drawing does
  not look like the page once columns differ in size.
- With a table above the page, a select for each slot, beside the
  dragging. Dropped. This is how it was built first. It was the only way
  for the keyboard and for sizes, and it cost what a drawing is for: the
  page began below it, an area of six slots took six choices, a widget
  had to be known by its id, and a row came at the end only. What it
  could do is on the page now.
- On the page's own grid, all of it. Chosen. What one draws is what one
  gets.
- A form made from the engine's schema, or a text field for the picture.
  Dropped. No schema knows the page's widget ids, and a text can be
  mistyped. Whoever wants the text has it for the whole page (ADR-0033).

What does a drop on a widget do?

- Refuse it, or push the others aside. Dropped. A hand that lets go over
  a widget expects the two to change places. Pushing makes a layout
  drift.
- Swap. Chosen. The preview answers the worry about surprises.
- A new row, when it is let go on the line between two. Chosen beside
  it. Without it a widget comes between two others only after a row was
  made for it.

What becomes of an area nobody has filled?

- It is gone when the edit ends. Dropped. A skeleton is often drawn
  before its widgets are known.
- It stays, in a key of its own. Chosen. As a mere word in `areas` it
  could not be told from a mistake.
