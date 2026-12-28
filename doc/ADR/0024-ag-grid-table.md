# ADR-0024: A table on AG Grid — the same table, another grid, and a filters menu

- **Status:** Accepted — built
- **Deciders:** the product owner

## 1. Decision

The package `@wirework/ag-grid` holds one widget: our infinite table,
drawn by AG Grid's free edition. The code of our own tables decides
everything, and AG Grid only draws the rows. So both tables behave
alike. It has one thing more, a "Filters" menu in which an application
puts filters of its own. The code of the grid is loaded only by pages
that show it. Built.

## 2. Problem

**Goal.** Some customers have standardised on AG Grid, a popular data
grid. They get a Wirework table drawn by AG Grid that behaves exactly
like our other tables — without buying AG Grid's paid edition, and
without us building every table feature a second time.

**Context.** "Does it work with AG Grid?" is one of the first questions
from customers with data-heavy screens. The obvious answer — write a
second table from scratch — would mean building and maintaining every
feature twice, and the two tables would slowly start to behave
differently.

AG Grid's free edition draws rows and columns fast. But what our users
rely on — a right-click menu, selecting cells, copying, choosing
columns, filtering by a list of values — is only in the paid edition.

**Scope.**

- In: our endless table drawn by AG Grid's free edition, with everything
  our tables have: filters in the column headers, the column chooser,
  the right-click menu for cells. Plus one new thing: a "Filters" menu
  where a customer's team adds filters of their own.
- Not in: AG Grid's paid edition; AG Grid's own filters and menus;
  resizing columns by dragging.

**Acceptance criteria.**

- Everything our endless table can do, the AG Grid table can do, and the
  same automated tests pass on both.
- A page switches from one table to the other by changing one word.
- The "Filters" menu offers our standard filters and a customer's own,
  and what is chosen there also shows in the headers and the bar.
- No part of AG Grid's paid edition is installed.
- AG Grid's code is downloaded only on pages that show this table.
- A list of ten thousand rows scrolls smoothly.

What the decision rests on:

- The free edition draws rows and columns fast, pins columns, and takes
  components of ours for cells and headers. The right-click menu, the
  selection of cells, the clipboard, the panel of columns and the filter
  by values are all in `ag-grid-enterprise`.
- Our tables' logic was already apart from antd's `Table`, in hooks and
  pure functions.
- A table never fetches. The server filters and sorts.
- A page's first download has a budget (ADR-0018), and AG Grid is about
  a megabyte.

## 3. Details

### The package and the kit

- `@wirework/ag-grid` needs `ag-grid-community` and `ag-grid-react`,
  never `ag-grid-enterprise`. What the page loads at first is only the
  contract. The grid's code is in `src/grid/` and comes when the table
  is first shown (ADR-0018).
- `@wirework/antd-widgets/table-kit` holds what our antd tables have
  beside antd's own `Table`: the hooks for columns, cells, filters,
  tools and row actions, the arithmetic of the row window, and the parts
  of the bar. Both tables use it.
- The bar, the menus and the filter boxes are antd's. So the package
  needs `antd` and `@wirework/antd-widgets`, and a host, the application
  that uses Wirework, imports both stylesheets.
- `createAgGridTableWidget(options)` makes the widget with the host's
  cells, tools, row actions and filters. `loadAgGridTable` is for a host
  that wraps the loading in something of its own.

### The contract

`grid-table` has the ports, events and settings of `infinite-table`, by
reference, and one setting more: `filtersMenu`. A page changes from one
table to the other by changing the widget's type.

- `filtersMenu` is a list of `{ name, params? }`. Three filters are
  standard, with the same controls as in the bar: `values`, `text` and
  `dates`.
- A host registers its own by name
  (`createAgGridTableWidget({ filters })`, or `defineTableMenuFilter`).
  It gets its `params`, everything that is filtered by, a way to change
  one property's filter, and whether the table keeps periods. It gets no
  `emit` and no store.
- The menu shows the same choice as the headers and the bar. Ports and
  the event `filter-changed` are the same, so a page's reactions do not
  change.
- The button "Filters" shows how many of the menu's filters are in use.
  A filter counts by the property its `params` name (`id`, or
  `properties`). "Reset" in the menu clears only those; "Reset Filters"
  in the bar clears all.
- A standard filter without an `id` shows what is wrong in its place. A
  menu without one known filter is not offered.

### The rows

AG Grid gets one record for each row of the list: the store's row where
there is one, and an empty record for every other place of a windowed
list (ADR-0007). Its scrollbar then spans the whole list.

- The grid never sorts, filters or pages. A click on a header and a
  filter are events, and the server answers them.
- An empty place is one line over the whole width: "Loading…"
  (`loadingText`).
- A record stays the same object as long as its row does. A slice that
  moves changes a few hundred records of thousands.
- Every row is 32 pixels tall, so a row's place is arithmetic. With
  `wrapCells` a row is as tall as its longest cell, and the place is
  read from the grid.
- When to ask for more rows is decided by the kit, as in the antd list.
  Both ask the server at the same rows. Where the list stands is read
  from the grid's interface, never from its elements on the page.

### Headers, cells, menus

- Headers and cells are our own components: the title, the sort mark,
  the filter and its box, the selection of cells and its menu, the
  column menu. Copy and Export work as in the other tables.
- What changes in use, such as the selection, reaches them by React
  context. A changed column definition would make the grid build its
  cells again.
- The four height modes are those of ADR-0021.
- The keyboard: the grid's cells hold the focus. Enter or Space selects
  the row; Enter on a header sorts. A click sorts only on the header
  itself, never in its filter or in a box it opened. Tab goes into a
  cell that holds a control.
- A header that is dragged moves its column. The new order goes where
  the column menu keeps it. Without the column menu no header can be
  dragged, because nobody could reset the order. A column never leaves
  the group it is pinned to.
- Columns are not resized by dragging: nobody would keep the width.
- With `filterRow` the header is 32 pixels taller. A long title wraps,
  unless `oneLineHeaders` cuts it and gives it a tip.

### How it is tested

By `ag-grid*.feature` and `performance.feature`, stories, and unit tests
of the arithmetic. Scenarios with the tag `@scrollbars` run in a browser
whose scrollbars take room, as on Windows.

### Not built

The grid registers all modules of the free edition
(`AllCommunityModule`). They are not picked one by one.

### For the owner to decide

1. Do the antd tables get a filters menu too? ADR-0022 proposes a place
   for each filter; here the menu is a list of registered names.

## 4. Options weighed

- A second implementation of the contract `infinite-table`. Dropped. The
  antd tables have no filters menu, and a setting that a widget ignores
  is a lie in its form.
- A contract of its own that uses the table's. Chosen.
- AG Grid's own filters, sorting and menus. Dropped. The free edition
  has no filter by a list of values, no right-click menu and no
  selection of cells. Its sorting works on the rows in the browser, and
  those are only a part of the server's.
- AG Grid's infinite row model. Dropped. The grid would keep rows of its
  own beside the store's. A row that a reaction changes, such as a
  favourite, would be new in one and old in the other.
- AG Grid's client-side model with empty records. Chosen. Only the store
  holds rows. Ten thousand rows are ten thousand small records, most of
  them unchanged from one moment to the next.
- A copy of our tables' logic in the package. Dropped. Two copies drift
  apart.
- The grid in the first download. Dropped. That is about a megabyte for
  pages that show no grid.

Accepted with it:

- The package is not free of antd. An application without antd would
  write the bar and the menus again, on the kit's hooks.
- The filter boxes are driven in the shape antd's table uses, not one of
  ours.
- The stylesheet, and the search for the cell that was clicked, name
  elements and classes of the grid. The tests do too, in one place
  (`e2e/support/ag-grid.ts`). A new major version may rename them, as
  version 36 did.
- Every change of the rows costs time in proportion to the whole list.
  Ten thousand rows are measured, and they stay within the limits of the
  antd list.
