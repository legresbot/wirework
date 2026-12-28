# @wirework/engine-css-grid

A page as a CSS grid of SLOTS laid out by template areas
(doc/ADR/0013-css-grid.md). `areas` is CSS's own `grid-template-areas`, one
string per row, its tokens the ids of the page's cells and `.` for an empty
slot: the cell's id IS its area, there is no mapping. Peers: `react` and
`react-dom`. No layout library and no drag library: the browser lays the
slots out, the engine only says which cell takes which.

```ts
import { cssGridEngine } from "@wirework/engine-css-grid";
import "@wirework/engine-css-grid/styles.css";
layoutEngines.register(cssGridEngine); // page templates use engine: "css-grid"
```

A template is `{ engine: "css-grid", areas, emptyAreas?, columns?, rows?, gap?, cells }`:

```json
{
  "engine": "css-grid",
  "columns": ["1fr", "1fr", "12rem"],
  "areas": ["label-run-name label-run-name button-back", "status-run empty-1 empty-1"],
  "emptyAreas": ["empty-1"],
  "cells": [{ "id": "label-run-name", "widget": "antd-label", "model": "widgets.run.name", "template": "default" }]
}
```

`columns` and `rows` are one track size each (`1fr`, `12rem`, `200px`,
`auto`, `min-content`, `minmax(8rem, 1fr)`); absent, every column is `1fr`
and every row `auto`. `emptyAreas` names the areas that wait for a widget,
`empty-1`, `empty-2`, and so on; a page without one has no such key. A cell
named nowhere is auto-placed after the grid.

## Operations

- `appendCell` fills the empty area drawn last; without one the cell gets a
  row of its own across every column (two for a `"tall"` cell, a card).
- `removeCell` empties the cell's slots and drops the rows it had to itself.
- `placeCell` puts a cell that was removed back where it was, with its rows.
- A change is `{ kind: "areas", areas, columns?, rows?, emptyAreas? }`, the
  whole picture after a gesture with what changed along, or
  `{ kind: "tracks", columns?, rows?, gap? }`.
- `validate` names an area that is not a rectangle (the browser drops the
  whole picture then, so the renderer leaves it unset and the page auto-flows
  with the warning above it), a token that is neither a cell nor an empty
  area, a cell with no slot, rows of unequal length, tracks that do not match
  the grid and a size that is not CSS.

## Laying a page out

A page is laid out on its own grid. The tools (`src/edit/`) are a chunk of
their own, asked for when a page is first edited; until they are there, or if
they do not come, the page stays as it is read, with a line above it.

- Every column and row has a head (`css-grid-head-column`,
  `css-grid-head-row`, `data-index`). A press opens its menu
  (`css-grid-head-menu`): the size in words with a number and a unit, one more
  before or after it, remove. The line between two heads is pulled for the
  same. Between two heads stands a "+" (`css-grid-add-column`,
  `css-grid-add-row`, `data-line`).
- Every widget has a bar (`css-grid-handle`) with its grip, its name, the
  page's own buttons and a box "⋯", four edges and a corner
  (`css-grid-resize`, `data-edge` `n` / `e` / `s` / `w` / `se`).
- Dropped on an empty slot (`css-grid-ghost`, `data-row`, `data-column`) a
  widget goes there, on another widget the two SWAP, on the line between two
  rows it gets a row of its own. A widget resized takes the slots it is pulled
  over: a neighbour with a rectangle left shrinks, one left with no slot waits
  in the TRAY (`css-grid-tray`, `data-count`, the warning
  `css-grid-unassigned`). Nothing is refused.
- Pulled over empty slots, an area is drawn (`css-grid-area`). It stays until
  a widget is dropped in or chosen from its list (`css-grid-list`).
- What will happen is said at the pointer (`css-grid-says`) and marked on
  whoever it touches (`css-grid-mark`) before it does. Escape gives it up.
- The same with the keyboard, and with a finger: a widget is picked up on its
  bar, or with "Move…" in its box, and a panel (`css-grid-panel`) has every
  step as a button. What will happen and what has happened is read out
  (`css-grid-said`), with whoever gives way.
- "Only names" (`css-grid-look-names`) hides what the widgets show, so that
  the whole page fits into the window. A phone begins with it.

## For hosts and tests

The pure picture functions are exported: `tokensOf`, `areasOf`, `spanOf`,
`spanText`, `isRectangle`, `isDrawable`, `columnCount`, `placed`, `swapped`,
`dropped`, `claimed`, `resizedSpan`, `cleared`, `unplaced`, `withSlot`,
`grownTo`, `withoutRow`, `withoutColumn`, `pictureProblems`, `isTrackSize`,
`trackParts`.
