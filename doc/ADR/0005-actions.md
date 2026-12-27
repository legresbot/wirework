# ADR-0005: Actions — business logic users can reuse

- **Status:** Accepted — partly built (phase 1; phases 4–7 designed)
- **Deciders:** the product owner

## 1. Decision

An action is a piece of business logic: code of the host, the
application that uses Wirework, under a name. A page calls it from a
reaction, `{ call, with }`. Page builders pick actions and never write
code. Several reactions to one event run in order. This is built. How to
find an action among hundreds is designed, not built: a catalogue,
presets (ready-made choices) and a better picker.

## 2. Problem

**Goal.** A programmer writes a piece of business logic once: "load the
runs", "open this run", "delete the selected run". After that, people
who build pages use it as often as they like by picking it from a list.
They never write code.

**Context.** A page can already say "when this button is clicked, write
a value" (ADR-0002). Everything else — calling a server, going to
another page, opening a dialog — needs real code. That code has to live
somewhere, have a name, and be offered in the builder. As an application
grows, two problems appear:

- With hundreds of such pieces, one long list is useless. People cannot
  find what exists, and write it again.
- An AI assistant building a page needs the same list in a form it can
  read.

**Scope.**

- In: how a piece of logic (an "action") is named, described and
  registered; how a page calls it and passes values; what happens when
  several run after one click; how to find one among hundreds.
- Not in: writing logic inside the builder.

**Acceptance criteria.**

- Every action has a name, a one-line description and a list of the
  values it accepts. The builder shows a form field for each value.
- If a page calls an action with wrong values, the application says so
  when it starts — not when a user clicks.
- When one click triggers several things, they run in the order written,
  and a slow one (a server call) finishes before the next begins.
- An action shows its result by writing data; widgets then display it.
- In an application with hundreds of actions a page builder finds the
  right one by ordinary words, with the most common ready-made choices
  first.

## 3. Details

### The model

An action (`packages/schema/src/contracts/actions.ts`) has a `name`, a
`description`, `params` and a `handler`.

- The name may have a namespace, `table-view/load`. That keeps many
  actions apart.
- `params` says what `with` may hold. Wrong arguments, and a call to an
  action nobody registered, are problems of the cell: reported when the
  application starts, not when somebody clicks. The handler gets the
  checked arguments, with defaults filled in.
- The builder shows a field for each parameter; a list or an object is a
  JSON field. "Add" waits for the required ones.
- An action without `params` gets `with` unchecked. The editor leaves
  such a `with` as it is.
- The handler gets the event, the arguments, the whole store (an action
  is the host's own code) and a `signal`. The signal is aborted when the
  page closes, or when the same event comes again (ADR-0002).
- Not built: `scope`, which says on which pages an action may be used.
  The builder would offer only those, and any other call would be a
  problem of the cell.

### Registration

The host registers its actions in code when it starts, before the first
page is shown (`createActions()`). After that nothing is added. An
action that needs a server or the router is made by a function that is
given them, such as `createTableViewActions` in `@wirework/table-view`.

### Server requests and what follows

- What always follows a request is in the handler. It writes a loading
  state, waits, and writes the data or the error.
- What a page's author wants to follow is the next reaction. An action
  is awaited before the next one starts:
  `[{ "call": "run/load" }, { "call": "nav/go", "with": { "to": "/demo/pagination" } }]`
  goes to the page after the load. A failure ends the chain. Nothing but
  order can be said.
- Results go through the store. Widgets bound to those paths show
  loading, data or the error. An action never emits an event.
- A reaction never transforms (ADR-0002).

### The actions there are

- `table-view/load` (`@wirework/table-view`): how a page loads a list.
- In the playground, `nav/go { to }` goes to a fixed address, and
  `nav/follow` goes where the event's `href` says. Both take only an
  address of the application itself (`appPathSchema`), never another
  site.
- Designed, not built: a package `@wirework/actions-core` with `nav/go`,
  `dialog/open-page { page }`, `dialog/close`,
  `store/set { path, value }` and `debug/log`. The state of the page and
  of a dialog is in the store, so these are plain writes. A wizard is
  then a page shown in a dialog. `http/get` is not planned.

### Security

An action runs the host's code with the whole store. What a user
configures only picks names and parameters, and a schema checks them.
Parameters never contain code.

### Hundreds of actions

Designed, not built (phases 4 to 7), except a first list for an AI
(below). Four things, in this order.

#### 1. Metadata and the catalogue

An action says more about itself. Everything that shows actions is made
from this, never the other way round.

- `category`: one word a user understands, such as "Load". This is the
  only new field that is required; without it the namespace is used.
- `tags`: words a search finds.
- `accepts`: the fields of an event it reads, such as `href`.
- `affects`: the parts of the store it writes.

Information nobody fills in is worse than none, so the last three are
optional. `scope` is built in this step too. Alone it cuts hundreds of
actions to the dozens one page can use.

`describeActions(registry)` returns the catalogue as JSON, with the
parameters as JSON Schema and the presets as examples. People's picker
is one view of it; an AI reads it directly. It comes before the picker.
Otherwise the picker fixes what the catalogue must then follow.

ADR-0032 has since built a catalog of the whole application, and its
actions are in it with their parameters as a list of fields
(`packages/engine/src/catalog.ts`). It has none of the four new fields,
no JSON Schema and no presets.

To be decided when it is built: JSON Schema from `z.toJSONSchema` of
`zod/v4`, which means moving the contracts to another zod interface, or
from the package `zod-to-json-schema`, which is one more dependency.

#### 2. Presets

**A preset** is a set of arguments for one action, with a name and a
description: "Load runs of the last 7 days", not
`runs/load with { window: "last-7d" }`. It is what users pick and what
an AI copies.

- Presets are data, in a root of their own, `actionPresets`. It is
  configuration: only `setConfig` writes it, and a `set` into it is
  refused. All pages share it.
- The host writes its presets in a typed file. `preset(action, body)`
  takes name and `params` from the action itself, so they cannot drift
  apart, and lets only JSON through. A mistake does not compile. Nothing
  runs when the file is loaded, and a wrong preset is reported, never
  thrown.
- A server may send presets too. They are merged by id, the server's
  over the host's, and the result is checked. A server's preset that
  fails is dropped, and the host's stays: a server cannot break a page
  that works.
- A preset has `call`, `with`, a `label`, a `description` and `tags`.
  Its id follows the grammar of action names. An action with presets
  must declare `params`.

A reaction refers to a preset and may change some of its arguments:

```json
{ "call": "table-view/load", "preset": "runs/table", "with": { "pageSize": 20 } }
```

- `preset` is one more key of a call, not a third verb. The schema does
  not take it yet.
- The reaction's arguments are laid over the preset's, and the result is
  checked.
- `call` stays required. The page can then be read without the list of
  presets, and a preset of another action is found as a mistake.
- An unknown preset is a problem of the cell, as an unknown action is.

An example of such a file is in `apps/playground/src/common/presets/`.
It compiles; nothing loads it and no test covers it.

#### 3. The picker

The cheapest step first, each measured before the next.

1. A select with a search, grouped by `category`. The label is the
   description or the preset's label; the technical name comes second.
   Presets stand under their action.
2. "Used on this page" and "recently used" at the top. The host says
   what was used recently.
3. "Recommended for this event": first the actions whose `accepts` fits
   the event, with the reason ("reads `href`, which this event
   carries"). One rule that can be explained, no scores.
4. A picker in levels, category then action then preset, only if the
   groups are still too long.

#### 4. A model as the user

An AI has no way of its own. It reads the catalogue, writes a reaction,
and gets the same sentences about mistakes that a person gets. It should
prefer the actions that the picker recommends. A test checks that every
action has a valid JSON Schema and that every preset fits its action.

### Phases

1. The model. Built, except `scope` and a parameter that offers choices
   from the page.
2. `@wirework/actions-core`, the state of page and dialog in the store,
   a wizard page. Not started.
3. A guide "Writing an action". Not started.
4. Metadata, the catalogue, `scope`, and the test. Designed.
5. Presets. Designed; only the example file exists.
6. The picker. Designed.
7. An AI as the user. Designed.

### Open point for the owner

Do presets change after pages are built? If the server owns addresses or
values of a tenant, a reaction must refer to a preset, as designed
above, and cannot copy it.

## 4. Options weighed

The model:

- Logic in the configuration: reactions that transform, branch or
  compute. Dropped. The configuration would become a language.
- Actions that emit events, so that one starts the next. Dropped. A
  chain should be visible and cannot be a loop.
- Code of the host with a name and declared parameters. Chosen. It costs
  a registry and a definition for each action. A user's configuration
  only picks names and parameters, and a schema checks them.

Where presets live:

- As actions that call the real one. Dropped. The list grows by every
  preset, and the long list is the problem.
- In a registry beside the actions. Dropped. A server's presets must be
  merged in, so a preset is data and not code.
- As data in the configuration. Chosen.

How a page uses a preset:

- It copies the arguments. Dropped. Every page would keep an old address
  or an old time range of the server.
- It refers to the preset. Chosen. The values stay current, and a page
  can still change some.

The order of the work:

- The grouped select first, measured before anything else; or the
  catalogue first. Both: the catalogue before the picker, and the
  picker's steps from cheap to costly.

An AI as the user:

- A way of its own. Dropped for the same catalogue and the same
  messages.
