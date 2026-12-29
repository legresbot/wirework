# ADR-0009: Containers — a Card (and tabs, panels, drawers) that hold other widgets, added in the builder

- **Status:** Accepted — built
- **Deciders:** the product owner

## 1. Decision

A container — a card, tabs, a collapse — is a widget whose template holds
a LAYOUT inline (`content: { engine, cells }`, a `content` per tab or
panel), where a table's template holds its columns. It renders the layout
through `NestedLayout`, so a page with several cards is still one page,
shared as one. Built: the card, tabs and collapse with the builder's part
(story WW-27). Not built: the `dialog/open { content }` action.

## 2. Problem

**Goal.** People read a page in groups: a title with the things under
it, tabs, sections that fold. A page builder makes such groups in the
builder — puts widgets inside a card or inside tabs — and the result is
still one page.

**Context.** Every widget stood alone: one widget shows one thing, and a
page is a flat set of them. With more than about a dozen widgets a flat
page is hard to read. The natural next step is a widget that holds other
widgets: a card with a title around a table and its filter, tabs with
different content in each, panels that fold, a side panel with a form.

**Scope.**

- In: a card, tabs and folding panels, added in the builder; putting
  widgets inside them; choosing a layout inside each.
- Not in: a dialog opened by a click with content of its own; a block
  that repeats once per record of a list.

**Acceptance criteria.**

- A card (or tabs, or folding panels) is added from the same list as any
  other widget, and widgets are then added inside it.
- What is inside is arranged with the same tools as a page, with an
  obvious way back to the page.
- A page with cards is still saved, shared and exported as ONE page.
- Everything that works on a page works inside a card: the checks at
  start-up, clicks and what they do, conditions, a person's own
  arrangement.
- When a person rearranges the inside of a card for themselves, nobody
  else's page changes.

A container needs what a leaf does not:

- a place for its CHILDREN, written somewhere (the page template belongs
  to the layout engine, a widget's view model to the widget);
- a way to RENDER them — a widget component receives a view model, a
  read-only store and `emit`, never other cells or the registries;
- EDITING: adding a widget into it and editing the children, with one
  edit session per page;
- SHARING: a page with cards must share as one thing;
- everything that works per page — resolution, boot validation,
  reactions, `load` events, the user overlay, `when` — working inside it.

## 3. Details

A container is a widget whose template holds a layout. Nothing is added
to the core: the cell stays a cell, the engine stays the owner of its
template, and the inner layout goes through the same `resolveTemplate`
and `resolveCells` as the page's. The one new seam is `PageContext` in
the adapter.

```
viewModels.pages.settings.default            the page's layout
  cells: [ label-welcome, card-1, card-2, counter-main ]

viewModels.widgets.settings.card1.default    the card's widget template
  title: "Controls"
  content:                                   the card's layout, inline
    engine: "react-grid-layout"
    cells: [ button-start, button-stop, input-name ]
```

A card with two buttons and an input is ONE cell of the page; its three
widgets are cells of the layout inside the card's template, on their own
engine. Everything shares the page's store and bus, so a button in one
card can set a path a widget in another card reads.

### Contracts and widgets

- A contract names the settings that hold layouts:
  `defineContract({ …, contains: ["content"] })`
  (`WidgetContractInput.contains`, copied by `implementContract`). The
  registry refuses a `contains` that names a setting the widget lacks.
- A layout setting is `pageViewModelSchema.optional()`. `settingFields`
  leaves it out of the form, and an Edit → Save keeps it.
- `layoutsOf(definition, viewModel)` lists the layouts a view model
  holds: a setting that is one, or a list of items (tabs, panels) each
  with a `content`. A layout is named by its PATH in the view model —
  `content`, `tabs.0.content`.
- Contracts in `@wirework/widget-contracts`: `card` (`title`, `content`,
  `size`), `tabs` (`tabs: [{ key, label, content }]`), `collapse`
  (`panels: [{ key, label, content, open? }]`). Each antd implementation
  is one component around `NestedLayout`; `useLayoutItems` renders one per
  tab or panel at its own path (antd mounts a pane when first shown and
  keeps it).
- The `dialog` widget of ADR-0015 is a container on the same mechanism.
  The `dialog/open { content }` action of the actions design is not
  built.

### One chain notation

Inner cell ids are unique within their layout. A path into a layout is
the chain of ids (`innerCellKey`, `chainSteps`), and the layout's path
is part of the chain when it is not `content`:
`card-1/button`, `tabs-1/tabs.0.content/button`. The same notation is
the overlay key of an inner cell, the nested page name its cells emit and
react under (`settings/card-1`), the builder's location (`at: "card-1"`)
and the breadcrumb.

### The adapter (`@wirework/react`)

- `PageContext` carries what `PageView` was given plus the depth;
  `CellContext` tells a container which cell it is in: its key, its widget,
  its model and the template it shows — what a personal layout inside it is
  held to (ADR-0019).
- `NestedLayout({ template, path })` resolves the template with the
  context's registries, binds the cells' reactions on the page's bus
  (`bindCellReactions`) and renders through the engine's renderer with
  `editable: false`.
- It fires NO `page · load` of its own: a nested layout is not a page
  opening.
- Its element is `data-testid="layout"` with `data-page`, `data-nested`
  and `data-engine` — never `"page"`, so the outermost page stays the
  page.
- Outside a page (a palette preview, a story without `inside`) it shows
  only how many widgets it holds.
- `CellChrome` offers "Edit content" when the cell's contract `contains`
  a layout and the host passed `onEditLayout(path)`.

### Depth limit and validation

With the content inline a cycle cannot be written, so the one guard is
depth: a layout nested deeper than four is an error at boot, and
`NestedLayout` refuses it at render with a problem placeholder.

`validateViewModels` walks into every held layout with the same
`validateCells`. Problems are located under the cell
(`… (#card-1) content cell[0] (#inner)`), the overlay narrowed with
`innerOverlay`. `resolvePage` is unchanged: each inner layout resolves
when its container renders.

### Editing: one layout shown, one edit of the page

A container's content is edited as a layout, shown AS the page. The page and
every layout inside its containers are ONE edit:

- The builder's location is `at`, a chain under the page, on
  `usePageEditing` and `useBuilder`. `layoutPathAt` turns it into the dot
  path of the layout in the view models
  (`widgets.custom.custom-1.default.content`). Every op is the same op,
  writing where the location says. `at` is the host's state, not an
  address. The rules for moving are the builder's `useLayoutNavigation`.
- **Going in and out saves nothing and asks nothing.** What is typed in a
  widget's form, or changed in the text, comes along. Two things hold a
  step, and the bar says why: a text with a mistake, and a form that is not
  finished. A new widget that is set up and not added cannot come along — its
  place is in the layout one leaves —, so that is asked about. One Save writes the changes of every layout, one Discard drops
  them all, and then the whole page is shown. On a page where widgets are added with no
  edit open (the builder's, `staysInside`) Save leaves one inside.
- **Each layout is counted against itself as it is saved**
  (`session-changes.ts`), and the strip says the sum. The question before
  Discard names the layouts when one does not see them all: "Discard 2
  unsaved changes on Settings and inside “Preferences”?".
- **What Save writes is the page that is shown.** The steps in a layout that
  is the saved one again, and those inside a container the edit added and took
  away, are left out of Save only while the page, with every layout inside its
  widgets, is the same without them. Another step may have had a hand in it: a
  tab before it is gone, or its card is wrapped or reset. With a text of the
  whole page (ADR-0033) among the steps every other version has to be the same
  too.
- **A new widget never gets an id that the saved page has, on any level, or
  that the edit has given.** Its settings are kept under its id, so it would
  come with those of the widget that was taken out.
- **Undo and Redo lead to the layout the change was made in.** Undo of the
  container one is inside of leads one level up.
- **A layout that is gone leads up** to the nearest one that is there, and a
  toast says so: somebody else took the container off, or another version
  hides it. The changes made inside cannot be saved then. The strip counts
  those that Save would have written, and Save keeps the others.
- For whom the edit is stays fixed for all its layouts (ADR-0012). On every
  level a person's own copy takes only what the page gives there (ADR-0019).

### The way back

- Inside a container a line stands above the strip and stays at the top of
  the window however far the page is scrolled. It has a button that names
  where it leads, **Back to Settings**, and the way down as antd's
  Breadcrumb, untouched: "Settings / Preferences". The names are the
  widgets' own, and a tab has its label: "Tabs 1: Runs". From four levels
  on those in the middle are behind three dots. While the strip is scrolled
  away, the line also says how many changes wait. A long name is cut with
  "…" and whole in its title, so the line has two rows at most.
- On the way in the line takes the keyboard, and the window shows it. On the
  way back the widget is shown, with the keyboard on the button that led in.
- What the keyboard comes to while the line is there is scrolled to under it,
  not behind it.
- The strip says whose inside is changed ("You are changing what is inside
  “Preferences” for yourself."). When whoever it is for is shown another
  template of the container, it says that what is changed is not seen there.
- **The browser's Back** leads one level up, and Forward in again, while the
  edit is open. At the page itself Back leaves the page, with the question
  about unsaved changes. The packages know no history. They offer `goUp` and
  `goTo`, and a host joins them to its own: the demo's
  `host/inside-history.ts` keeps one entry of the browser's history for each
  level and lets its router hear of none, because every navigation the
  router knows of opens the page anew. Loaded again inside a container, the
  page opens at its start, as after any reload.
- Opening the page that is shown once more, by its own entry in the demo's
  menu, starts it over and ends the edit, so it asks first too: inside a
  container that entry looks like the way back.

### A layout's engine

- A layout's engine is chosen in the bar while the layout is empty
  and locked once a widget is placed. A card may hold a gridstack grid on
  a react-grid-layout page; there is no conversion between engines.

### Adding, wrapping, removing

- **Adding a container** starts its layouts empty on the engine of the
  layout it is placed in (`withEmptyLayouts`): a card's `content`, a
  `content` for each default tab or panel. Its cell is appended TALL
  (`appendCell`'s `CellSize` hint; the grid engines give twice their
  rows). `onAdded` names what was placed (`PlacedWidget`: the id, the
  widget, the paths of its layouts), and on a page that saves an added
  widget at once — the builder's — the host opens a placed container at
  once, so the next Add goes inside it. Added in an edit it is not saved
  yet (ADR-0012), and "Edit content" is the way in, in the same edit.
- **Tabs and panels are named and added in the form.** `settingFields`
  reports an array of entries with a `key` and a `label` as a setting of
  kind `items` (an entry's other primitive fields, such as a panel's
  `open`, as `itemFields`). The form (`useWidgetForm`: `addItem`,
  `removeItem`, `setItemLabel`, `setItemValue`) shows a row per entry,
  starting from the contract's default. An entry's KEY is made from its
  label (`Run history` → `run-history`, numbered when taken) or kept as
  saved. A renamed entry keeps its layout (`ItemDraft.original`); an
  added one gets an empty layout on save; the cells inside a removed one
  lose their builder-owned templates. Field ids come from `itemFieldId`
  (`setting-tabs-label`, `setting-tabs-2-label`, `setting-tabs-add`,
  `setting-tabs-remove`, `setting-panels-open`).
- **"Wrap in a card"** (`wrapCell(cellId, widget)`, base target only) is
  one op: a new container cell APPENDED, tall, its first layout the
  engine's empty one with the cell inside, the cell gone from the layout
  it was in. An engine's `appendCell` has no position, so the card lands
  where the layout puts a new cell. The host names the container and the
  button (`PageView.wrapCell: { label, onWrap }`). There is no frame
  concept: a card with one widget is the frame.
- **Removing a container** drops its builder-owned template and the
  templates of the cells inside it that nothing else references
  (`cellsWithin` walks the layouts inside containers, `referencedModels`
  uses it). A role's version of a container — another template of it, or a
  layout of the role's own inside — references what it shows: a widget
  taken out of a card for everyone keeps its template while a role has it.

### Sharing, views and the user's own layout

- **A view** (ADR-0006) is the page's layout: it names the card's cell
  and model path like any cell's. The card's template, content included,
  is the page's configuration. Share and Import of a view need nothing
  new; a page with its widget templates travels as the page file of
  ADR-0011.
- **A user's own layout inside a container** is the container's `content`
  setting in their overlay, held PER VIEW of the page:
  `viewCells["my-own"]["card-1"].settings.default.content` (the whole
  `tabs` list for a tab's content) — ADR-0006, "A view holds the layouts
  inside its containers".
- With the overlay ON, the layout shown `at` the chain is the one the
  USER sees (`locateLayoutAt`), and every op writes their own copy of it
  (`updateUserLayoutAt`). The cells inside are customised and removed
  under their chain keys (`cells["card-1/button"]`, shown through
  `innerOverlayAt`). The container's own form keeps that copy. Every
  container has "Reset to original" in edit mode.
- Add stays the shared page's: a user's copy takes no new widget.

### Tests

`nesting.test.ts`, `NestedLayout.test.tsx`, the builder's
`one-edit.test.tsx`, `use-page-editing.test.tsx` and `use-builder.test.tsx`,
the bar's `layout-way.test.tsx`, the demo's `inside-history.test.ts`, the `antd-card` /
`antd-tabs` / `antd-collapse` stories with their conformance sets
(`inside()` lends them a list engine), and `containers.feature`.

### Open to the product owner

- Whether a card's content should be editable IN PLACE some day, or stays
  "a layout edited as a layout".
- Whether regions dragged as a whole (option B) are wanted for
  dashboards — a layout engine of its own, independent of this.

## 4. Options weighed

| Option                                             | What it is                                                                                                                                | Verdict                                                                                                                                                                                                            |
| -------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| A. Cells with a parent                             | Every cell gets `parent?: { cell, slot }`; the engine renders the top-level cells, the adapter renders children into a container's slots. | Rejected. It changes the core cell shape, every engine's template, the renderer contract, the builder's Add and drag in every engine — every package for one widget.                                               |
| B. Sections as a layout engine                     | A new engine whose template is a list of sections, each holding a child engine's template. A pure plugin.                                 | Deferred. A section is not a widget: no ports, events, condition or place in the palette, and `appendCell` cannot say which section. Right for a designer laying out regions, wrong for "add a card with a title". |
| C. A frame on any cell                             | A cell's template gets `frame: { kind: "card", title? }` and the adapter wraps the widget.                                                | Folded into D as "Wrap in a card". It covers one widget per card and nothing else — no tabs, no drawer — and would be a second concept beside D.                                                                   |
| D. A widget whose template holds a layout (chosen) | The container's layout is a setting of its own template, rendered by the one mechanism that renders layouts.                              | Chosen. One thing to learn answers the card, tabs, panels and the dialog; nothing new at the top of the view models; children resolve, validate, react and load as every layout does.                              |
| D with the layout as a page of its own             | The card's layout stored as a page template (`pages["settings-card-1"]`).                                                                 | Dropped. A view exports one layout and a user's own view copies one layout, so the cards would ship without their content. Inside the card's template, the content goes wherever the template goes.                |

Why one layout is shown at a time: containers are where page builders get
into trouble — nesting without end, drag between containers, who resolves
first. Editing one layout at a time, with a way back, avoids all three and
needs only a location in the builder. The depth limit of four is for the
builder's sake more than the engine's.

Why one edit, and not one for each layout as it was built first: going in
saved the page and coming back saved the card. A person who only wanted to
look had saved, and could not take back what they had done one level up. The
question "Save what you changed before you go on?" made that plain, not
right. `useLayoutNavigation` still has that way (`save` in place of
`session`), for a host that cannot keep an edit over several layouts.
