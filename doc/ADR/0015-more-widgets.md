# ADR-0015: More widgets on Ant Design — which to build next

- **Status:** Accepted — built (the repeater still to be designed)
- **Deciders:** the product owner

## 1. Decision

Ant Design has about sixty components. Eight of them become widgets:
`number`, `date`, `date-range`, `descriptions`, `result`, `dialog`,
`steps` and `timeline`. Two become settings: `input.rows` for a long
text and `button.confirm` for a question before a click counts. The
others wait until a page needs one. All ten are built. The repeater, a
layout for each record of a list, still needs a design of its own.

## 2. Problem

**Goal.** A page builder makes a complete "details of one record" page
and a complete form without asking a developer for a missing widget. We
build next the widgets real pages lack — not everything the UI library
has.

**Context.** Ant Design, the UI library we draw with, has about sixty
components. Turning one into a widget is routine work. But every widget
must then be kept working for years, so building all sixty would be a
large cost with no page that needs them. Our own demo pages showed what
was really missing: we were faking a fact sheet, a progress line and a
history out of plain text labels.

**Scope.**

- In: choosing which components become widgets or settings now; proving
  each on a demo page.
- Not in: the others, until a real page needs one; a block repeated for
  each record of a list — that needs a design of its own.

**Acceptance criteria.**

- A "details of one record" page is built from widgets alone: a fact
  sheet, the steps of a process, a history of events, a result message
  with one button, a dialog that asks before something is done.
- A form takes a number, a date, a range of dates and a long text.
- A dangerous button can ask "Are you sure?" first.
- Every new widget has automated tests and is used on a demo page.
- A date is saved as text a server understands; how it is shown is a
  setting.
- What we chose not to build is listed, with the reason.

Most of antd's components are not widgets:

- Building blocks (Flex, Space, Grid, Layout, Splitter, Icon, Tooltip,
  Popover). A layout engine or a setting does their work.
- Messages that are called and not placed (message, notification,
  Modal.confirm).
- The frame around the pages (Anchor, Affix, FloatButton, ConfigProvider,
  App, Tour, Watermark). It is the host's, the application that uses
  Wirework. Two parts of it are widgets the host can show itself: a menu
  (ADR-0025) and breadcrumbs (ADR-0035).
- Wrappers (Badge, Spin, Skeleton). A container or a setting does.

## 3. Details

### Eight kinds

Each has a contract in `packages/widget-contracts/src/<kind>.ts`, with
all its ports, events and settings (ADR-0004), an antd component, and a
place on a demo page.

- `number` holds a number or `null`. `null` is "empty", because 0 and
  "nothing" are different answers to a form.
- `date` holds text, `"2026-11-09"`, or a date and time with its offset
  when `withTime` is on. `""` is nothing. What is stored never changes
  with `format`, which says how it is shown.
- `date-range` holds two such texts, `[from, to]`. It has no ready
  choices: "Last 7 days" is a button with a `set`.
- `descriptions` shows one record as a fact sheet: one row of a table as
  fields. Its `items` are the table's columns without filter and
  sorting, and the host's own cells work in both
  (`createAntdDescriptions({ cells })`).
- `result` shows an outcome, with one button if wanted. It stands under
  a condition like any widget and knows nothing of requests.
  `not-found`, `forbidden` and `failed` are antd's pictures for 404, 403
  and 500, named by what they mean.
- `dialog` holds a layout (ADR-0009) and shows it as a drawer or a
  modal, by the setting `as`. It is one kind, because ports, events and
  content are the same. Its port `open` says whether it is open. A
  button opens it with a `set`; closing it writes the port back. While a
  page is edited it is shown open and in its place on the page, because
  a window over the page has no place in a grid. The setting `inline`
  does the same for previews.
- `steps` (Steps): `current` — a number or a step's key; `failed`;
  `changed { current }` when `clickable`, writes back;
  `items: [{ key, label, description? }]`, `direction`, `small`,
  `clickable`; list named by the label, `aria-current` on the step. The
  items are a setting only, so the builder names them as it names tabs.
  A port for them waits for a page that needs one. `failed` is a port,
  because the server's state decides.
- `timeline` shows a history. Its entries are data at a port; each has a
  text and may have a time, a title and a colour by meaning.

A date is always text, never a `Date`: the store, the page file and the
event log are JSON. The server decides what a date means. The widget
stores what the user picked and calculates no time zones.

### Two settings

- `input.rows`: above one, the field is a text area with that many rows.
  Everything else about the field stays.
- `button.confirm`: a question asked on the click. `clicked` is emitted
  only on OK.

### A date range filters a table

The table-view loader sends `<into>.filterBetween` to the server;
`<into>` is where the page keeps the table's data. A `date-range` bound
to `<into>.filterBetween.<column>` filters the table. The page adds only
"back to page 1, ask again". An empty range is not sent.

### What is skipped, and why

- `segmented`: `radio-group` with `buttons` is the same.
- `time`: a `date` with a time is the same.
- `autocomplete`, `cascader`, `tree-select`, `transfer`, `mentions`,
  `color-picker`, `tree`, `calendar`: each a few hours of work, each
  waiting for a page that needs it.
- `upload`: a file is not JSON. It needs a design of its own, with the
  host's address for uploads and the server's receipt in the store.
- `list`, a card for each record: the repeater.
- `badge`: a count on a tab, as a setting of `tabs`. `tooltip`: a
  setting `hint` on any widget. `avatar`: a kind of cell. `image`:
  cheap, but no page asks for it.
- `dropdown`: a row of buttons shows the choices. It comes back when a
  page has more actions than room.
- `spin`, `skeleton`: a port `busy` on `card` would do.
- `message`, `notification`, `modal.confirm`: these are called, not
  placed on a page. They belong to how the engine tells of actions and
  requests that failed.

### How it is tested

By `run-page.feature` and `more-widgets.feature`, and each kind's shared
stories. A test types a date and presses Enter. A click in a calendar is
the least stable step a test can have.

### Not built

- The repeater: a layout repeated for the rows at a port, with each
  copy's paths limited to its record. It would work as the containers do
  (ADR-0009). Nothing built depends on it.
- When a page asks: `upload`, `image`, `dropdown` and the other skipped
  fields.
- Together with the messages about failed actions and requests: `hint`
  on every widget, a count on a tab, `busy` on `card`.

## 4. Options weighed

- Everything antd has. Dropped. A list of sixty widgets makes the
  builder worse, half of them are building blocks, and each must be kept
  working. A kind is made when a page needs it.
- Fields first: `number`, `date`, `date-range`. Chosen. A text field of
  the type `number` emits text, so it does not do.
- Widgets for what pages faked with labels: `descriptions`, `result`,
  `steps`, `timeline`. Chosen, with `dialog`. The run page needs them.
- A setting instead of a kind. Chosen wherever the ports stay the same:
  a long text, a confirmation, a time.
- The repeater. Not in this set. A cell is not made from data; a layout
  for each record is a design of its own.
- One "field" widget with a `type`. Dropped. One kind for each thing
  keeps each file readable in half a minute.
