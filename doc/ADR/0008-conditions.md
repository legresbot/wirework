# ADR-0008: Conditions — a widget shown when a predicate holds

- **Status:** Accepted — built
- **Deciders:** the product owner

## 1. Decision

A widget may carry a condition, `when`: a list of checks that must all
hold for the widget to show. Each check looks at one value in the store
and has a name, such as "is empty". Eight are built in, and an
application adds its own. The builder can also put checks together in
words, with "and", "or", "not" and brackets. A hidden widget leaves its
place empty. All is built, except what "Not built" lists.

## 2. Problem

**Goal.** A page shows each person only what is useful right now. A
"Delete" button only for those allowed to delete. An error message only
when there is an error. A record's details only once the record has
loaded. The person who builds the page sets this up in plain words,
without code.

**Context.** A page could not say "show this only when…". Each widget
decided for itself when to look empty, and for a button or a table that
is no use. The result is pages full of buttons that do nothing and
messages that say nothing — and users learn to ignore them.

Earlier records decided that a page's configuration holds no formulas
(ADR-0002). That still stands. A condition here is not a formula: it is
one simple, named check on one value, such as "is empty" or "equals
admin".

**Scope.**

- In: a condition on any widget; a fixed set of ready checks (equals,
  contains, is true, is false, greater than, less than, is empty, is one
  of); checks a customer's team adds; a small animation when a widget
  appears or disappears.
- Not in: arithmetic; comparing two values with each other; conditions
  on what a click does.

**Acceptance criteria.**

- A widget is shown only while its condition is true.
- A hidden widget keeps its place, so the rest of the page does not
  jump.
- In the builder a condition is put together in words, with "and", "or",
  "not" and brackets. Opened again later, it reads as it was written.
- A check added by a customer's team is offered in the builder beside
  the standard ones.
- If a condition uses a check that does not exist, only that one widget
  shows a problem; the rest of the page works.
- While somebody edits the page, hidden widgets stay in sight, marked,
  with the reason — so they can still be edited.

## 3. Details

### The rules

- One check reads one path and compares with one fixed value. Two paths
  are never compared. What needs computing is computed by an action into
  the store, and the condition reads the result.
- What is missing is added as a check with a name, never as an
  expression.
- The condition belongs to the widget's view model, beside `inputs` and
  `on`. It is not on the layout and not on a reaction. In a user's own
  view it is refused: such a view cannot hide what the page shows. A
  user removes the widget from their own view instead.
- Every sentence about a condition comes from one function, `whenText`:
  in the form, in the note while editing, in a problem.
- A hidden widget's cell stays on the page, empty. So the layout does
  not move when the store changes.

### The shape

```json
"when": [
  { "path": "app.permissions.role", "is": "one-of", "to": ["admin", "owner"] },
  { "any": [
    { "path": "run.state", "is": "equal", "to": "Failed" },
    { "path": "run.data", "is": "runs/retryable" }
  ] },
  { "path": "run.error", "is": "empty", "not": true }
]
```

- All members of the list must hold. In `any`, one is enough. It goes no
  deeper than this.
- `is` names the check, a **predicate**. `to` is the fixed value it
  takes. `not: true` reads as "unless".
- An empty list is refused. "Show when nothing" is a mistake, not
  "always". Without `when` the widget always shows.
- A key the schema does not know is refused. So is a contract with a
  setting named `when`, `appear` or `disappear`.
- A `to` that is missing, or given to a check that takes none, is a
  problem of the cell. No default is guessed.
- A path that leads into the configuration is refused.

The schema is in `packages/schema/src/contracts/when.ts`.

### The constructor

What the list cannot say is written in words, as a third kind of member:

```json
"when": [{ "expression": "run.error is empty or (run.state equals \"Failed\" and not run.data can be retried)" }]
```

- The parts are the same checks: a path, the words of a registered
  predicate, and its value. Several values are separated by commas. Only
  "and", "or", "not" and brackets are new. "And" binds tighter than
  "or". It joins checks; it never computes.
- The engine reads the words into a tree (`expressions.ts`). Words it
  cannot read never hold, and are a problem of the cell, with a sentence
  that says what is missing.

In the builder it is the last entry in the list of checks,
"constructor". The row becomes a tree of checks and groups, with buttons
for "and" and "or", "not", a new check and a new group. Groups nest
without a limit. The form shows the words after every step. The words
are what is saved; the form reads them back into the tree. Words it
cannot read are shown with their problem and are not overwritten.

### The predicates

A predicate has a name, a description that says its one rule, a `phrase`
for reading it ("is greater than"), a validator for `to`, and a `test`.
The test is a pure function of the value and `to`. It sees no store, no
clock and no request. What needs one of these is an action that writes a
value, and the condition reads that.

The standard ones, built into every registry:

- `empty`: nothing, `null`, `""`, `[]` or `{}`.
- `true`, `false`: exactly that. A missing value is neither.
- `equal`: the value as text equals `to` as text, so `5` equals `"5"`.
- `one-of`: the value as text is one of a list.
- `contains`: the value as text contains `to`. Capitals count. An object
  or a list is read as its JSON.
- `greater`, `less`: the value is a number, or text that is one.

"At least" is "not less", and "is set" is "not empty". The set stays at
eight, so that the list in the form can be read at a glance. A pattern,
text without regard to capitals, dates and durations are the
application's to add: it knows its data.

### Registering the application's own

`createPredicates()` gives a registry with the standard ones in it. The
host, the application that uses Wirework, adds its own when it starts;
after that the registry is closed. A standard name cannot be taken: a
page relies on what `equal` means. The playground has two, under
`apps/playground/src/common/predicates/`.

### Evaluation and rendering

`holds` in the engine decides, as a pure function. In React `useWhen`
listens to the paths and asks again when one changes. It is asked where
the widget is drawn, not when the page is planned: a condition depends
on data, a plan only on configuration.

- Hidden, the widget is taken out and its cell stays. It reads nothing
  and emits nothing. What it showed is in the store, so it comes back as
  it was. The page's builder decides where such a hole may be.
- While somebody edits the page, a hidden widget is drawn faintly with a
  note: "hidden now — shows unless run.error is empty".
- A table that appears asks for its rows again. A condition that flips
  often makes a request each time.
- If a check of the application throws, only its cell shows an error,
  and the host is told (`onError`). The cell recovers when the value
  changes.
- A check nobody registered never holds, and is a problem of the cell.
- The preview in the builder's palette ignores conditions.

### Appearance

A widget with a condition may name an animation for coming, `appear`,
and one for going, `disappear`. It is only a name, never a duration or a
curve. As with `when`, a user's own view may not carry them.

- Five are standard: `fade`, `slide-up`, `slide-down`, `zoom`, `flip`.
  The host adds its own with `createAppearances()` and a CSS animation
  `@keyframes ww-<name>`. The playground's is `drop`
  (`apps/playground/src/common/appearances/drop/`).
- The animation takes 320 ms. `disappear` plays the same one backwards.
  To go another way than it came, a widget names two.
- On the way out the widget stays until the animation ends
  (`useShowing`). Shown again before that, it simply stays.
- On a system that asks for less motion nothing is played.
- A name nobody registered is a problem of the cell.
- The builder offers and saves both only while there is a condition.

### Validation

A wrong condition is found when the application starts and again when
the page is drawn, by the same function. The message says which check
and why:
`when[0] gives "greater" a value it refuses: Expected number, received string`.
Only that cell shows a problem; the page works.

Nobody checks whether the value at the path has a type that suits the
check. The store holds live data.

### Builder

The form has a part "When it shows" after the reactions.

- Each row has "when" or "unless", a path, a check and a field for its
  value. The check's own validator decides which field that is. Under
  the row stands its sentence, or what is wrong.
- A row filled in half, or with a value the check refuses, holds back
  "Add". An empty row is dropped.
- `any` cannot be made in the form. If the configuration has one, the
  form shows it, only to read, and keeps it.
- In a user's own view the section can only be read, and a save there
  never carries a condition.

### How it is tested

By `conditions.feature`, and unit tests of each predicate, the words and
the form.

### Not built

- Rows with `any` in the form.
- A condition on a row action. It would use the same checks on the row's
  properties.
- Rules for a text field that come from code (ADR-0002). They would be
  predicates on the field's value.

### Open point for the owner

May a user hide a widget for themselves ("hide for me when …")? It would
be a second condition beside the page's. It could only hide more, never
show what the page hides.

## 4. Options weighed

What a condition may say:

- No conditions. Dropped. Every widget would go on deciding for itself
  when to look empty.
- A language of expressions over values. Dropped. Arithmetic and two
  paths compared: nobody can check it, and ADR-0002 drew the line
  against exactly this.
- A fixed set of named checks and a registry. Chosen. It costs one more
  registry, and a missing check must be written in code.

Where it is written:

- On the widget's view model. Chosen. It is wiring, as `inputs` and `on`
  are: one schema, one check, one rule for users' views.
- On the layout. Dropped. A layout belongs to its engine and a user's
  view is a copy of it. Sharing or importing a layout would carry the
  condition along.
- On a reaction. Dropped. That is the first step to a workflow engine.
  An action decides what it does.

Smaller choices:

- `all` and `not` blocks in the JSON. Dropped. The list already means
  "all", and `not: true` reads as "unless".
- The layout closes up around a hidden widget. Dropped. A page that
  moves with every change of data cannot be used, and while editing a
  widget must stay where it was put. A hole is accepted.
- A check by pattern among the standard ones. Left to an application
  that wants it.
- The host registers the standard checks itself. Dropped. A host could
  forget `equal` and break every page.
- An animation of its own for going. Dropped. One played backwards
  serves both ways.
- An element around every widget for the animation. Dropped. Only a
  widget with an animation gets one, so other pages pay nothing.
