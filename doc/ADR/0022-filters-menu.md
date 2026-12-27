# ADR-0022: The table's filters behind a button — where they go when the bar has no room

- **Status:** Proposed — not built
- **Deciders:** the product owner

## 1. Decision

Proposed, not built. A table's own filters that find no room in its bar
go behind a button "Filters". It stands beside "Columns", which stays as
it is. Each filter says where it belongs: `place: "bar"` or `"menu"`.
The button shows how many of its filters are in use. Labels that show
what is chosen would be a second step. Four points wait for the owner.

## 2. Problem

**Goal.** A table has as many filters as its data needs without its top
bar becoming a mess. The filters people use every day stay in sight. The
others are one click away. And the table always shows how many filters
are on.

**Context.** A table can show filters of its own in the bar above it
(ADR-0007). Real tables have more filters than fit there. The bar then
wraps onto a second and a third line, and those lines take room from the
rows — the very thing the user came to see.

**Scope.**

- In: a place for the filters that do not fit — a "Filters" button
  beside the "Columns" button the tables have; a way for the table to
  show how many of them are in use.
- Not in: any change to the "Columns" button; a new way of keeping
  filter choices — the filters behave exactly as they do today.

**Acceptance criteria.**

- For each of a table's filters the page says whether it is shown in the
  bar or behind the "Filters" button.
- The button shows a number: how many of its filters are in use. The
  user does not have to open it to know.
- A filter behind the button works exactly as one in the bar, and "Reset
  Filters" clears it too.
- The "Columns" button is unchanged.
- A table with no filter behind the button does not show the button.

What the decision rests on:

- The bar holds the title at the left, and at the right the table's
  filters, its tools and "Columns". A filter is about 10 rem wide, a
  period twice that. When they do not fit, the filters wrap and the bar
  grows.
- "Columns" is how a user wants to see the table. It is kept in the
  browser, or at a port.
- What a filter says is data of the page. It is in the store, goes to
  the server, and "Reset Filters" clears it. The bar, the headers and
  the filter row show the same choice.
- When a filter is out of view, only "Reset Filters" shows that
  something is filtered at all.

## 3. Details

The table on AG Grid already has a filters menu of its own (ADR-0024).
This record is about the antd tables.

### The rule

- A filter gets `place`, `bar` by default. So no stored page changes and
  none needs a migration.
- The filters with `menu` stand in a box that the button opens. The
  button is there only when a filter belongs in it. It is no setting of
  its own.
- The button says "Filters", or "Filters · 2" when two of them are in
  use.
- In the box each filter has its label above it. It is the same control
  as in the bar and applies in the same way: values and periods at once,
  a text on Enter or when the field is left.
- "Reset" in the box clears the filters in the box. "Reset Filters" in
  the bar still clears all.
- It is one choice with all other filters: the same ports, the same
  event `filter-changed`. A page's reactions do not change.

### How it would be tested

By a story with two filters in the bar and two in the menu, and by
scenarios on a table of the demo. The first thing to try is a period:
its calendar opens from inside the box. The filters in the headers do
the same, so it should work.

### Phases

1. `place`, the button with its number, the box.
2. Labels for what is chosen, for every filter of the table.

### Fallback

If there may be only one button: a box with two tabs, one for filters
and one for columns. Not one long box with both. Each keeps its own
Reset and its own height.

### For the owner to decide

1. Two buttons, "Filters" and "Columns" (proposed), or one with two
   tabs.
2. A place for each filter (proposed), or one switch for all. That is
   simpler, but then the filter used every time is behind a click too.
3. The filters in the box apply at once, as in the bar (proposed), or
   after an "Apply" button. That means fewer requests when several are
   set, one more click, and a second way to apply a filter.
4. Are the labels of phase 2 wanted, and before or after phase 1?

## 4. Options weighed

- A button "Filters" beside "Columns". Proposed. Two jobs stay apart:
  which rows I see, and how the table looks. A filter behind a button is
  out of sight, so the number is needed. Without it a list is short for
  no visible reason.
- One button "Menu" for both. Not proposed. Filters are used often,
  reach the server and belong to the page. Columns are set rarely and
  stay in the browser. Their Resets mean different things, and "Menu"
  names neither.
- A place for each filter. Proposed, with the first. The author keeps
  the one or two that people use every time in view.
- What does not fit goes behind the button by itself. Dropped. There is
  nothing to configure, but a filter is in another place on every
  screen. That is hard to teach, to document and to test, and the bar
  must be measured again and again.
- Labels for what is chosen. Phase 2. They answer "why is the list so
  short?" for every filter, those in the headers too. They cost a line
  of height while something is chosen.
- A drawer at the side. Waits for a page with more filters than a box
  can hold. It is much for one or two, and it covers the table.

Accepted with it: two Resets on one table mean different things. The one
in the box says what it clears.
