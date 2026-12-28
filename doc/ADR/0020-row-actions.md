# ADR-0020: Row actions — a renderer the host registers, shown on hover, that emits an event

- **Status:** Accepted — built
- **Deciders:** the product owner

## 1. Decision

Every table has a setting `rowActions`: a list of small buttons for each
row. A page names them; the host, the application that uses Wirework,
registers the component behind each name. They stand in one column at
the start of the row, hidden until the pointer or the keyboard reaches
the row. Using one emits the event `row-action`, and the page decides
what happens. A star, `favorite`, is included. Built; one point is open.

## 2. Problem

**Goal.** A user acts on one row right where the row is: marks it as a
favourite, archives it, pins it. And a customer's team adds row buttons
of their own without us changing the table.

**Context.** Acting on a single row is the commonest thing people do in
a table. A permanent column of buttons takes width from every row, and
is noise on every row but the one the user cares about. And every
application has its own row actions, so we cannot build a setting for
each.

**Scope.**

- In: small buttons on each row, drawn by the application; how they are
  shown and hidden; how one tells the page what happened; a ready-made
  star.
- Not in: an action shown only for some rows. Acting on several selected
  rows, and a menu of actions in a row, are in ADR-0031.

**Acceptance criteria.**

- A row's buttons are hidden until the mouse is over that row or the
  keyboard reaches it.
- A button that is "on" — a filled star — stays in sight all the time.
- Pressing a button tells the page which button, which row and what was
  wanted. The page's configuration decides what happens next.
- Pressing a row's button does not also count as clicking the row.
- A customer's team adds a button of their own under a name, and can
  replace our star with theirs.
- These buttons are not data: they are not in the column chooser, in
  copied cells or in the exported CSV.
- Moving the mouse over rows does not slow the table down.

What the decision rests on:

- A custom cell only shows data. It cannot emit an event or write to the
  store.
- A toolbar item acts only through functions the table hands it.
- A widget's events are fixed in its contract. A reaction to any other
  event is an error when the application starts.
- A reaction can `set` a value or `call` an action. It has no
  conditions.

## 3. Details

### The contract

The setting and the event are the same for every kind of table
(`packages/widget-contracts/src/table.ts`).

- `rowActions` is a list of `{ name, params? }`. It is empty by default,
  so stored pages need no migration (ADR-0017).
- `row-action` carries `{ name, key, row, detail }`: the action's name,
  the row's key, the row, and what the action adds.

The table remembers nothing about a row. Whether a row is a favourite is
the row's own data, and the action the page calls changes it.

The builder's form offers reactions to `row-action`. It does not show
the `rowActions` setting, as it does not show `toolbar`.

### What the host registers

The host gives its components by name:
`createAntdWidgets({ tableRowActions })`, or `rowActions` for one table
(`createAntdTable`, `createAntdInfiniteTable`,
`createAgGridTableWidget`). A component gets `TableRowActionProps`:
`row`, `rowKey`, the page's `params`, and `act(detail?)`.

- `act` emits `row-action` under the component's own name. The component
  gets no `emit` and no store, so it can say this one thing and cannot
  pretend to be another action.
- A component registered under a standard name replaces the standard
  one.
- A name nobody registered is left out, with one warning in the console.

### Where it renders, and when it shows

All actions of a row stand in one column, first in the row
(`use-row-actions.ts`). It is pinned left, so it stays in view when the
table scrolls sideways. Row checkboxes (ADR-0031) stand in the same
column. A screen reader hears its header as "Row actions".

The column is not data. It is not in the column menu, the cell
selection, Copy or the CSV export. It does count in the table's least
width: 28 px for each action.

The column is as narrow as its controls:

- It has no padding at the sides. Each action, and the row's checkbox
  (ADR-0031), has 28 px and stands in the middle of them.
- It keeps this width in a wider table. The data columns share the rest.
- A standard action is 24 px wide, the least a target should be. 28
  leaves room for a host's own icon.
- A wider action, such as words, is cut at the end of its 28 px. It
  never covers the next one.
- While they have row actions, the two antd tables are a CSS container.
  So `cqw` and an unnamed `@container` in a host's cell measure the
  table.

CSS alone shows and hides an action:

- It is hidden by opacity, not removed. The row keeps its height, and
  Tab still reaches the button and makes it appear.
- It shows while the pointer is over the row, or while something in the
  row has the keyboard's focus (`:focus-visible`). With `:focus-within`
  a star clicked with the mouse would stay in view after the pointer
  left.
- It stays in view when its component puts `data-pinned="true"` on its
  root element, as the filled star does.
- On a touch screen, where nothing hovers, every action is in view.

Hover is never React state. That would render the table again on every
move of the mouse, and the infinite table has shown what too much
rendering costs (ADR-0007).

A press on a real `button`, a link or a field in a row does not select
the row. So a component draws its action as one of these.

### The standard actions

The package has three (`STANDARD_ROW_ACTIONS`): `favorite`, and `button`
and `menu`, which a page describes without code (ADR-0031).

`favorite` is a star. It is outlined until the row's property is true,
then filled and always in view. The property is `favorite`, or the one
named in `params.property`. A press calls `act({ active })` with the
state the user asks for.

### The page

```json
"rowActions": [{ "name": "favorite" }],
"on": {
  "row-action": [{ "call": "archive/set-favorite" }]
}
```

- The action it calls reads the key and `detail.active`, asks the
  server, then changes that one row in the store. The list is not loaded
  again.
- If the server refuses, the action fails and is reported like any
  other. The list's own `<into>.error` is not written.
- All actions of one table reach the same reactions. The called action
  tells them apart by `payload.name`. The demo's action accepts
  `favorite` and ignores the rest.
- A row marked while the next rows are loading keeps its mark: the
  loader adds new rows to the ones held now, not to an older copy
  (`packages/table-view/src/loader.ts`).

### Security (ADR-0019)

`row` in the event is what the browser holds, not what the server knows.
An action that changes anything on the server sends the key and lets the
server decide. It never trusts a field of the row. The same rule holds
for `row-selected`. It is written here because `row-action` is made to
cause a write.

### How it is tested

By `row-actions.feature` and the tables' stories `RowActions` and
`CustomRowActions`. The stories `StarColumn`, `RowControlsColumn`,
`WordBeforeStar` and `EveryColumnHidden` measure the widths and the
middles in all three tables. A test reads the computed opacity:
Playwright calls an element with opacity 0 visible.

### For the owner to decide

1. A table with several actions: keep telling them apart in the host's
   action, or let a reaction name the one it is for
   (`{ call, only: { name: "favorite" } }`). The second keeps the choice
   in the page, but changes the engine: ADR-0002 allows exactly two
   verbs and no conditions. It matters the day one page has two actions
   that call different things.

## 4. Options weighed

Where does the star live, and how does its click reach the page?

- A. A custom cell that calls the server itself. Dropped. It needs no
  change, but nobody can see it work: no event in the log, and no
  reaction a page author can read or change. It is a second way for
  things to happen.
- B. Give custom cells `emit`, and make the star a column. Dropped. A
  star is not data. As a column it would be in the column menu, and
  copied and exported as an empty cell. Every component would also have
  to build its own "show on hover".
- C. A list of row actions, registered by name. Chosen. It works as the
  toolbar does: the same registration, the same `{ name, params? }`, the
  same warning. Hover, focus and place are decided once, for all.
- D. A setting `favorite`, and no registry. Dropped. Every application
  has other actions — pin, archive, open in a new tab — and each would
  be one more setting. The star stays as a standard action of C.
- E. Events named by the page (`on: { "favorite": […] }`). Dropped. It
  reads best in the page, but a widget's events would then depend on its
  settings. The schema, validation, the builder's form and the page file
  all count on them being fixed.
