# ADR-0007: Row window and shared header filters — the infinite table as a virtual list, the header filters on every table

- **Status:** Accepted — built
- **Deciders:** the product owner

## 1. Decision

The infinite table — the one that scrolls without pages — draws only the
rows near the view: twice as many as its box can show. We compute that
window ourselves, without antd's `virtual` table. Filters and sorting in
the column headers are one piece of code for both tables. This record
also holds their other tools, from the column menu to copying cells. All
is built, except what "Not built" lists.

## 2. Problem

**Goal.** A table stays fast and easy to use whether it has fifty rows
or fifty thousand. And both our tables — the one with pages and the one
that scrolls without end — give their users the same tools.

**Context.** Two problems.

1. **Speed.** The endless table added rows to the page as the user
   scrolled, and kept them all. After a few thousand rows the browser
   holds a few thousand table rows, and every filter or sort draws all
   of them again. The page gets slow.
2. **Unequal tables.** The endless table had filters and sorting in its
   column headers. The paged table had not: it could only be filtered
   through a separate filter bar. A page builder had to pick a table by
   its features, not by what suits the data.

Real lists are long and come from a server, so more needs followed. Do
not keep the whole list in memory. Show the user where in the list they
are, and let them jump. Cope with a server that does not say how many
rows there are. And give the table the extras people know from other
products: choosing columns, a toolbar, a title, filters of its own.

**Scope.**

- In: drawing only the rows in view; keeping only a part of a long list
  in memory; a "where am I" indicator; a list whose end is not known;
  filters and sorting in the headers of both tables; choosing, ordering
  and pinning columns; filtering by a range of dates; a toolbar; a title
  and the table's own filters; sideways scrolling; copying cells and
  exporting CSV.
- Not in: a copy of Ant Design's ProTable; a height set per row;
  resizing columns by dragging.

**Acceptance criteria.**

- A list of ten thousand rows scrolls smoothly, by the mouse wheel and
  by jumping. An automated test measures it.
- However long the list, the browser draws a screenful or two of rows
  and keeps a limited part of the list in memory.
- Filtering and sorting from a column header work the same in both
  tables. A filter chosen in a header also shows in the filter bar, and
  the other way round.
- The user sees where they are in the list and jumps to another place,
  even while the total is not known.
- The user shows, hides, reorders and pins columns, and the choice is
  still there after a reload.
- The user selects cells and pastes them into a spreadsheet, and exports
  the loaded rows as a CSV file.

## 3. Details

"Both tables" are `table`, which has pages, and `infinite-table`. The
grid table on AG Grid takes the same settings; ADR-0024 says where it
differs.

### The row window

The table draws twice as many rows as fit the box they scroll in. Two
blank rows, one above and one below, are as tall as all the rows that
are not drawn. The size is counted in box heights, not in rows, so it is
right for any row height. `rowWindow` in `row-window.ts` does the
arithmetic; `useRowWindow` measures.

- The window does not move at every row. It stays while the rows in view
  are inside it with one row to spare (`windowServes`). When it moves,
  its spare rows go ahead, in the direction of the scroll. So the table
  renders about once for each box of scrolling.
- After a jump the direction is not known. The window then has half a
  box above the view.
- The height of a row is the measured average. A cell that wraps makes
  the blank rows a few pixels wrong. The tables are lists of single
  lines, and the error corrects itself.
- The line that ends the list stands after the lower blank row. So the
  table asks for `more` when the real end comes into view.
- The box takes the keyboard's focus and scrolls by keyboard.
- `data-held` says how many rows the widget holds; the page has fewer.
  How many are drawn depends on pixels, so tests count the rows held.

### The header filters

- The ports are `filterIn`, `filterLike`, `filterBetween` and `orderBy`.
  The events are `filter-changed` and `sort-changed`. Both tables share
  them (`table.ts`), and one hook, `useTableHeaders`.
- The setting `headerFilters` turns them on. It is off by default for
  `table` and on for `infinite-table`. It is a setting so that the page
  says it; the table does not guess it from the ports that are bound.
- A column's filter is one of three kinds: `values`, `text` or `dates`.
- `filter-changed` carries the whole choice. A header changes only the
  columns it shows a filter for. A filter on a hidden column, or one set
  elsewhere on the page, is kept.
- A header and a filter bar on the same property show one choice, the
  one in `filterIn`.

### A column's values are a Select that filters as it is picked

A `values` filter opens a box with a list that takes several values, a
search, Reset and Done.

- Every pick filters at once and leaves the box open. That is one
  request for each pick, on a page that loads when a filter changes.
- Reset filters by nothing and leaves the box open. Done only closes it.
- The button that clears a select stands beside the arrow, in every
  select of the widgets. antd puts both on one spot. A hand that went
  for the arrow to close the list hit the clear button and emptied the
  filter.
- In the filter row a column is too narrow for both. There the clear
  button takes the arrow's place while something is chosen, and is
  always in view.

### A date column is filtered by a period

- The header shows a calendar icon. It opens two fields, "Start date"
  and "End date", with Filter and Reset. Either end may stay open. The
  filter row shows the same two fields, and each applies as it is
  picked.
- The period is `{ <property>: [from, to] }` at the port
  `filterBetween`; an open end is `""`. It travels in `filter-changed`
  with the other filters, and the page's reaction stores it as it stores
  them. The table-view loader sends `<into>.filterBetween`; `<into>` is
  the store path the page gives the loader for its data.
- Each end is a date and a time. It is typed as `YYYY-MM-DD HH:mm` and
  kept as ISO text with its offset (`2026-11-03T23:59:00+01:00`). It
  must be typed whole. The end is the moment shown: "to 2026-10-10
  00:00" does not include that day's rows.
- `time: false` gives whole days, kept as `YYYY-MM-DD`. A column's
  `filter` can say it, a filter in the bar, or the page's `filters.<id>`
  for the loader.
- Both forms may meet in one `filterBetween`, because a `date-range`
  widget writes days. The server decides what each means.
- The loader gives this filter to every column whose server `type`
  begins with `date` or `timestamp`. The server takes it away with
  `isFilterable: false` for a column or `enableFilter: false` for the
  table. The page does with `filters: { <id>: false }`, or makes it a
  list with `values` of its own. A server's `filterValues` do not make
  it a list: a list of every timestamp is no filter.
- While `filterBetween` is not bound, a date column has no filter,
  because the period would have no place to live.
- A host's server must accept moments, not only days, for every date
  column that keeps the default. No stored page changes.

### A slice of the list, and where the list stands

**A windowed list** (`windowed: true` on `infinite-table`) keeps only a
part of the server's list in memory: a slice. The scrollbar still spans
the whole list. The optional port `offset` says where the slice begins;
the loader writes it.

The widget asks for rows before the user reaches a place it does not
hold (`sliceRequest` in `row-window.ts`). It emits `window` with
`{ offset, edge }`, and never `more`:

- `after`, when the window has passed three quarters of the rows held:
  the next batch, which is the rows of one request.
- `before`, when the window is in the first quarter and rows lie before
  the slice: the batch before.
- `around`, when the window is not wholly inside the slice, as after a
  jump: a slice around the first row wanted.

Its rules:

- It asks once for a place, never while rows are loading or before the
  page has bound its reactions, and never for the slice it holds. A
  slice that failed is not asked for again until the view moves.
- Nothing is asked ahead for rows the list only passes on its way to a
  position it was told.
- A list that holds fewer rows than six windows (`AHEAD_WINDOWS`) does
  not ask ahead. `after` and `before` would both be due at once, and it
  would ask for ever. It waits until its window leaves the rows held.
- When the window reaches the last row known and the list goes on, it
  always asks for the batch after.

The page's reaction stores the payload at `<into>.wanted` and calls
`table-view/load` with `window: true`. The loader
(`packages/table-view/src/loader.ts`) then:

- adds a batch at the end (`after`) or at the start (`before`), or
  replaces the slice with one that has the wanted row in its middle
  (`around`). A plain number at `wanted` means the slice that begins
  there.
- keeps three batches at most (`KEEP_BATCHES`). A fourth drops the
  farthest. With two, the row that asked for the next batch would stand
  in the first quarter and ask for the dropped one back, for ever.
- does not raise `<into>.loading` for a batch that joins, so no spinner
  covers rows in view. A slice that replaces does raise it.

The page can say itself how early to ask: the setting `fetchAhead`, a
number of rows. At 0, the default, the rules above hold.

- The next batch is asked for when no more than that many rows are left
  beyond the rows drawn. In a list that is not windowed, `more` is
  emitted when the end is no more than that many rows below the box.
- A windowed list asks only in the direction it last moved. With three
  batches kept, it would otherwise ask the dropped batch back for ever.
- Keep it well under the batch size. A batch no larger than this number
  and the rows drawn together is not asked for ahead.

The optional port `position` is the first row in view, counted from 0 in
the whole list.

- While it is bound, a scroll emits `position-changed` with
  `{ position, visible }`, written back by default.
- A position that something else writes scrolls the list. The table's
  own position does not render it again ("Scrolling a long list,
  measured").
- A position told before the rows are measured is kept until they are,
  or until the user scrolls.

`list-position` is a widget of its own: the counterpart of `pagination`
for a list that scrolls. It reads `position`, `total` and, optionally,
`visible` and `hasMore`. It shows "401–425 of 2 000", a percent and a
scale. The percent says how far the last row in view is into the list.

- While the handle is dragged the words follow it and the list does not.
  So a windowed list is asked for one place, not for every place passed.
  Letting go emits `changed` with `{ position }`, written back by
  default.
- It knows no list. Bound to the same paths as a table's `position` and
  `total`, the two follow each other.
- With `mode: "pages"` it shows pages. The setting `pageSize` says how
  long a page is; the optional port `pageSize` wins over it.
- Bound to the path of the rows in view, a page is exactly what is in
  view. Bound to a path that a select writes, the user chooses.
- When the size changes, the list does not move. The pages are counted
  again around the place where it stands. A value that is not a whole
  number from 1 leaves the setting in charge.

**Rows on their way say so.** A jump, a chosen page or a fast scroll can
take a windowed list, the grid table's too, to rows it does not hold.
Each of those places shows a row with the text of the setting
`loadingText` ("Loading…"). It is exactly as tall as a row, so nothing
moves when the rows arrive. An empty text leaves the places blank.

- The text means that the row is not held yet. It does not mean that a
  request is running. After a request that failed it stays until the
  rows are asked for again. The page's own error line says what failed.
- A screen reader is not told these rows. It hears the line under the
  rows, which shows the same text while the first answer is awaited
  (`loadingIndicator: "first"`).
- A list that only grows holds every row above its end, so it has no
  such places.

### A list whose end is not known yet

`total` is the number of rows known to exist. The optional port
`hasMore` (on `infinite-table` and `list-position`, false by default)
says that the list goes on after them.

- The user never reads a number that is not true: "401–425 of 800+", and
  no percent, whatever `showPercent` says.
- Only the server knows whether there is more, so the loader writes
  `hasMore`. No widget guesses it.
- With `countRows: false` the page's view asks the server not to count
  (`totalRecords: false`). A server that sends no count anyway is
  treated the same.

When an answer has no count, the loader learns the end as it goes. If an
earlier answer under the same filters had one, that count stands. An
answer with a count turns `hasMore` off, and only where the store has
one.

- `<into>.total` is the number of the farthest row seen. It does not
  shrink when a windowed list drops batches.
- `<into>.hasMore` is true while the last batch at the end came back
  full. A short or empty batch means the end is found. If the last batch
  happens to be full, the empty one after it tells.
- This is remembered for one set of filters. Other filters start again.
  So does a load that is given neither `more` nor `window`. A sort does
  not.
- Once the end is found it stays found. A full batch from the middle
  does not open it again.

What the widgets do:

- A list that is not windowed emits `more` while the list goes on. Its
  status line reads "200 rows, more to load".
- A windowed list's scrollbar spans the rows known, and grows. Its
  status line reads "800+ rows", then "2000 rows" when the end is found.
- The scale of `list-position` also spans the rows known, and grows. It
  keeps its length while the handle is held. A screen reader hears "row
  401 of at least 800".
- Letting the handle go at the end of the scale takes the list to the
  last row known. The list then asks for the next batch, and the scale
  grows.

`pagination` is not changed: pages without a count need a Next without
page numbers.

### The column menu

A button "Columns" above both tables (the setting `columnMenu`, on by
default) opens the list of columns. Each has a checkbox to show or hide
it, a drag to move it, and three dots with more actions. A checkbox
"Columns" is for all of them, and Reset puts everything back.

- The state is `{ order, hidden, pinned? }`, by property. Empty means
  "as configured", and Reset writes that. A column the state does not
  name stands after those it does. A property the table lost is skipped.
- With the port `columnState` bound, the state lives in the store:
  `columns-changed` writes it back by default. Otherwise it lives in
  local storage, under the setting `columnStateKey` or
  `wirework:columns:<rows path>`. If the browser refuses storage, it
  lasts for the visit.
- With the menu off, what local storage holds is not used. Nobody could
  bring a hidden column back.
- A column with `required: true` cannot be hidden, whatever the state
  says. With the loader, the page sets it as `columns.<id>.required`.
  The menu shows it locked, with the word "Always". It can be moved and
  pinned.
- A pinned column stands at its edge: pinned left first, pinned right
  last.
- The three dots are named in a tip, "More actions" (`moreActionsText`).
  A press opens them: "Pin left", "Pin right", or "Unpin" and the other
  edge. A press anywhere else, a choice or Escape closes them. Resting
  the pointer on them opens nothing. A row's `menu` action (ADR-0031)
  uses the same component, `MoreMenu`.
- The list has sections: pinned left, columns, pinned right. A column
  dragged into a pinned section is pinned; one dragged out is not any
  more.

The rules are in `column-state.ts`, the hook is `useColumnState`.

### A header is dragged

In both tables a column is also moved by dragging its header past
another. The grid table has AG Grid's own drag for this (ADR-0024).
There is no setting.

- The columns swap while the header is held. A column is passed once the
  pointer is 15% of its header's width into it, from the side the drag
  comes from (`SWAP_AT`).
- The column just passed is not passed back until the pointer is 6
  pixels behind the place of the swap (`SWAP_SLACK`). Otherwise a narrow
  column and a wide one would swap back and forth under a hand that
  holds still.
- The pointer may be anywhere over the table, because a hand does not
  keep to the header's line. Outside the table nothing is passed.
- The columns slide to their places in 180 ms. On a system that asks for
  less motion they do not slide.
- While the header is held, the order is only shown. Letting go keeps
  it, as a change in the menu is kept. `columns-changed` is emitted
  once, however many columns were passed. Back at the configured order,
  nothing is kept.
- Escape, or letting go outside the window, puts the columns back. So
  does a change of the columns during the drag.
- A pinned column moves among those pinned to its edge, the others among
  themselves. A drag never pins.
- With `columnMenu: false` no header can be dragged: nobody could reset
  the order. The same holds when two shown columns have one property,
  because the order is kept by property.
- A press on a control in the header, such as a filter's icon, never
  drags the header. Nor does text dragged in its filter's box. A drag
  does not sort.
- What it costs: a column's title can no longer be selected as text with
  the mouse. And it needs a pointer, as the menu's drag does ("Not
  built").

It is the browser's own drag and drop, so no library was added. A header
let go over a text field types nothing into it. The code is
`useHeaderDrag`, `column-state.ts` and `column-slide.ts`.

### The toolbar, its items registered by name

`toolbar` is a list of `{ name, params? }`, shown above both tables
before the "Columns" button. It is empty by default.

- An item is a component the host — the application that uses Wirework —
  registers by name: `createAntdWidgets({ tableToolbar })`, or `toolbar`
  for one table (`createAntdTable`, `createAntdInfiniteTable`).
- It gets `TableToolbarItemProps`: `params`, `loading`, `filtered`,
  `refresh()`, `resetFilters()`, and what a bulk action needs
  (ADR-0031). It gets no store and no `emit`. Everything it does is an
  event of the table, and the page answers it.
- Three are standard. `reset-filters` clears every filter and is
  disabled while there is none. `refresh` emits `refresh`; the page's
  reaction loads the rows. `button` is described by the page (ADR-0031).
- A component registered under a standard name replaces it. A name
  nobody registered is left out, with one warning in the console.
- An item is not a widget. It has no template, no ports and no cell.
- The list is empty by default because `refresh` does nothing without a
  reaction. A button that does nothing is worse than none.

### A title and the table's own filters

- `title` is a heading at the left of the bar above the table.
- `filters` is a list of `{ id, label?, kind?, options? }`. The `id` is
  the row property to filter by; it may be one that no column shows. The
  `kind` is `values` (the default), `text` or `dates`. The optional port
  `filters` holds the same list and wins.
- They stand at the bar's right, before the tools. With
  `toolbarAlign: "left"` filters and tools come right after the title.
  The code is `use-toolbar-filters.ts`.

These filters are not a second state. They read and change the same
choice as the headers, so a bar filter, a header and "Reset Filters"
always agree. A `dates` filter is there only while `filterBetween` is
bound. Values and periods filter at once, a text on Enter or on leaving
the field. When the bar has no room the filters wrap onto a second line;
ADR-0022 proposes a button.

### Sideways scroll from the columns' widths

- A column is as wide as its own `width` in pixels (with the loader, the
  page's `columns.<id>.width`). Without one it is 88 for a column of ids
  and 110 for any other.
- A column of ids is the rows' key (`rowKey`), or a property named like
  one: `id`, `run.id`, `user_id`, `ownerId`.
- The least width of the table is the sum over the columns shown. In a
  narrower box it scrolls sideways. In a wider one the data columns
  share what is left, and the row actions' column keeps its width
  (ADR-0020).
- The rule (`columnWidth`, `tableWidth`) is in the contracts package, so
  every table scrolls at the same width.

### Cells are selected and copied

Both tables, behind the setting `cellSelection`, on by default.

- A press selects a cell, a drag a rectangle. Shift and a click reach
  from the first cell. The small square at the last cell's corner drags
  the rectangle.
- A link or a button in a cell keeps its press. A click on the row still
  emits `row-selected`. The browser's own text selection is off in the
  rows.
- The selection is numbers: rows counted through the whole list, columns
  through those shown. Rows that leave the page take nothing with them.
- A right click opens Copy, Copy with headers and Export as CSV. Outside
  the selection it selects that cell first.
- A link cell with `contextMenu: "browser"` leaves a right click on its
  link to the browser: "Open link in new tab", "Copy link address". The
  room beside the link still opens the table's menu. The menu key and a
  long touch do the same as a right click.
- Copy writes one line for each row, with tabs between the cells, and
  emits `cells-copied` with `{ text, rows, columns, headers }`.
  Ctrl/Cmd+C copies too; Escape lets go. The text comes from the data: a
  tag is its text, a link its whole address. A tab or a line break
  inside a value becomes a space.
- Export saves every row the table holds as CSV, in the columns shown.
  It does not save only the selection, and not rows that only the server
  has. The file is `<exportName>.csv`, or is named after the rows' path.
  It emits `rows-exported` with `{ file, rows, columns }`.

The arithmetic is in `cell-range.ts`, the hook in
`use-cell-selection.ts`, the clipboard and the file in `browser-io.ts`.

Limits:

- A windowed list copies only the rows it holds.
- Dragging does not scroll the list.
- There are no arrow keys, no second rectangle and no fill.
- The export does not guard against a spreadsheet that reads a value
  beginning with `=` as a formula (ADR-0019).

### A row that is its link, and cells that wait for a key

Two settings of every table, both off by default. They say whose a press
on a row is.

`rowLink` names the property of a column whose cell is a link
(`"rowLink": "name"`). The whole row is then that link.

- A plain click anywhere on the row, or Enter or Space on it, emits
  `row-selected` and then `link-clicked`. The payload is the one the
  link itself gives, so one `nav/follow` reaction answers both.
- A click with a key held, or with another button, follows nothing.
- It works when the user has hidden that column.
- A row whose address lacks a value is only selected. If `rowLink` names
  no link column, the console says so once and the rows are only
  selected.

`cellSelectionKey: "modifier"` selects cells only while a key is held:
Command on macOS, Ctrl or the Windows key elsewhere.

- A press with the key is the cells' alone: no `row-selected`, no link.
  A plain press is the row's alone and leaves the selection as it is.
- With `"none"`, the default, a press is both.
- The right-click menu, Ctrl/Cmd+C and Escape do not change.

Together they make a table of links: a click opens the row's page, a
click with the key selects cells. They are two settings because each
works alone. A link inside a cell keeps its own press either way; with a
key held it is the browser's.

One decision for all tables, in `row-click.ts`.

### How it is tested

Each part has a feature file (`infinite-table`, `table-view`,
`table-periods`, `table-columns`, `table-toolbar`, `table-bar`,
`table-width`, `table-copy`, `table-cells`, `list-position`,
`performance`), stories of both tables and unit tests of its arithmetic.
No page of the demo sets `rowLink` or `cellSelectionKey`; the scenarios
turn them on. In a list that is not windowed, `more` with `hasMore` is
covered by unit tests only.

### Not built

- A height for each row, measured and remembered, for lists whose rows
  wrap.
- A pin that the page configures.
- The bar's filters behind a button, with a count of the active ones
  (ADR-0022).
- Moving a column by keyboard. "Move left" and "Move right" behind the
  three dots would do it, and would also serve a single press.

## 4. Options weighed

### The window and the headers

- antd's `virtual` table. Dropped. It owns the box that scrolls, so the
  header that stays, the end line and `more` would be written again
  around it. It needs fixed widths, and how many extra rows it draws is
  not ours to set.
- A window of our own over the table we have. Chosen. It is a little
  arithmetic and two blank rows. Its price is that row heights are
  measured.
- A window counted in rows. Dropped. Box heights fit any row height. The
  price is blank space when a fast scroll goes more than a box.
- Header filters in the infinite table only. Dropped. A paged table
  could then be filtered only through a bar beside it.
- One hook, one set of ports and events for both tables. Chosen.
- Filters in the headers whenever their ports are bound, or a new kind
  of table. Dropped for a setting: the page says it, and each table has
  its own default.

### The slice

- Replace the slice only when the window has left it. Dropped. Every
  plain scroll would show blank rows. Batches join ahead of time
  instead.
- `fetchAhead` as a share of the rows held. Dropped for a number of
  rows. "100 rows before the end" is the same distance with one batch or
  with three.
- The scale inside the table. Dropped. A page may want it elsewhere, or
  not at all.

### A list whose end is not known

- The loader invents a total. Dropped. The user would read "200 of 200"
  and a percent that reaches 100 and falls back, and the table would
  never ask for more.
- A second number, `known`, beside `total`. Dropped. Two ports would
  both mean "how long is the list", and every page would have to choose.
- One number and one flag, `total` and `hasMore`. Chosen. Everything
  that reads `total` already takes it as the end of what it can show.
  Only the question "is there more" needs the flag.
- An estimated total. Dropped. The handle would jump when the guess is
  corrected, and a jump to 80% could land past the end.
- No scale until the end is found. Dropped. The user needs to move along
  what is known.

### The rest

Where a row is on its way:

- One message over the blank part of the box. Dropped. It covers real
  rows when only half the box is blank, and inside antd's table body it
  cannot stay in view.
- Grey bars, or a choice of bars, text and blank. Dropped until a page
  needs it. A component the host registers: too much for one line of
  text.
- The text as a repeated background. Dropped. No test can read it.
- A fixed "Loading…". Dropped. It would be the one word a page cannot
  change.
- A row for each place, with one text that the page may change. Chosen.

The column menu and the toolbar:

- antd's ProTable. Dropped. Its menu reads ProTable's own state. Taking
  it means its requests, its pages and its toolbar too, and building the
  row window again on it.
- A pin that the page configures. Left out. To undo it, the user's own
  pin would need a third value, "not pinned".
- The toolbar as a layout that holds any widget. Dropped. It is heavier,
  and its widgets could not see the table's own state, such as
  "filtered".
- The clear button drawn over the arrow, as antd 5 does. Dropped: still
  one spot for two controls. No clear button at all: dropped, because
  the filters in the bar and in the grid's menu have no Reset of their
  own.
- The three dots open on hover. Dropped. A menu that opens under a
  passing pointer opens when nobody asked. With hover and press
  together, the press closed what the hover had just opened. A press
  opens, and a tip says what the dots are: chosen.
- The browser's own `title` as that tip. Dropped. It comes late and does
  not step aside for the open menu.

Dragging a header:

- A drag-and-drop library. Dropped. The browser does the same without a
  dependency and without our own wrapper around antd's header cells.
- A grip icon in every header. Dropped. A header has little room, and in
  the grid table the whole header drags.
- Pin or unpin by dropping over the pinned edge. Dropped. In the menu
  the sections say what a drop means; over a header nothing does.
- A setting to turn it off. Not added. `columnMenu` already says whether
  the order may change.
- Swap on letting go, with a line where the column would land. Dropped.
  The hand learns where the column goes only by letting go.
- Swap while held, each swap written at once. Dropped. A drag across
  five columns would write the store five times, and Escape would be a
  sixth change.
- Swap while held, kept on letting go. Chosen.
- Swap at the middle of the next column. Dropped. It is stable by
  itself, but feels too late. At 15% without the slack, columns swap
  back at once. Passing only in the direction of travel fails too: a
  hand that trembles travels both ways. 15% with the slack is chosen. If
  that is still too late, the next step is to measure from the edge of
  the header in hand; it is not built.
- The pointer only over the header. Dropped. The column stops following
  when the hand drifts off the line. Anywhere on the page: dropped,
  because a header let go far away would have moved columns on the way.
  Anywhere over the table: chosen.
- A CSS transition for the slide. Dropped. The cells change places, not
  a property that can be eased. The whole table laid out by transforms
  until the drop: dropped, as a second layout beside antd's. The columns
  are reordered at once and each cell slides from where it stood:
  chosen, because the order on the page is always the real one.

A right click on a link:

- What AG Grid does: its Enterprise edition opens its own menu on every
  cell. The browser's comes back with Ctrl or Command held, or where the
  grid is told to show no menu. The Community edition has no menu, so
  our setting works in the grid table too.
- Ctrl and a right click for the browser's menu. Dropped. Nobody finds
  it, and on macOS Ctrl and a click is the right click.
- A setting of the table for all its links. Dropped. Two columns of one
  table may want different things.
- The whole cell left to the browser. Dropped. Beside the link its menu
  has nothing about the link, and the column would lose Copy.
- "Open in new tab" in our own menu. Not built. It would be a poorer
  copy of the browser's.
- The link cell says it, for its link alone. Chosen.

A row as a link:

- A reaction to `row-selected` that navigates. Possible today without a
  setting, but the page writes the address a second time.
- An address pattern of the row's own (`"rowLink": "/runs/{id}"`).
  Dropped. It is the same second copy, in the table.
- The property of a link column. Chosen. The address is written once.
- No `row-selected` when the row is a link. Dropped. A page that
  remembers the row last opened would lose it.
- Command and a click on a row to open a new tab. Not built. A row is
  not a link to the browser, and a widget opens no window. The link in
  the row does.

The key that selects cells:

- Alt. Dropped. Alt and a click saves a link in some browsers.
- The Windows key alone. Dropped. On Windows Ctrl is the habit, and the
  Windows key opens the Start menu. Both are taken. On macOS Ctrl and a
  click is the right click, so it opens the table's menu.
- Always with a key. Dropped. Tables whose rows lead nowhere would lose
  the plain drag for nothing.
- A key only where `rowLink` is set. Dropped. A page whose row click
  opens something by a reaction wants it too.

Filters and copying:

- antd's RangePicker for a period. Dropped. It loses a period with one
  open end.
- Whole days by default. Dropped. Most date columns are timestamps, and
  days cannot tell the morning's runs from the evening's. A day alone as
  an end was tried: antd takes it at once, and the time typed after it
  is lost.
- Filters for text and dates in the separate `filter-bar`. Dropped: two
  more cells and their reactions for each table. As toolbar items: every
  host would write its own control. As ProTable's form: a second way to
  apply, as tall as a form. Two settings on the table: chosen.
- The browser's text selection for copying. Dropped. It cannot take a
  rectangle, copies the text of buttons, and loses rows that leave the
  page. antd selects whole rows only. Another grid would replace both
  tables, and the ones known sell this as a paid feature.

### Scrolling a long list, measured

Measured in Edge with a real mouse wheel on the windowed demo list.
Selecting cells costs nothing that can be measured. Three things did,
and each explains a rule:

- The table rendered again for its own position. So the port `position`
  is listened to and not read as state.
- The window moved at every row, and antd's table renders every row when
  its data shifts. So the window stays while it serves.
- The playground's State panel printed every row held at each position.
  It now prints once, and again only when the store has been quiet for
  250 ms. Layout time for one scroll fell from 580 ms to 62 ms.

Script time for the same scroll fell from 1.75 s to under 1 s in a
production build.

### Ten thousand rows, as a scenario

`performance.feature` scrolls and jumps through 10 000 rows, in a
windowed list and in the grid table. It measures the time between two
frames.

- A scroll fails when fewer than 95% of the frames come within 100 ms,
  or when one takes more than 500 ms. A jump has the second limit only.
  The windowed list stayed well inside: 95% within 50 ms, and the
  longest 117 ms.
- A list never holds more than 600 rows, wherever it stands, and never
  draws more than 60.
- A list that keeps every row was measured too, without a scenario. It
  scrolls as well. What costs is an arrival: 2 500 rows that join
  thousands stop the page for about half a second.
- The limits catch a list that draws all it holds, or a store that grows
  with the list. They do not catch a loss of ten percent.
- Not measured: a production build, a slow machine, rows with many
  columns.
