# ADR-0002: Widget events — typed signals widgets emit

- **Status:** Accepted — built
- **Deciders:** the product owner

## 1. Decision

A widget reads the store and reports everything else as an event. It
names its events and says what data each carries. The engine checks
every event and says which widget sent it. What an event does is written
in the page: a reaction either writes a value (`set`) or runs a named
action of the application (`call`). A reaction never computes. All is
built, except a rule for text fields that comes from code.

## 2. Problem

**Goal.** When a user clicks a button, types in a field or picks a row,
the page does something. WHAT it does is decided by the person who
builds the page — not by the programmer who wrote the widget. One button
widget can then be used on fifty pages and do a different thing on each.

**Context.** Widgets could already read data (ADR-0001). But a widget
had no way to say "the user just did something": "a row was clicked",
"the filters were applied", "refresh, please". Two problems follow:

- The builder cannot show what a widget is able to report, so a page
  builder cannot connect anything to it.
- The only other way is to write the behaviour inside the widget's code.
  Then every new behaviour needs a programmer and a release, and nobody
  reading a page's configuration can see what a click really does.

**Scope.**

- In: how a widget reports that something happened; how a page says what
  to do about it; how data gets changed.
- Not in: the business logic itself, such as "load the runs from the
  server" (ADR-0005); showing and hiding widgets (ADR-0008).

**Acceptance criteria.**

- The builder lists what each widget can report (its events), with a
  description and the data that comes with each.
- For each event the page's configuration says what happens: "write this
  value there" or "run this named action". Nothing more complicated.
- If a widget reports something with wrong data, the application says so
  and does not act on it.
- A new control works as soon as it is placed: a text field writes what
  was typed back to its data with no set-up.
- If a page refers to an event or an action that does not exist, the
  application says which widget is wrong when it starts.

## 3. Details

Diagrams: `doc/events-and-reactions.drawio`. The first shows the way
from a click to the store, the second how the reactions to one event
run.

### The rule

- A change of state is an event and a reaction that writes the store. A
  wish that happens once ("refresh, please") is an event only.
- A reaction never transforms. `from` picks a field, `value` is fixed,
  `with` is fixed. What needs logic is an action: code of the host, the
  application that uses Wirework, under a name.
- If another widget must show it, it is state. If somebody must react to
  it once, it is an event.
- A widget that emits too often is wrong itself. The bus does not slow
  it down.

### Contract

A widget declares its events beside its ports (ADR-0001), with names in
kebab-case. A widget without events says so (`NO_EVENTS`). An event has:

- `payload`: a validator for the data it carries. It runs at every emit.
- `primary`: the field with the main value.
- `writesBack`: the port whose value the event changes ("Default
  write-back").
- `required`: the event carries state and has no default, so the page
  must react to it.

The types follow from the declaration: emitting an event the widget did
not declare does not compile
(`packages/schema/src/contracts/events.ts`).

### Bus

Events travel on a bus, `createEventBus()` in `@wirework/events`. Each
says the widget's type, the event, the data, and where it came from: the
page and the cell, because one type may stand on a page twice.

- It is synchronous. A listener that throws does not stop the others.
- It keeps nothing and repeats nothing. What must be remembered is
  state, and state belongs in the store.
- More than 32 events, each emitted inside the one before, stop with an
  `EventLoopError`. This one error does reach the widget that began. A
  loop that goes through the store and a new render is not seen.
- A host may use a bus of its own, for example one that records in
  tests.

### Emitting

A widget gets an `emit` of its own (`createEmitter`, `useCellEmitter`).
It refuses an event the widget did not declare and data that does not
fit, and adds the page and the cell itself. So a widget cannot pretend
to be another one.

A refusal throws (`WidgetEventError`), because it is a fault of the
widget. A widget emits from what the user does, never while an effect
runs: React runs effects twice in development.

### Who reacts — three layers

1. Code of the host, for behaviour nobody configures. It listens with
   `useWidgetEvent` and a filter; `eventFilter(definition, name, cell?)`
   gives the data its type.
2. Reactions in the view model, for what a page decides.
3. Actions of the host, called by a reaction, for everything that is not
   a write to the store: load the runs, open a dialog (ADR-0005).

### Reactions

A reaction stands in the view model under `on`:

```json
"on": { "row-selected": [{ "set": "pagination.selected", "from": "key" }] }
```

- `{ set, from?, value? }` writes `value` if there is one, else the
  payload's field `from`, else the whole payload. `from` and `value`
  together are an error.
- `{ call, with? }` runs an action with fixed arguments. A name nobody
  registered is logged, not thrown.
- A reaction belongs to one cell: it hears that cell's events only. It
  is bound while the page is shown (`bindReactions`, `useReactions`).
- Reactions are not a workflow engine and are not to become one.

### Timing

- The reactions to one event run in the order they are written.
- `set` runs inside the emit. A text field needs its new value at once,
  or the cursor jumps.
- An action that takes time is awaited before the next reaction starts.
- A failure is logged and ends that chain. The page goes on.
- When the same event comes again, the chain still running for the one
  before is stopped. So an older answer cannot be written last.
- When the page closes, running chains are stopped the same way: the
  rest never starts, and the action's `signal` is aborted.

### Default write-back

A widget that shows and changes one value (a text field, a checkbox, a
select, the pagination, the counter) stores that value without a line in
the page. The contract says so: `writesBack` names the port.

- The default reaction is a `set` to the path the port is bound to, from
  the `primary` field. Without a primary field it writes the whole
  payload.
- It runs first. A `call` that loads a table again then finds the new
  value in the store.
- The engine adds it when it reads a template (`withDefaultReactions`).
  So the page, the check at the start and the editor all see the same
  list. Code that binds a view model itself must call the function
  itself.
- If the page writes the same reaction itself, that one runs, once,
  where it stands.
- A port that is not bound gives no default.
- `writesBack` must name a declared port, and an implementation must
  name the same one as its contract. Otherwise the application does not
  start.
- The table's `filter-changed` has no default on purpose. It changes
  several ports, and a default for one would be half a default. The page
  writes them all.

### Validation

- At registration a widget is refused when it declares no events, names
  one wrongly, or gives one no validator (`RegistrationError`).
- When the application starts, and before a widget is drawn, these are
  reported as problems of the cell: a reaction to an event the widget
  does not have, a required event without a reaction, a `call` to an
  unknown action, arguments that do not fit, a `from` that names no
  field.

### Page events and load events

What happens when a page opens is a reaction too. Mostly it loads data.

A page emits `load` once each time it opens. Its reactions stand beside
the templates, not inside one:

```json
"viewModels": {
  "on": { "run": { "load": [{ "call": "run/load" }] } },
  "pages": {},
  "widgets": {}
}
```

- A template belongs to a layout engine, and a page may have several. A
  user's own copy of a page must never carry reactions. So the user's
  view models have no `on`.
- `load` is the only event a page has. Any other name is refused.
- On the bus it comes from the widget `page` and an empty cell id, which
  no cell can have.
- If one of the page's reactions is wrong, none of them runs. The page
  still shows, with a warning. At the start it is an error.

A table emits `load` once when it appears. A table never fetches; its
reaction does, for example with `table-view/load`. So a table added in
the builder loads its rows by itself. The page's `load` is for what
belongs to the page, such as the record its address names.

Both wait until the page has bound its reactions, a widget's `load`
before the page's. Each comes once, although React mounts twice in
development (`useAfterMount`, `usePageLoad`), and after the host's own
code for opening a page. An adapter for another framework calls
`emitPageLoad` after `bindReactions`.

Nothing loads again by itself. A host that changed an open page changes
`reloadKey` of `PageView`: page and widgets emit `load` again, now with
the new configuration. The store stays as it is. The playground does so
after Add widget and Save page, not after Cancel.

### Input validation (antd-input as the reference)

A text field keeps its text in the store. Every key emits `changed` with
`{ value, valid, message? }`. The default writes `value`; a second
reaction can store the message.

- Ready rules: the setting `validation` is `none`, `required`, `email`,
  `integer` or `url`.
- A rule of the page: a regular expression, `pattern` with
  `patternMessage`.
- A rule from code is not built. The design is a registry the host fills
  with `{ name, description, validate(value) }`, offered as a choice, as
  actions are. Such a rule looks at the value only. What needs the store
  or the bus is an action.

"Never transform" also holds for a table's link cells. The `{id}` in
`"/demo/runs/{id}"` picks a property of the row; it is encoded for a URL
and nothing more. A click on the link is an event, `link-clicked`. Going
there is the action `nav/follow`.

### Builder and playground

- The builder lists what a widget emits. A required event has a `*`, and
  "Add" waits for its reaction.
- Under each event stand its reactions, in order: "set … from …" or
  "call …" with the action's parameters.
- The default write-back is shown above them and cannot be edited. It
  follows the port's path. It is not saved: a saved copy would go stale
  when the path changes.
- What the form cannot show, such as a fixed `value`, is kept when the
  page is saved, as long as the reaction still has the same target.
- The playground's Event Log shows the last 50 events.

### How it is tested

By `events.feature`, `load-events.feature` and `builder.feature`, and
the engine's unit tests of reactions and defaults.

## 4. Options weighed

- A wish written to the store, instead of an event. Dropped. It is no
  new concept, but the store keeps only the last value: several quick
  wishes become one, saved state is full of leftovers, and loading a
  saved state sets off events nobody meant.
- Ports for output. Dropped. They only declare: the write itself was an
  unchecked `store.set` inside the widget.
- Typed events on a bus, and reactions in the view model. Chosen. Every
  event is checked and its source is known, and the page says what
  happens. It costs a bus and a reaction for each change; the default
  write-back takes that away for widgets that hold a value.
- A bus that repeats or keeps the last value. Dropped. What must be
  remembered is state.
- Reactions that compute, with expressions or conditions. Dropped. Step
  by step that becomes a workflow engine. Logic is an action.
