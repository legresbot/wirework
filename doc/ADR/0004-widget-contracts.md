# ADR-0004: Widget contracts — declarations without components

- **Status:** Accepted — built
- **Deciders:** the product owner

## 1. Decision

A widget is described apart from the code that draws it. The description
is its contract: the data it reads, the events it emits, its settings.
It is written once. A design system adds a name and a component, and is
refused when its ports or events differ from the contract. A page names
the implementation, for example `antd-button`. All is built for the
standard widgets; a page that names only the kind, "a button", is not.

## 2. Problem

**Goal.** A customer has their own design system: their own buttons,
tables and colours. They can use it with Wirework and keep everything
else — the pages already built, the builder, the tests.

**Context.** A widget is really two things:

1. a description — what data it needs, what it reports, which settings
   it has;
2. the code that draws it.

Pages, the builder and the tests only care about the description. If the
two are glued together, supporting a second design system means writing
and testing every widget again. Over time the two versions start to
behave differently, and nobody notices.

**Scope.**

- In: describing a widget without its drawing code (a "contract");
  several drawings sharing one contract; checking that a drawing really
  follows its contract.
- Not in: a page saying only "a button" and the application choosing
  which drawing to use.

**Acceptance criteria.**

- A kind of widget ("button", "table") is described once.
- A second design system adds only drawing code; it describes nothing
  again.
- A drawing that does not match its contract — a missing input, an extra
  event — is refused when the application starts, with a message that
  says what differs.
- The builder's form for a widget is the same whichever design system
  draws it.
- One set of tests per kind runs against every drawing of it.
- A customer's team describes new kinds of their own in the same way.

## 3. Details

### Shape

`defineContract({ kind, description, io, events, settings })` makes a
contract (`packages/schema/src/contracts/widget-contract.ts`). The
schema of the whole view model is built from it, so it cannot drift from
the declaration. A contract is data, with no component.

A widget that shows and changes one value names the port it changes, and
the engine writes the value back by default (ADR-0002, "Default
write-back"). A page then only binds the port.

A contract may say what a builder asks for first, `asksFirst: { settings,
inputs, events }`: the one or two of its own names that make the widget
useful, such as a button's label and `clicked`. It is for people who add a
widget (ADR-0026, "Adding a widget") and changes nothing about a page. A
name the contract does not have is refused by the compiler and at
registration. What a widget cannot work without is asked for anyway.

### Implementing

`implementContract(contract, { type, component })` in `@wirework/react`
makes a widget: `type` is the name of this implementation, such as
`antd-button`. Ports, events and settings come from the contract. The
component gets typed properties, `ContractProps`.

- To move a page to another design system, change `widget` in its cells,
  in the users' own copies too. Templates, reactions and settings stay
  valid.
- The widget registry gets the contracts
  (`createRegistry({ contracts })`). It refuses a widget whose kind is
  not registered, or whose ports or events differ from the contract, and
  says what differs.
- A broken contract is refused when it is registered, not when the first
  widget uses it. Contracts and widgets follow the same rules (ADR-0001,
  ADR-0002).

### Standard kinds (`@wirework/widget-contracts`)

Each kind has a file of its own under `packages/widget-contracts/src`
that says every port, event and setting. `doc/ai/catalog.json` lists
them all.

- To show: `label`, `tag`, `progress`, `alert`, `statistic`, `divider`,
  `result`, `timeline`, `descriptions`.
- To act and to enter: `button`, `input`, `number`, `select`,
  `multi-select`, `radio-group`, `checkbox`, `switch`, `slider`, `rate`,
  `date`, `date-range`, `steps`, `pagination`, `list-position`,
  `refresher`, `filter-bar`.
- Tables: `table`, `infinite-table` (ADR-0007, ADR-0021). The table on
  AG Grid is a kind of its own package (ADR-0024).
- To hold other widgets: `card`, `tabs`, `collapse`, `dialog`
  (ADR-0009).
- `menu` stands outside the pages (ADR-0025).

Rules they share:

- A colour is a meaning (`tone`: `success`, `danger`), never a raw
  colour. The design system chooses the colour.
- An empty number is `null`, never 0.
- A date is text (`YYYY-MM-DD`, or ISO with its offset when it has a
  time), never a `Date`. The store, the page file and a user's changes
  are JSON, and the server decides what a day means. `format` changes
  what is shown, not what is stored.
- A list of options comes from a setting, or from a port, which wins. A
  chosen value that is no longer offered is still shown. Removing it is
  the work of whoever changed the options.
- `result` shows an outcome and `refresher` counts time. Neither knows
  about requests. The refresher skips its turn while the page is hidden
  or a load is running.
- A pagination emits `page` and `pageSize`. Only the page number is
  written back by default. The size needs a reaction in the
  configuration.

Rules for the tables:

- What a column's `filter` offers, and whether it can be sorted, is
  data. A loader takes it from the server's description.
- A cell is one of the contract's kinds: text, tag, link or `custom`
  (`table-cell.ts`). The host registers a custom cell by name, without a
  change of the contract: `createAntdTable({ cells })`,
  `createAntdDescriptions({ cells })`. How far a table described by a
  server can be customized is in `packages/table-view/src/index.ts`.
- A cell never touches the store. It may use the browser, such as the
  clipboard.
- A click is decided in one place. A click on a link is `link-clicked`,
  never `row-selected`. A button or a field in a cell keeps its click
  and never selects the row.

The names of the ready rules for a text field belong to the contract,
because every builder must offer the same. What a rule does is code of
each design system, and the shared stories check it.

### Application-defined kinds

An application makes kinds of its own with the same two functions and
registers both when it starts. The playground has one, `status-badge`
(`apps/playground/src/common/widgets/status-badge/`).

### Conformance (Storybook)

`@wirework/antd-widgets/stories` holds a set of stories with checks for
each standard contract, such as `buttonConformance`. "Implements the
contract" means that these stories pass with your component.

- They look for what a user or a screen reader finds: a role, a name, an
  error. They never look for an implementation's test ids.
- The first story of each file is a playground made from the declaration
  (`playground(definition)`): a control for every setting and for the
  data at every port.
- Every story runs as a test in the browser, as part of
  `pnpm test:unit`.
- One gap: the sets are in the antd package. Another design system must
  depend on it to use them. They belong beside the contracts.

### Not contracts

`echo`, `counter` and `crash` are for demos and tests and stay plain
widgets (`defineWidget`). A kind becomes a contract when a second
implementation or a real user of it needs one.

### Not built

A cell that names a kind, while the host says which implementation draws
it. It waits for a second real implementation.

## 4. Options weighed

- One definition for a widget, description and component together. Kept
  only for widgets that no second implementation needs. Otherwise a
  second one repeats ports, events and settings, and nothing checks that
  they agree.
- The description alone, implemented by name. Chosen. It is written
  once, and the registry checks each implementation. The price: a page
  names the implementation, so a change of design system changes its
  cells.
- Cells that name the kind. Not built. A change of design system would
  cost nothing; it waits for a second real implementation.
