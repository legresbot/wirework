# ADR-0031: Row selection and bulk actions — rows ticked with checkboxes, and buttons a page describes

- **Status:** Accepted — built
- **Deciders:** the product owner

## 1. Decision

Every kind of table shows checkboxes on its rows when the page says
`rowSelection: "multiple"`. The keys selected stand at a store path the
page binds. An action on all of them is a tool of the table's bar, an
action on one row an icon in the row. A page describes both in JSON as a
standard `button`. A press is one event, and the page's reaction calls
the action that does the work. Built.

## 2. Problem

**Goal.** A person ticks several rows of a table and does one thing to all
of them; or presses a small button in one row to do one thing to that
row. A page author — a person or an AI agent — adds either by editing the
page's JSON.

**Context.** A table could say which row was clicked, and a row could
carry a star. There was no way to choose several rows, and nothing in the
bar could act on a row at all: a tool could only reload the list or clear
its filters. A new action in a row needed a component written, registered
and named, which is too much for "add an Approve button", and out of
reach for somebody who only edits the page.

**Scope.**

- In: checkboxes on the rows and in the header; the selection as the
  page's own data; a button in the bar that acts on the rows selected; a
  button in a row; both described in the page's JSON; the application's own
  tools given the selection.
- Not in: selecting every row of a list the browser does not hold (the
  header's checkbox takes the rows held); choosing exactly one row with a
  radio button; an action deciding by itself what it may do — the server
  decides (ADR-0012, ADR-0019).

**Acceptance criteria.**

- A table told to select rows shows a checkbox on every row and one in
  its header: all, some or none of the rows it holds.
- Shift takes every row between two presses. Space presses a checkbox.
- The page can read what is selected anywhere, change it, and clear it.
- The bar says how many rows are selected, with a way to select none.
- A button in the bar that acts on the selection cannot be pressed while
  nothing is selected, and can ask a question first that says how many
  rows it is about.
- A button in a row acts on that row, and can ask first.
- A checkbox or a button never opens the row.
- Adding, removing or changing any of this is an edit of the page's JSON.
- All of it works the same on the three table kinds.

## 3. Details

### Rows selected with checkboxes

The setting `rowSelection` is `none` (the default) or `multiple`. It
belongs to every table kind (`tableSettings`): the antd table, the
infinite table and the grid table.

**Where the checkbox stands.** In the column of the row actions
(ADR-0020), before the actions, and always in view. So a table has one
column of controls, also when its rows have no action. It is not data:
it is not in the column menu, the cell selection, Copy or the export.
The checkbox counts in the table's least width with 28 px, like an
action.

**The header's checkbox** is for the rows the table holds: what an
infinite list has loaded, or the slice of a windowed list. It never
means "every row on the server".

- It is ticked when all rows held are selected, and half ticked when
  some are.
- A press selects every row held, or lets them go when all are selected.
- It is disabled when the table holds no row.

**Shift.** A press with Shift gives every row from the last one pressed
to this one the state it gives this row. The header's checkbox and Clear
make the table forget the row last pressed. It is not used while nothing
is selected either: the page may have cleared the selection after acting
on it, and a range must never begin at a row that was just acted on.

**What is selected is the page's state.** The `selectedKeys` port is a
store path with the rows' keys, in the order they were selected.

- Every change emits `row-selection-changed` with `{ keys, rows }`: all
  the keys, and those of their rows the table holds. By default the keys
  are written back (`writesBack`).
- Writing the path ticks the boxes.
- A press that changes nothing, such as Clear with nothing selected,
  emits nothing.
- A key stays selected while its row is not held: a windowed list moved
  on, a filter hides it, the row was deleted. The table never drops what
  the page did not. The page clears what it acted on.
- With the port unbound the table keeps the keys itself. The events
  still carry them, but nothing outside can read or clear them: after a
  bulk Delete the keys of the deleted rows stay selected. A page that
  acts on the selection binds the port. Unbound is for a table somebody
  is still wiring.

**What the bar says.** After the title stand "N selected" and Clear.
When the table holds no row for some of the keys, it says how many: "5
selected (3 not shown)". The words are a `status` that is always there,
empty while nothing is selected. So a screen reader hears the first row
ticked. And a table that selects rows always has its bar, so the first
tick moves nothing.

**A selected row is tinted**, by CSS alone.

**A checkbox never opens the row.** It is a control inside a cell, and
`row-selected` means the row was opened. A click that a popup outside
the row brings up, such as OK in a question, is not the row's click
either.

### A bulk action is a tool of the bar

A **bulk action** is one for all selected rows. A toolbar item is handed
`refresh` and `resetFilters`, and three things more:

- `selection`: `{ keys, rows }`, both empty when nothing is selected.
- `act(detail?)`: emits the table's event `toolbar-action` with
  `{ name, detail, keys, rows }`. That is the item's name, what it says
  of itself, and the selection. ADR-0029 asked for this `act`.
- `clearSelection()`.

So there is no second list of actions, no second registry and no second
extension point.

**The page decides what a press means:**
`on: { "toolbar-action": [{ "call": "<the page's action>" }] }`.
Reactions have no conditions (ADR-0002), so every tool of the table
reaches the same list. The action tells them apart by `payload.name` and
`payload.detail`.

- An action is told keys. It tells its server the keys and loads the
  list again. It never trusts a row the browser holds.
- **A button protects nothing.** `toolbar` and `rowActions` are settings,
  and a person's own view may hold any setting (ADR-0019): somebody can
  give themselves a button with any `id`, and the page's reaction routes it
  to the page's action like any other. So a button left out for a role
  hides it and decides nothing: the action reads its payload as data — the
  demo's parse it with a schema and act only on what they know — and the
  server refuses what the session may not do (ADR-0012).

### The standard `button`

The page describes one action, in one of two places. `toolbar` holds the
tools of the bar, `rowActions` those of a row.

| Where                              | `params`                                                         | Emits                                                                   |
| ---------------------------------- | ---------------------------------------------------------------- | ----------------------------------------------------------------------- |
| `toolbar: [{ name: "button" }]`    | `id`, `label`, `icon?`, `danger?`, `confirm?`, `needsSelection?` | `toolbar-action` with `name: "button"`, `detail: { id }`, the selection |
| `rowActions: [{ name: "button" }]` | `id`, `label`, `icon?`, `danger?`, `confirm?`, `pinned?`         | `row-action` with `name: "button"`, `detail: { id }`, the row           |

- `id` says in the event which button was pressed. It is in kebab-case.
- `icon` is one of twelve names in the contract (`ACTION_ICONS`): check,
  close, delete, edit, reload, download, send, play, stop, copy, eye,
  flag. Each implementation draws them its own way. If it lacks one, it
  does not compile.
- `confirm` is a question asked first (antd's Popconfirm). The event is
  emitted on OK. In the bar, `{count}` in it is the number of rows
  selected. It is a number alone, so the question must fit any number:
  "Delete the selected invoices ({count})?".
- `needsSelection: true` makes a button of the bar a bulk action. It is
  disabled while no row is selected, and its tip then says "Select rows
  first".
- In a row the button is only its icon. The label is its name and its
  tip. Without an `icon` it has a standard one. It shows under the
  pointer like every row action, and always with `pinned: true`. It also
  stays while its question is open, because the pointer leaves the row
  to answer.

**The params are checked with the page.** The contract has a schema for
each (`toolbarButtonSchema`, `rowButtonSchema`). Every entry named
`button` in the two lists is held to it where a page is checked: at
boot, at Import, in a builder.

- A button without an `id`, with an icon nobody draws or with a misspelt
  key is a problem of the table, with its place (`toolbar.1.params.id`).
  It is never silently missing, and the author learns it before the page
  is used.
- The button reads its params once more where it renders. That gives the
  defaults (`danger`, `pinned`, `needsSelection`), because the check
  validates and changes nothing. It also covers a table mounted outside
  any page check: there the console says once what is wrong.
- The params of a name of the host's own are checked by its component.
- A person's own view that holds a button described wrongly shows that
  table as a problem for that person, as any other wrong setting in a
  view does. The builder's form does not offer the two lists, so this
  comes only from a view edited by hand or imported.

**What follows for the host.** The host, the application that uses
Wirework, replaces the standard button by registering its own item under
`button`. It draws the button its own way, but takes the same params,
because the contract fixes them. The same holds for a row's `menu`. A
host with a row action of its own called `menu` must rename it.

**What follows for stored pages.** The params are part of the stored
format. If an icon's name is dropped or a param is renamed, stored
tables turn into problems. So such a change needs a migration step
(ADR-0017).

### The standard `menu`: a row's three dots

A row has room for one or two icons. Its other actions go behind three
dots:

```json
"rowActions": [
  {
    "name": "menu",
    "params": { "items": [{ "id": "remove", "label": "Delete…", "danger": true }] }
  }
]
```

An item takes what a row's button takes, without `pinned`. Two items of
one menu may not share an `id`. The menu itself may have a `label` and
`pinned`.

- `label` is the tip of the dots while the pointer is over them, and
  their name for a screen reader. It is "More actions" unless the page
  says otherwise (`MORE_ACTIONS`).
- A press on the dots opens the menu. Another press closes it, as do a
  press outside, a choice and Escape. A pointer that rests on the dots
  opens nothing.
- A chosen item emits `row-action` with `name: "menu"`, `detail: { id }`
  and the row. If the item has a `confirm`, the question is asked first,
  at the dots. Cancel, or a press elsewhere, does nothing.
- The dots show under the pointer like every row action, and always with
  `pinned: true`. They also stay while their menu or question is open.
- The params have a schema (`rowMenuSchema`) and are checked with the
  page, like those of a button (`paramsChecked`).
- The menu takes 28 px of the column, however many items it holds.

The same component draws the three dots in a line of the column menu
(ADR-0007): `MoreMenu`, with `useMoreMenu`. A row's menu adds
`useRowMenu`, which reads the params and asks the question. The package
exports `MoreMenu` and `MenuAction`.

### Where it is

- `packages/widget-contracts/src/table.ts`: the setting, the port, the
  events, the schemas and the standard names (`TOOLBAR_ITEMS`,
  `ROW_ACTIONS`). All three table kinds take them from there.
- `packages/antd-widgets/src/`: `row-selection.ts` has the arithmetic,
  without React. The hooks are `use-row-selection.ts`,
  `use-action-button.ts` and `use-more-menu.ts`. The table kit exports
  `useRowSelection` and `RowSelectionView`, and the grid table uses the
  same hook and the same cell.
- The page `/demo/selection`, "Row selection" in the menu: invoices with
  bulk actions, buttons in a row, three dots, and a tool of the host's
  own (`selection-remind`) that uses `selection` and `act`. Its two
  actions, `selection/act-on-selected` and `selection/act-on-row`, take
  the rows they changed out of the selection.
- The tests: `e2e/features/row-selection.feature`,
  `row-selection.test.ts` in both packages, `table-buttons.test.ts` for
  the checked params, and stories of all three tables.

### Not built

- "Select all N rows on the server". A page that needs it adds a button
  to the bar and an action of its own.
- A selection of exactly one row, with radio buttons.
- A check at boot of the names in the two lists. A name nobody
  registered is found when the table renders (ADR-0029, "table extras
  checked at boot"). The params of the standard names are checked.
- A tool that shows only while rows are selected. A bulk action is
  always in the bar, disabled.

## 4. Options weighed

**Where the selection lives.** At a store path, because the page must
read and clear it. Inside the table only while the port is unbound: a
table that works before it is wired is worth having in the builder.

**What a bulk action is.**

- A new list `selectionActions`, with its own registry and extension
  point. Dropped.
- A toolbar item given the selection and `act`. Chosen: one list, one
  registry, and the `act` ADR-0029 already asked for.

**How an action is added without code.**

- Only registered components. Dropped. Each action would need code.
- Reactions with conditions. Dropped. That changes the engine for every
  widget.
- A `button` the page describes. Chosen. An author's most common request
  becomes JSON.

**How the event names a button.** `name: "button"` with
`detail: { id }`, not the button's own id as `name`. So `name` stays the
name a thing is registered under, as for every other item.

**Where the checkbox stands.** In the column of the row actions, not in
a column of its own and not through antd's `rowSelection`. The three
table kinds share that cell already, so the checkbox is one component,
and no library's own selection is used.

**What the header's checkbox selects.** The rows held, not every row on
the server and not only the rows rendered. The rows held are the only
ones whose keys the table knows.

**A selected key whose row is not held.** Kept, not dropped. A windowed
list lets rows go all the time, and what is selected is the page's to
clear.

**A bulk action with nothing selected.** Disabled, not hidden. The bar
does not move when a row is ticked, and people can see that the action
exists.

**More actions than a row has room for.**

- A wider column, or buttons that fold into dots by width. Dropped.
- A `menu` entry the page lists. Chosen. The page says which actions are
  worth an icon, and the table knows the column's width before it
  renders.

**How a row's three dots open.** At a press, with a tip under the
pointer. A menu must not open under a pointer that only passes over the
row.
