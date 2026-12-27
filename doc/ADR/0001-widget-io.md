# ADR-0001: Widget IO — typed inputs; writes are events

- **Status:** Accepted — built
- **Deciders:** the product owner

## 1. Decision

A widget says which data it reads: a list of typed inputs, called ports.
Each port checks the value it is given, and may name a default for the
time when there is none. The page's configuration, the view model, says
where in the store each port finds its data. A widget never writes the
store: it reports an event, and the page says what the event does.
Built.

## 2. Problem

**Goal.** A person who builds pages in the builder, without writing code,
connects a widget to data and gets it right the first time.

**Context.** Every widget shows data. The data lives in one place, the
store, and a widget is told where its data is by a path such as
`runs.selected.name`. Until now nothing described what a widget expects
to find there. So:

- the builder cannot say "this widget needs a list of rows and a number";
- if somebody points a table at a single number, nobody notices until a
  user opens the page and sees it broken.

Mistakes like this are easy to make and expensive when they are found
late.

**Scope.**

- In: how a widget says what data it needs; how a page connects that to
  a path; how a widget changes data.
- Not in: what happens when a user clicks (ADR-0002); how a page is laid
  out (ADR-0003).

**Acceptance criteria.**

- In the builder each widget lists the data it needs, with a short
  description and the type it expects.
- If a widget is connected to data of the wrong type, the application
  says which widget and why when it starts — before any user sees the
  page.
- If the data is not there yet, the widget shows a sensible default, not
  an error.
- A widget never changes data by itself. It only reports "the user did
  this"; the page's configuration decides what happens.

## 3. Details

### Contract

**A port** is a named input of a widget. It describes the value, not the
place: the counter's port `value` is a number, whatever path it is bound
to. It has a validator, a description, a `default`, and says whether it
must be bound (it must, unless it says `required: false`). The type is
`PortDefinition` in `packages/schema/src/contracts/io.ts`.

A widget gets a `ReadableStore`, an object with `get`, `subscribe` and
`snapshot` and no `set`. So it cannot write even by accident. What it
changes, it changes by an event and a reaction (ADR-0002).

### Binding convention

A widget's view model holds its settings, and beside them a few reserved
keys:

- `inputs`: for each port the store path it reads.
- `on`: for each event the reactions to it (ADR-0002).
- `when`, `appear` and `disappear`: when the widget shows, and how it
  comes and goes (ADR-0008).

```json
{
  "inputs": { "value": "demo.counter" },
  "on": { "incremented": [{ "set": "demo.counter", "from": "value" }] },
  "step": 5
}
```

`widgetBindingsSchema(io, events)` builds the schema of `inputs` and
`on` from the widget's own declarations, so the two cannot drift apart.
An unknown port or event is refused. A widget without ports writes
nothing. The TypeScript types follow: a misspelled port name does not
compile.

A path may not lead into the view models themselves. Only an editor
writes those.

### Validation

- At registration: a widget is refused when its ports or events are not
  declared, when a port has no validator, and when a port's own
  validator refuses its `default`.
- When the application starts, and again before a widget is drawn: every
  required port is bound, every required event has a reaction, every
  `call` names a registered action, and every `from` names a field the
  event has. Both use one function, `contractProblems`, so they cannot
  disagree. A widget that fails shows its problem in its place.
- The start checks every template of a widget, not only the one shown. A
  user may choose any of them.
- While the page runs: `usePort` (`@wirework/react`) checks the value at
  the path and gives the port's default when the path is empty or the
  value is wrong. Data is live, so a widget must never crash on it. A
  value is checked once, not at every render.
- A port without a default shows a state of its own for "nothing here":
  a sign, or another setting's text.
- A widget that shows whatever is there, such as a text field, reads
  `useStorePath` instead.

### The builder reads the contract

The builder needs no list of its own. It reads everything from the
widget's definition.

- The palette draws every registered widget live, from the sample data
  its `preview` gives, apart from the page.
- The form has a field for each port, reactions for each event, and a
  field for each simple setting. A port's field suggests only paths
  whose value fits the port. "Add" waits for what is required.
- "Add widget" writes a template under `widgets.custom.<id>` and a cell
  on the page. From then on it is treated like any other.

### Builder settings

`settingFields` finds the settings a form can ask for.

- Text, a number, a switch, or a choice from a fixed list gets a field.
  So does a named list, such as the tabs of a tabs widget (ADR-0009).
- A setting that has no default and is not optional must be filled in.
  One with a default shows it; an empty field means "use the default".
- Any other list or object keeps its default. It is changed in the
  configuration itself.

### Standard contracts

The standard widgets take ports, events and settings from
`@wirework/widget-contracts`, where each is declared once (ADR-0004).

## 4. Options weighed

- Paths in the view model, and no declaration. Dropped. It costs nothing
  to write, but nothing says which fields are paths or what they must
  hold. The builder cannot help, and the start cannot check.
- Ports for input and for output. Dropped. An output port only declares.
  The write itself would still be an unchecked `store.set` inside the
  widget, which nobody can see or enforce (ADR-0002).
- Typed inputs only, every write an event. Chosen. It costs a reaction
  for each change of state; widgets that hold a value have one by
  default (ADR-0002). In return a write is declared, checked and
  visible.
- For an empty path, one "no data" placeholder for every widget. Dropped
  for a default at the port. What "empty" looks like depends on the
  widget.
