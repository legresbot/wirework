# ADR-0013: CSS grid — a page laid out by template areas, every widget an area of its own

- **Status:** Accepted — built
- **Deciders:** the product owner

## 1. Decision

A layout engine, `css-grid`, draws a page as a grid of slots. The layout
is a picture made of the widgets' ids, in the form CSS itself uses. The
person who builds the page draws it by dragging widgets on the grid. A
small table is the second way, and sizes are typed. No move is refused:
two widgets change places, and one that loses its slot waits under the
grid. Built. A second picture for narrow screens is not.

## 2. Problem

**Goal.** Some pages have a fixed skeleton: a header across the top, a
side column, a main part, a footer. The person building the page draws
that skeleton with the mouse, and the saved page reads like the same
picture.

**Context.** Our drag-and-resize grids let you put a tile anywhere, but
they have no skeleton. Our row layout has rows, but nothing that spans
several rows and columns. CSS has a feature for exactly this — named
areas of a grid. Written by hand it is fragile: one wrong word and the
browser ignores the whole picture without a message.

**Scope.**

- In: a new layout engine on that CSS feature; drawing the layout by
  dragging; a small table as a second way to fill it in; typing the
  sizes of rows and columns.
- Not in: another picture for narrow screens; converting a page from
  another layout engine.

**Acceptance criteria.**

- A widget is dragged into a slot of the grid, and stretched over
  several slots by its corner or an edge.
- Before the mouse is released, the user sees what will happen.
- No move is refused. A widget dropped onto another swaps places with
  it. A widget that loses its place is not deleted: it waits in a tray
  under the grid, with a warning, until it is placed again.
- A layout the browser would ignore (an area that is not a rectangle) is
  pointed out in the builder and on the page, and the page still shows.
- The sizes of rows and columns are typed as a number with a unit.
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

The engine is the package `@wirework/engine-css-grid`. Nothing in the
core was changed for it. Choose it for a page with a skeleton; choose
flex-rows (ADR-0010) for rows that wrap and grow.

### The template

```json
{
  "engine": "css-grid",
  "columns": ["1fr", "1fr", "12rem"],
  "areas": ["title title title", "counter counter ."],
  "cells": [
    { "id": "title", "widget": "antd-label", "model": "widgets.demo.title", "template": "default" },
    { "id": "counter", "widget": "antd-counter", "model": "widgets.demo.counter", "template": "default" }
  ]
}
```

- `areas` is CSS's `grid-template-areas`: a string for each row, a word
  for each slot. A word is a cell's id, and `.` is an empty slot. So a
  cell's id is its area, and a cell says nothing else about its place.
- `columns` gives the number and the size of the columns. Without it the
  longest row gives the number, and each column is `1fr`. `rows` are
  `auto` when they are not given. `gap` is the space between slots.
- An id must be a word CSS accepts: no space, no digit at the start.
- A cell whose id is not in the picture has no slot. On the page it
  stands after the grid. While editing it waits in the tray.
- A widget hidden by its condition keeps its slot (ADR-0008).

### The operations

- A widget that is added gets a new row across all columns; a card gets
  two. So adding makes a stack, which the author then arranges.
- A widget that is removed leaves empty slots. A row that is then empty
  goes too. Other holes stay: they are the author's picture.
- Every change is one of two kinds: the whole picture (`areas`), or the
  sizes (`tracks`). When the grid grows or shrinks, the sizes go with
  the picture, so one drop is one change.

The functions are in `operations.ts`, the arithmetic of the picture in
`areas.ts`.

### Validation

`validate` warns about:

- an area that is not a rectangle;
- a word that is no cell;
- a cell without a slot;
- rows of different length, or a number of `columns` that does not fit;
- a size CSS does not know.

CSS ignores a whole picture when one area is wrong, and says nothing. So
the page uses the picture only while all of it can be drawn. A broken
one is shown as a plain flow of widgets with the warning above it. It
does not disappear.

### Drag and drop

The user drags on the page's own grid, at its real sizes. No drop is
refused. Before the mouse is released, the grid shows the result, and
only the widgets named in it will move.

- While editing, every slot is drawn, with one more row and one more
  column of "+" slots. Every widget has a bar to drag it by. Its Edit
  and Remove buttons never start a drag.
- Dropped on a free slot, a widget keeps its size: first where it was
  grabbed, then with its corner at that slot. If neither place is free,
  it takes the one slot.
- Dropped on another widget, the two change places, whatever their
  sizes.
- Dropped on a "+" slot, it adds a row or a column. A widget is never
  pushed past the edge otherwise. Dragging never removes a row or a
  column; the form does.
- Pulled at an edge or the corner, a widget takes the slots it covers. A
  neighbour that still has a rectangle shrinks. One that has an L or
  nothing left loses its slot.
- A widget without a slot waits in the tray under the grid, with a
  warning. It is dragged back from there. On a free slot it takes that
  slot. On a widget it takes that widget's place, and the other goes to
  the tray. A widget dropped on the tray leaves the grid.
- During a drag the widget stays, faded. An outline shows where it would
  go. The other widget says "swaps places" or "loses its slot".
- Let go in a gap or just outside the grid, it goes to the nearest slot.
  Let go farther away, nothing changes.

A dragged rectangle stays a rectangle, so dragging cannot make a broken
picture. The drag uses pointer events and no library
(`useCssGridDrag.ts`).

### The typed form

Above the grid stands a form. It is the way for the keyboard, and the
only way to set a size.

- For each slot a select with "empty" and the page's widgets. Nothing
  else can be chosen. Only here can an area become something else than a
  rectangle; its slots are then marked, with the reason.
- "+ row", "+ column" and "−". "−" cannot be pressed while a widget has
  its only slots there, and says so.
- For each column, each row and the gap a number and a unit (`fr`, `px`,
  `rem`, `%`), or `auto`, `min-content`, `max-content`. A size the
  browser cannot read cannot be typed. A field applies on Enter or when
  it is left.
- `minmax()` and `repeat()` can be written in the JSON only. The field
  then shows them as text.

### How it is tested

By `css-grid.feature`, where every drag is also done with the table, and
by unit tests of the picture's arithmetic. The playground's run page
(`/demo/runs/:runId`) uses the engine.

### Risks that stand

- A hole is easier to see in a grid than in a row. An empty slot shows
  nothing, and a hidden widget keeps its slot.
- It does not adapt to the screen. One picture cannot be right on a desk
  and on a phone.
- The table of slots suits a skeleton of about a dozen. A page with
  forty slots wants another engine.

### Not built

- A picture for each screen width, `areasBelow: { "md": [...] }`. The
  template leaves the key free.
- Areas with names of their own and a list that says which widget fills
  which. It could be added on top if a host wants to share skeletons
  between pages.
- A place in the builder for an engine's own form (`LayoutEngine.form`),
  if a third engine wants one.
- The widget's type beside its id in the select.
- "Copy as css-grid" from a page of the engine react-grid-layout. The
  project decided against converting between engines (ADR-0003,
  "Choosing an engine"). This is the one pair that would convert without
  loss. To be looked at again when a page wants to move.

## 4. Options weighed

How does a page say "this widget here, over that many slots", so that
nobody has to type a string?

- Areas with names such as `header`, and each cell names its area.
  Dropped. A cell has an id already; a second name must be invented and
  kept in step. A skeleton without widgets is the work of a page view
  (ADR-0006).
- The cell's id is its area. Chosen. There is nothing to match and
  nothing to mistype, and a reader sees the page in the JSON. Any other
  form, such as a nested list or an object for each area, would be a
  second grammar to learn.
- Tailwind's grid classes on a row of flex-rows. Not a replacement. Such
  a grid cannot span several rows, and what is needed is a form, not a
  string of classes. Both engines stay.
- Dragging on a drawing of the slots beside the page. Dropped. The
  drawing does not look like the page once columns differ in size.
- Dragging on the page's own grid. Chosen. It cannot say a size, so
  sizes are typed.
- A form made from the engine's schema. Dropped here. It would do for
  sizes, but no schema knows the page's widget ids, so the picture would
  be a JSON field.
- A text field for the picture. Dropped for selects. A select cannot be
  mistyped.
- Refuse a drop on a widget, or push the others aside. Dropped. A hand
  that lets go over a widget expects the two to change places, and a
  corner that stops at a neighbour is hard to understand. Pushing makes
  a layout drift. The preview, in which only the named widgets move,
  answers the worry about surprises.
