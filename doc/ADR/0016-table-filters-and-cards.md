# ADR-0016: In-table filters and rows as cards — a filter row under the headers, and a table that becomes cards on a narrow screen

- **Status:** Accepted — partly built (the filter row; the cards not)
- **Deciders:** the product owner

## 1. Decision

Two needs of the tables are met by settings, without a new widget. The
filter row (`filterRow`, off by default) puts a filter under the title
of each column, always in view. It is built. Rows as cards (`cards`,
`cardsBelow`) are not: when the table gets narrow, each row becomes a
card. No page of the demo turns the filter row on.

## 2. Problem

**Goal.** A table makes clear what it is showing, and can be read on a
phone. The user sees which filters are on without opening anything. On a
narrow screen the user reads records, not a thin slice of a wide table.

**Context.** A filter you cannot see is the classic cause of "where is
my data?": the user filtered an hour ago, the filter sits in a closed
drop-down, and they have forgotten it. And on a phone a table with six
columns needs sideways scrolling that nobody does.

**Scope.** Two things, both as settings of the tables we have — no new
widget:

1. **Filters you can see** — a small filter control under each column's
   title, always in sight.
2. **Rows as cards** — on a narrow screen, or always if the page says
   so, each row becomes a card of labelled fields. It still behaves as a
   row: a click selects it, links work, more rows load at the end.

Not in: a separate "card list" widget; a button for the user to switch
between table and cards; a second place where filter choices are kept.

**Acceptance criteria.**

- With the setting on, each column that can be filtered shows its filter
  under its title: a search box for text, a list for fixed values.
- The filters under the titles, those in the header drop-downs and the
  filter bar always show the same choice. Changing one changes the
  others.
- When the table gets narrower than the width the page sets, its rows
  turn into cards; wider again, they are a table. It is the table's own
  width that counts, not the browser window's.
- A card shows the same data as the row, formatted the same way.
- A page that turns neither setting on looks exactly as before.

The tables already filter and sort in their headers (ADR-0007). So the
filters exist. What a reader cannot see is which of them are on.

## 3. Details

### The filter row

`filterRow` is a setting of every table.

- Each column that can be filtered shows its filter under its title: a
  list of values, a text field, or two dates (ADR-0007).
- It shows and changes the same choice as the filters in the headers and
  as the filter bar, and emits the same event, `filter-changed`. A value
  picked in one shows in all.
- A text applies on Enter or when the field is left. Its clear button
  applies "no text".
- A click or a key in a filter never reaches the header around it, so it
  never sorts. Sorting stays with the setting `headerFilters`; a page
  may turn both on.
- Each filter is named after its column, "Filter Name", for a screen
  reader and for tests.
- A page should show its filters in one way only. Which one, its author
  chooses. In the demo a filter shows only when its icon in the header
  is pressed, so no demo page has the row.

The code is in `use-table-headers.ts`, the test is the story
`FilterRow`.

### Rows as cards

Not built. The two settings are added together with the cards: a setting
that does nothing would stand in the builder's form.

- `cards` is `auto` (the default), `always` or `never`. `always` is for
  a list that should never be a grid, `never` for a table that must stay
  dense.
- `cardsBelow`, 560 pixels by default: with `auto` the rows become cards
  when the table itself, not the window, is narrower.
- A card is a small antd `Card` with a labelled field for each column in
  view, the same fields `descriptions` shows (ADR-0015). So a status is
  the same tag, and a custom cell the same control.
- A card behaves as its row: a click selects it, a link follows, Enter
  selects. Ports, events and loading more do not change.
- Above the cards stand the filters, when `filterRow` or `headerFilters`
  is on, because cards have no headers. Beside them stands a select for
  sorting. It is built last.
- The infinite table keeps its scroll box and its row window (ADR-0007).
  The window measures the height of what it draws, so it simply gets
  taller rows and fewer of them.
- In the demo both tables would be `auto`, and one short list `always`.

Later: a button with which a user chooses cards or table for themselves,
and the repeater (ADR-0015), which would take the same rows and cells.

### Open points

- The preview in the builder's palette is 200 pixels wide. With `auto`
  every table's preview becomes cards. Either the previews say `never`,
  or the preview shows the look on a phone.
- The first example answer of the server's table API
  (`doc/tableApi/4-data-first-response.json`) has no `totalRecords`.
  Does the server always count when it is asked to? The infinite table
  works without a count (ADR-0007). Pages do not: `pagination` has
  nothing to count.

## 4. Options weighed

Filters:

- The filters in the headers alone. They stay, but do not answer the
  need: what is chosen is hidden in a closed list.
- A row of filters, as a setting. Chosen. Ports and event stay the same.
  antd's table has no such row, so the filter stands inside the header's
  cell. A second header row made from antd's summary row would break
  with the next version.
- The filter bar alone. It stays as a widget the page may place. Bar,
  row and headers together would show the filters three times.
- The title itself as a text field. Dropped. It is crowded, and a click
  could mean sorting or typing.

Cards:

- CSS only. Dropped. antd's table measures its own cells, the row window
  measures real rows, and a label made by CSS cannot be a component.
- A second way to draw, in the same widget. Chosen. The table already
  has what a card needs, so filters, pages and loading more keep
  working.
- A widget `card-list`. Dropped. That is the repeater, a design of its
  own. The cards share their rows and fields with it, so that there will
  never be two card lists.

When the cards show:

- By the window's width. Dropped. A table in a narrow cell of a wide
  page must become cards too.
- By the table's own width. Chosen. A number of pixels is understood by
  everybody; names for sizes are not.
- By a button the user presses. After the cards. It is the user's taste,
  and a user's own settings for a widget can already be stored.

The filter row came first, because "why is the list so short?" is a
question users really ask. One risk stands for the cards: the infinite
table's row height changes when the first card is measured, so "load
more" as cards is the test most likely to be unstable.
