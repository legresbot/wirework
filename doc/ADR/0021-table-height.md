# ADR-0021: Table height — a cap, a fixed height, or the room down to the bottom of the screen

- **Status:** Accepted — built for the infinite table (the plain table
  not)
- **Deciders:** the product owner

## 1. Decision

One setting of the infinite table, `heightMode`, says what its `height`
means. `max`, the default: at most this tall. `fixed`: exactly this
tall. `fill`: down to the bottom of the window. `fill-cell`: as tall as
the place the layout gives it. All four are built. The paged table has
no such setting; it is as tall as its rows.

## 2. Problem

**Goal.** A long list uses the screen it has. The table reaches exactly
to the bottom of the screen and scrolls inside itself. The user sees as
many rows as fit, and the page never gets a second scroll bar.

**Context.** Many applications are built inside a frame that is exactly
one screen tall: a menu at the left, a header at the top, the content in
the rest. In such a frame a table with a fixed height in pixels is wrong
on almost every screen. On a big monitor it is too short and wastes
space. On a laptop it is too tall: the page scrolls AND the table
scrolls — two scroll bars.

**Scope.**

- In: a page saying what its table's height means: "at most this",
  "exactly this", "down to the bottom of the screen", or "as tall as the
  room the layout gives it".
- Not in: the paged table, which is simply as tall as its rows; some
  rarer layout combinations, listed under "Not built".

**Acceptance criteria.**

- A page chooses one of the four meanings for its table's height.
- A table set to reach the bottom of the screen does so on any screen
  size, leaving the gap the page says, and follows when the window is
  resized.
- It never gets shorter than a minimum the page sets.
- A taller table shows more rows and still loads its next rows in time.
- A page that sets nothing behaves as before.

What the decision rests on:

- The infinite table had one number, `height` (400 pixels by default,
  100 at least): the most the rows' box may take. Nothing tied it to the
  screen.
- The box already follows its own size. In a taller box more rows are
  drawn, and the next ones are asked for in time.
- What stands above the box changes its height: the filters in the bar
  wrap when it is narrow.
- In a grid or a docking layout the layout decides how tall a cell is.
  In flex rows and css-grid a cell is mostly as tall as its content. A
  page itself has no height; the document scrolls.

## 3. Details

### One setting, four values

- `max`: the rows' box is as tall as its rows, and at most `height`.
- `fixed`: it is exactly `height`. Under a short list it is blank, with
  the status line directly below the last row.
- `fill`: it reaches from where it starts to the bottom of the window,
  less `bottomGap`. `height` is the least it may be.
- `fill-cell`: it takes what its layout cell leaves under the table's
  bar. `height` is the least it may be.

`max` is the default, so no stored page changes and none needs a
migration (ADR-0017). The table on AG Grid has the same setting
(ADR-0024).

### `fill`

The height is measured, in `useFillHeight` and `fill-height.ts`.

- It is the window's height less the place where the box starts, less
  `bottomGap`. It is never less than `height`: in a very short window
  the table stays usable and the page scrolls.
- How far the page is scrolled does not matter to it.
- `bottomGap` (16 pixels by default) is the room for what stands under
  the table. The page says it. It is not guessed, because what stands
  under a widget depends on the layout engine.
- The box always reaches the bottom, for a short list too. So what is
  under the table does not move when a filter leaves three rows.
- It is measured again when the window or what stands around the table
  changes its size, at most once in a frame. Before the first
  measurement the box is `height` tall.
- `position-changed` is also emitted after a change of size. So "rows in
  view" stays right in a taller box.

### `fill-cell`

This is CSS alone. The bar comes first, and the rows' box takes the rest
of the cell. If the bar needs a second line, the box gets shorter by
itself. In a cell without a height the box is `height` tall.

A cell has a height in react-grid-layout and gridstack, always; in
css-grid, in a row with a size of its own; and in flex rows as follows.

- The page must have a height. That is the host's part, the application
  that uses Wirework: in a frame one screen tall it gives the page
  element (`.ww-page`) `height: 100%`.
- A row whose classes let it grow (`flex-1`, `flex-auto`, `grow`) takes
  what the other rows leave (`growsTall` in `classes.ts`). Its cells are
  no taller than the row.
- So a page with `"classes": "flex-1"` on the table's row and
  `fill-cell` on the table ends where the screen ends, whatever stands
  above and below. It needs no `bottomGap`.

On a page as tall as its content none of this can be seen.

### Which one to use

- `fill-cell` where the layout decides the height: a dashboard grid, or
  a host whose pages are one screen tall.
- `fill` where nothing above the table has a height, and only the table
  should reach the bottom of the window.

### Limits

- `fill` expects the table to be the last tall thing on the page. Of two
  such tables, one under the other, the second is pushed below the
  screen. Nothing prevents it.
- `fill` measures the window. In a part of the host's page that scrolls
  by itself and is shorter than the window, the table gets too tall. To
  measure that part instead would be the next step if a host needs it.

### How it is tested

By `table-height.feature`, for `fill` and `fill-cell`, and by unit tests
of the arithmetic. No scenario covers a bar that wraps onto a second
line. In the demo the Infinite List page uses `fill`.

### Not built

- The paged table, if a page needs it. It has no box that scrolls. It
  would need the infinite table's box and fixed header, or antd's
  `scroll.y`, where the header's height is subtracted by hand. It would
  get the same setting.
- A css-grid page that passes its height to rows of the size `fr`.
- `fill-cell` inside a card or a tab: not tried.

### For the owner to decide

1. A short list in `fill`: does the box still reach the bottom, as now,
   or shrink to its rows?
2. `bottomGap`: does the page say it, as now, or is it measured from
   what stands under the table? That is less to configure, and wrong in
   a grid layout.

## 4. Options weighed

- Leave it to the host's CSS, `calc(100vh - …)`. Dropped. A page's
  author cannot do it in the builder. The number is counted by hand for
  each table and is wrong the day a filter wraps.
- `height` as a text for CSS. Dropped. It is the same number, now stored
  in every page. And free CSS in a stored page is what ADR-0019 asks not
  to add without a reason.
- Measure down to the bottom of the window. Chosen as `fill`. Nothing is
  counted by hand, and the layout engine does not matter. The price is a
  measurement that must be kept fresh.
- Fill the layout's cell. Chosen as `fill-cell`. It needs no
  measurement, but works only where the cell has a height. Host, page
  and engine must each pass it down.
- A fixed height only. Kept as `fixed`. It answers half of the need.

It is one setting with four values, because three switches could
contradict each other.
