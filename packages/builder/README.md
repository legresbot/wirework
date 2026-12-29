# @wirework/builder

The Wirework page builder, without a user interface: everything a person
needs to assemble a page out of registered widgets — choosing one, wiring
its input ports and its events, editing a placed one, and the edit session
that holds it all until Save — as React hooks a host renders however it
likes. `@wirework/antd-builder` is the Ant Design implementation of these
hooks and the reference for writing another.

Peer: `react`. Depends on `@wirework/schema`, `@wirework/engine`,
`@wirework/react`. No UI library, no router, no fixtures.

## You bring storage

The builder never decides where pages go. `useCommit({ store, save })` is
the one path every change takes — the store first, then your `save` with
the trees exactly as the store now holds them:

```ts
const save: SaveTrees = (trees) => api.put("/pages", trees); // or localStorage, a file, …
const commit = useCommit({ store, save });
```

`save` is required and may be async. A rejection is reported to the console
and the page on screen keeps its change; what to tell the user is your
decision. `commit` answers `false` when nothing was written (what is stored is
of a newer version), and one of your own may too: the session's `save` then
answers `"refused"` and stays open, and nobody is told "Saved". Read the trees back when your
application boots and start the store from them — nothing in this package
restores anything.

## What a host provides

| To                                                       | What                                                                                                                                                                                                                                                                                                                      |
| -------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `useCommit`                                              | the store, `save`                                                                                                                                                                                                                                                                                                         |
| `usePageEditing`                                         | `commit`, `canEdit`, the registries (widgets, layout engines, actions), the page name and `at` (the layout inside a chain of containers, else the page), the edit target (`"base"`, `"user"` or `{ role }` — the user overlay is on exactly for `"user"`), the roles the page is shown as, the trees, the `BuilderNaming` |
| `useBuilder`                                             | `commit`, `canEdit`, the widget and layout-engine registries, the page name and `at`, a `BuilderNaming`, `cancelEditing`, `onAdded` (told what was placed: a `PlacedWidget` — id, widget, the paths of the layouts it holds)                                                                                              |
| `useWidgetBuilder` / `useWidgetEditor` / `useWidgetForm` | the registries, the store, the actions, the predicates a condition may pick (the standard ones alone when absent) and, for the builder, `addLock`: why Add is not offered                                                                                                                                                 |
| `usePageToolbar`                                         | the page and `at` with `onGoTo` (the breadcrumb), `place`, `held` and `titleOf`, the facts of the session and the builder: engines, engine and its lock, editing and the pending count, the edit lock, the overlay and its lock, the target, the roles a builder may edit for with `onSelectRole`                         |
| `usePageViews`                                           | `commit`, the edit lock, the widget and layout-engine registries, the page name, the trees, the target, the roles the page is shown as, the shown view (`plan.view`), `cancelEditing`                                                                                                                                     |

Every hook takes ONE input object. `canEdit` is required everywhere a hook
can write: the builder never assumes this user may change pages, and it
gates inside the hooks, not only on a button. `BuilderNaming`
(`DEFAULT_BUILDER_NAMING` unless you say otherwise) names the page template,
the widget-template name, the group under `viewModels.widgets` that holds
placed widgets, and the cell-id scheme.

## Locks are reasons, not sentences

A control that is not offered right now is reported as a reason code, never
as text — this package has no user-facing words. `useBuilder` reports the
engine's lock (`EngineLock`: `"widgets-placed"`, `"no-template"`,
`"configured"`), the host tells `useWidgetBuilder` why Add is locked
(`AddLock`: `"permission"`, `"editing"`, `"user-view"`) and `usePageToolbar`
why the page cannot be edited (`EditLock`: `"permission"`, `"loading"`,
`"newer-data"`, `"refused-data"`) or the overlay cannot be turned on
(`OverlayLock`: `"no-widgets"`), and `usePageViews` why no view can be chosen
(`ViewsLock`: `"overlay-off"`, `"no-page"`, `"look-only"` — a role's page that
is only looked at, or a person's own while what they saved is not read).
`usePageViews` also says why a view could not be made, renamed or
imported, by the `kind` of a `ViewProblem`:

- the name is empty (`"empty-name"`), has a dot (`"dotted-name"`), is taken
  (`"name-taken"`) or is one the page uses itself (`"reserved-name"`);
- the file is no view (`"not-a-view"`), another page's (`"other-page"`), one
  the engine refuses (`"invalid-template"`), holds more than layouts
  (`"not-a-layout"`), a cell the page does not give those it is for
  (`"foreign-cell"`), or layouts inside containers that a view made for
  everyone cannot keep (`"inner-layouts"`);
- the person may not (`"permission"`), the shown view is changed and not
  saved, so it keeps its name (`"unsaved-changes"`), the write path refused
  the write (`"refused"`), or no view is shown (`"no-view"`).

Why the page cannot take its structure as text is a `StructureProblem`
(doc/ADR/0033-page-structure-as-text.md). The UI says all of them in its own
words; `@wirework/antd-builder` ships English defaults a host can replace.

## Page views

A page's VIEWS (doc/ADR/0006-page-views.md) are its templates as the user sees
them: the prebuilt ones under `viewModels.pages.<page>` and the user's own
under `userViewModels.pages.<page>.templates`; the kind is where a view
lives, nothing is stored. `pageViews(trees, page, roles, migrations)` lists
them; `usePageViews` chooses one (a preference — no permission), and makes, renames, deletes,
shares and imports them (gated by the edit lock). Save as and Import write
where the edit target says: the user's own with the overlay on, a prebuilt
view with it off. A view travels as a JSON file — `pageViewFile`,
`exportPageView`, `parsePageViewFile` (`PageViewFile`: kind
`wirework-page-view`, version 1, page, name, template and, where the view
has layouts of its own INSIDE its containers, `cells` — those layouts by
the container's key) — so users share layouts and your application decides
where the files go. A file is somebody else's: on Import its `cells` are
narrowed by the engine's `viewLayoutCells` to the layouts inside the view's
containers, and a file that holds anything beside them — a widget template
chosen, another setting, a layout its engine refuses — is refused, and so is
one with a cell the page does not have there or not in that template, or with
a layout for a template its container is not shown in, for the people it is
imported for (`foreign-cell`, naming the cell; doc/ADR/0019-security.md). A view
made for everyone (the shared page) keeps no layouts of its own inside
containers, so such a file is imported for a user or a role only.

## Roles

A page read through the user's ROLES (doc/ADR/0012-roles.md): the engine folds
the base, then the entries of `viewModels.roles.<role>` for the roles the
session lists, then the user's overlay. The builder's third edit target is
a role: `EditTarget` is `"base" | "user" | { role }` (`roleOf`), and every
overlay op — a moved cell, a saved view, a widget's settings, a chosen
template (`setCellView`), a card's content — writes the role's entry through
the engine's `updateRole` with the same functions that write the user's
(`overlayTargetOf`). The page shown while editing for a role is the page as
the role sees it: the host resolves with the application's roles up to it and no
user overlay. `usePageToolbar` offers the roles the host lists
(`knownRoles`, `roleChoice`); `usePageViews` lists a held role's templates
as the role's (`PageViewChoice` of kind `"role"`, with the role's name)
and, editing for a role, saves, renames and deletes the role's
own, writing through the same `overlayTargetOf`. Which view the role sees is
chosen in an edit for the role and waits for Save: give `usePageViews` the
session's `chooseView` as `chooseForRole` and its `beganWith`; without
`chooseForRole`, or without the permission, the choice is locked
(`"look-only"`). Add is locked for a role
(`AddLock` `"role-view"`): a role's layout places the widgets the shared
page has. The editing hook's `templateChoice` offers the editing cell's
widget templates as the role's choice (`TemplateChoice`).

A user's document the page refuses (the engine's `checkOverlay`) offers no
view and takes no edit: with the target `"user"` `usePageEditing` and
`usePageViews` lock themselves, and nothing is written over it.
`personalDocumentLock(userViewModels, migrations)` gives the reason for your
toolbar's `editLock` while the overlay is on, and for its `ownEditLock`
whoever the page is seen as. The one way out is the person's own act, on
every page: `usePageViews`' `backToOriginal` drops what is stored for the pages
that are refused, all of them, unread, and leaves the rest as it is
(`withoutRefusedPages`). `customized.refused` says so beforehand: `pages` names
them — also one your application no longer has —, and `here` whether this page
is one of them; if not, nothing of this page goes, and `done.kind` is
`"released"`. Ask first, since named views go too; `canGoBack` says whether it is
open. It is not offered where it would not help: a document of a newer format,
a fault outside the pages.

Breaking since 26 December 2026: `setCellView` with the target `"user"` stores
the choice as before, and the page follows it only to a template it shows
that person the cell in — when the page's authors replace a cell's template,
a user's copy of the view shows the new one, without the settings they made
for the old, and a view file from before is refused; `EditLock` has the code
`"refused-data"` — a UI with words of its own needs one for it; `usePageViews`
reads the user's document in the formats of its `door`, so give it one when
your application has `migrations`; `useBuilder` places no new widget with the
target `"user"` — a personal view holds the page's widgets only.

Breaking since 6 November 2026: `PageViewsInput.withUserOverlay` and
`PageEditingInput.withUserOverlay` are gone (the target says it);
`PageToolbarInput.roles` is `knownRoles`; a layout change the engine
refuses throws from `changeLayout` instead of warning on the console.

## Export page

The WHOLE shared page as one file (doc/ADR/0011-pages-as-code.md): the
engine's `pageFile` — the page's prebuilt templates, its `on`, the widget
templates its cells reference down into its containers, and the route your
application gives it — as `<page>.page.json`. `usePageExport` takes the
registries, the shared tree, the page, the route (optional), the edit lock
(exporting is an administrator's act and waits for the permission like Edit
page) and, optionally, `save(fileName, text)` — the browser's download
unless you say otherwise (`downloadTextFile`). It opens a panel with the
text and downloads it; nothing is committed, the user's overlay never
travels. A developer merges a received file into the application's view
models with the engine's `mergePageFiles([file], viewModels)`.

## Import page

The same file read back by another administrator
(doc/ADR/0011-pages-as-code.md, "Import page"). `usePageImport` takes the
registries validation takes (`registry`, `layoutEngines`, and optionally
`actions`, `predicates`, `appearances`, `migrations`, `knownRoles`), the
shared tree, the page, `commit`, the edit lock and, optionally,
`cancelEditing` and `onImported` (load the page again). It returns the
panel — the text, and either `problem` (why the file is refused) or
`summary` (its views, roles, the number of widget templates, new warnings)
—, `setText`, `readFile` (a file from the disk), `apply` and `close`. The
checks are the engine's `importPageFile`: one page, the one that is open,
widget templates only and none of another page's, a data format this
version reads (an older file is brought forward), and no new validation
error. Import REPLACES the shared page in one commit; the user's own views
are kept.

## Hooks

- `useWidgetForm` — one field per input port, per primitive setting — and
  for a NAMED LIST (a tabs widget's tabs, a collapse's panels: entries with
  a key and a label, kind `items`) a row per entry, added, named and
  removed (`addItem`, `removeItem`, `setItemLabel`, `setItemValue`), the
  key made from the label and the entry's layout kept behind the row —,
  and per event its reactions: the write-back the event does by default (shown,
  following the port's path) and a list of rows, run in order, each `set` a
  path from a payload field or `call` an action with its declared
  parameters (`addReaction`, `removeReaction`); and the CONDITION under
  which the widget shows (doc/ADR/0008-conditions.md) as rows of a path, a
  check picked from the predicate registry by its phrase — or the
  `CONSTRUCTOR`, a tree of groups (and / or, negated, nested as
  parentheses) and tests built step by step (`editConstructor`, `editTree`,
  `TreeEdit`) and saved as the words the engine reads —, the value it
  takes and when/unless (`conditions`, `predicateChoices`, `testChoices`,
  `conditionPaths`, `addCondition`, `removeCondition`, `setCondition`),
  every row gating submit until it holds together, and how the widget
  appears and disappears as the condition changes (`appear`, `disappear`,
  `appearChoices` — the names of the `appearances` registry given, the
  standard ones alone otherwise —, `setAppear`, `setDisappear` — saved
  only with a condition); `collect()` gives bindings (`inputs`, `on`,
  `when`, `appear`, `disappear`) and settings, the default never among
  them, and `templateOf` writes them into a template.
- `useWidgetBuilder` — a widget choice with generated input paths on top of
  the form; `add` hands the result to the host and says whether it added.
  `titleOf` (`TitleOf`) is the UI's name for a widget — the palette shows
  it and the search matches it; this package makes no words, so the type
  itself by default.
- `useWidgetSteps` — the same form in steps, for a dialog: `first`, the one or
  two fields that make the widget useful (its `asksFirst`) and whatever it
  cannot do without, then its four parts, each with how much of it is set and
  whether something in it is still needed. `catalogOf` is the choice before
  it: the few widgets most pages need, the others in groups by what they are
  for, and what a typed word finds, the best match first. `livePreview` is the
  picture of the form as it stands (`WidgetPreview` of `@wirework/react` draws
  it). The groups and the steps are names: the words are the UI's.
- `useWidgetSearch`, `usePalettePress` — the palette's search and card
  presses; `browse` opens the whole catalog whatever was typed (a "Change"
  button), and a pick (`picked`) clears the search and CLOSES the catalog at
  once — the focus the picked card still holds does not keep it open.
- `useWidgetForm`'s `missing` — what is still needed before Add or Save, each
  gap by kind (`setting`, `items`, `input`, `reaction`, `action`,
  `condition`) and name, in the order the form shows them; `valid` is
  `missing` empty. A UI says it in words (antd-builder's `stillNeeded`).
- `useWidgetEditor` — the form prefilled from a placed widget.
- `usePageEditing` — the edit session: layout changes, widget edits and
  removals as pure ops replayed over the live trees, committed on Save;
  `wrapCell(cellId, widget)` puts a cell into a new container. `undo` and
  `redo` (`canUndo`, `canRedo`) take back and give back ONE PRESS — what a
  layout library reports of the change just made belongs to the press that
  made it. `hiddenCells` are the cells the page gives this person and their
  layout leaves out, `restoreCell(id)` puts one back where it was
  (`placeCell` of the engine, appended without it), `goesForGood(id)` says
  that one cannot be shown again once it is out and saved — of one that is out
  already, that no version of the page has it —, `placeWidget` adds a
  widget as a change of the session, at the place somebody pointed at when
  there is one (its last argument, from `PageView`'s `onNewWidget`);
  `spotFor(place)` says beforehand where that will be, in the layout engine's
  words. A new widget never gets an id that the
  saved page has, on any level, or that the session has given; nor does the
  container of `wrapCell`. An id it gave that somebody else saved a widget
  under meanwhile stays theirs: the added widget is saved under a free one
  (`page-ids.ts`; `savedId(cellId)` says which — give it to
  `useLayoutNavigation`). `chooseEngine` is an empty layout's,
  and `arrived` names the cell a change brought (`PageView`'s prop). `save`
  answers `"committed"`, `"unchanged"`, `"refused"` or `"invalid"` (a widget's
  form is not finished) — after the last two the session is
  still open, with everything in it. What is typed in the open widget's form
  is one of the session's changes: the `editingCell` carries `typed`, which
  `useWidgetEditor` tells, `taken`, what of it the session has already because
  another change followed, and `asked`, new each time something waits for a
  form that is not finished. `leaveCell()` closes the editor and takes it
  along (`false`: it stays), `clearCell()`, the form's own Cancel, lets go
  what was typed since it was opened, also what is `taken`. A form that adds a
  widget and goes with the session tells `setUnplaced` (`useWidgetBuilder`'s
  `onSetUp`); give `unplaced` to `usePageToolbar`. An open session keeps the
  `target` and the `roles` it was begun with, whatever the input says
  meanwhile: give your toolbar and views those of the `context` this hook
  RETURNS. It does not know WHO is signed in: Save writes into the
  `userViewModels` of the trees as they are then. When another person signs
  in, mount the page anew (a `key`) or end the edit (`cancel()`), or their
  document gets the changes of the one before. The ops
  themselves are `page-edits.ts`, pure functions of an `EditContext` (the
  location, the widgets, the naming, the shown view) and plain trees —
  `changeLayoutOp`, `removeCellOp`, `wrapCellOp`, `saveWidgetOp`,
  `setCellViewOp`, those that bring a cell (`page-cells.ts`:
  `placeWidgetOp`, `restoreCellOp`), and `plannedInput` for the shown layout's plan — so the
  routing by target and location is tested without a hook. With `rewires`
  (optional, for a host's administrators) a widget edit made for a ROLE
  writes the form's wiring into the SHARED template and its settings to the
  role; without it a role's session saves settings only. A session for the
  USER writes the user's own tree and never the shared one, whatever is asked
  of it. The `editingCell` says which it is, and an editor goes by it: its
  `wiring` is `"locked"` where none is written, `"everyones"` where a role's
  edit changes it for everyone. `reachesEveryone` says that such a change
  waits for Save — give it to `usePageToolbar`, whose UI says whom Save is
  for. A host with the page's text gives it `usePageStructure`'s `reach`
  instead: everyone, the other roles and the other pages that Save reaches. `changesBeside` counts what is not the layout's own — a widget's
  settings; a layout that is the saved one again leaves only those unsaved.
  With `at`
  (doc/ADR/0009-containers.md — a chain of containers, `card-1`,
  `tabs-1/tabs.0.content`) the session edits the layout INSIDE a container's
  template, shown as the page under its nested name (`layoutPage`). The
  session is the page's and every layout's inside it: every op remembers
  where it was made, each layout is counted against itself as it is saved, and
  `save` writes them all. Give it `onAt`, the host's setter of `at`: Undo and
  Redo lead to the layout a change was made in, a layout that is not there any
  more leads up, and the end of the edit shows the page — unless the host
  `staysInside`, where widgets are added with no edit open. `place` says where
  one is: `levels` from the page down (`LayoutLevel`: the widget, and which of
  its tabs), `changedIn` (the levels with unsaved changes), `lost` (changes in
  a layout that is gone, which Save would have written and now leaves out),
  `gone`, a new object each time one was led up, and `everyVersion`: why what an
  edit for everyone changed cannot be a new version's alone (`here`, inside a
  container; `inside`, a layout in one was changed, by the whole page's text also
  in a role's edit; `taken`, a tab was taken away). Give it to `usePageToolbar`. Without `onAt` nothing leads anywhere, and
  a host saves or cancels before it changes `at`.
- `usePageStructure` — the shown layout as text (doc/ADR/0033-page-structure-as-text.md):
  given what `usePageEditing` returns, `edit` opens the session on the
  layout's JSON (`open`, `text`; `savedText` is the same layout as it is
  saved, to compare it with), `change` takes what was typed, `goBack`
  shows the page with the change among the session's, `show` leads to the
  text again. A text that says the same as `savedText`, in whatever spacing,
  is no unsaved change, nor is what was done to the layout before it.
  `differs` says whether `text` is another than `savedText`, and `compare` /
  `stopComparing` open and close the two side by side (`comparing`). A text
  the page cannot take has a `problem` (a `StructureProblem` code) and
  `save` answers `"invalid"` — as it does where a widget's open form is not
  finished; the page is shown then, with the form. With the target `"user"` a
  problem is also a cell the page does not give the person there, or not in
  that template (`foreign-cell`): the rule a view file is imported by, and the
  one `hiddenCells` and `restoreCell` go by. `formLost` is the cell
  whose unfinished form `goBack` and `save` would close, since the text leaves
  it out or makes another of it: ask before. `undo` takes the typed text back
  first, `redo` gives it back. Use its `save`, `pendingChanges`, `shownTrees`,
  `undo` and `redo` in place of the session's, and `edit` for the button that
  begins an edit.
  With `wholePage` in what `usePageEditing` is given — a host's administrators,
  as for Export and Import — the text can also be the WHOLE PAGE, every widget
  with its details in its place: `showView("page")` and `showView("layout")` lead
  from one text to the other (`view`), both of one edit. It is offered for
  everyone and for a role that `rewires`, never for oneself: `wholePage` of what
  the hook returns is `"offered"`, `"own"` (locked, for an administrator),
  `"loading"`, `"failed"` or undefined. Its code is loaded when such an edit
  begins; `loadWholePage` asks for it again. Give `usePageEditing` the
  application's `knownRoles` and `pieces` as well: then a role that is not there,
  and what another page made for itself, is a mistake. `pageTextReader` and
  `wholePageText` of `@wirework/builder/page-text` are the same without a hook:
  they take what `importPageFile` takes and no more, and refuse another role's
  part.
- `useBuilder` — the layout being built (the page, or the one `at` a chain),
  its engine choice while it is empty, and placing a widget AT ONCE, with no
  edit open — a container's layouts started empty on the same engine, its
  cell appended tall, and `onAdded` told the id and those layouts so a host
  can open it at once. In an open edit use the session's `placeWidget` and
  `chooseEngine`: they wait for Save.
- `useLayoutNavigation` — moving between the page and the layouts INSIDE its
  containers: given the host's `at` state, the `session` (`usePageEditing`) and
  the `structure`, where there is one, it returns `goTo` (a breadcrumb's step),
  `goUp` (one level up, for whatever else leads back in the host: the
  browser's Back), `editLayout` (for `PageView`'s `onEditLayout`: "Edit
  content" opens the layout inside), `onAdded` (for `useBuilder`: a container
  just placed opens at once), `adding` (whether to offer the palette here) and
  `addAt` (`useBuilder`'s `at`). A move keeps the edit: what is typed in a form
  or changed in the text comes along. When it cannot, nothing moves, `goTo`
  answers `"invalid"` and `held` says why (`HeldMove`) — give it to
  `usePageToolbar`. Where something would be lost (`form-lost`, and `unplaced`:
  a new widget is set up and not added) it has a `goOn`, for after the question. A host in which each layout is an edit of its own gives its
  Save page as `save` in place of `session`: every move saves first, moves
  nowhere when that was refused or invalid, and is to be asked about before
  (antd-builder's `useSaveGuard`). Widgets are added inside a container on the
  shared page only.
- `usePageToolbar` — what the toolbar above a page offers: the breadcrumb
  from the page down to the layout shown (`crumbs`, `goTo`; with the session's
  `place` and a `titleOf(level)` they go by the widgets' names), the engine
  choice, Edit / Save / Cancel with the pending count, the overlay switch and
  where edits go, each lock as a reason. `ownEditLock` is why the person's own
  version cannot be changed while the page still can for others (the page does
  not read what they saved: `personalDocumentLock`).
- `usePageViews` — the page's views: the list with each one's kind, the
  shown one, choosing another, Save as / Rename / Delete / Share / Import and
  the panel they open; `customized` — what is the person's own on this page:
  views nobody named, named ones, settings, or `refused` — and
  `backToOriginal` (`canGoBack`), which drops all but the named ones, and of a
  refused document everything it has for the refused pages. A name an edit gives (`my-own`) is refused
  where a person types one (`reserved-name`); a file that carries one is
  imported under a free one. A UI with words of its own for such views submits
  with `submitUnless(isTitle)`: those are refused too. `chosen` says that
  `shown` was chosen for the role in the open edit, `rolesApart` which roles
  have another page than the shared one. A write that is refused ends no edit: the panel
  says so (`refused`), and `select`, `remove` and `backToOriginal` answer
  `"refused"`.
- `usePageExport` — the whole shared page as a file to download and hand to
  a developer: `canExport`, the panel with the text, `download`.
- `usePageImport` — a page file pasted or picked, checked as a file from
  somebody else, and put in place of the shared page: `canImport`, the
  panel with `problem` or `summary`, `apply`.
- `usePageInstructions` — the instructions for an AI agent that is to
  change the page (doc/ADR/0032-ai-instructions.md): given the
  application's `catalog` (a function that gives the engine's
  `describeCatalog` — asked for when the panel opens), its `recipes`,
  the page's `file` (the one `usePageExport` made) and `handBack` — how the
  answer comes back, in your UI's words —, it makes the text while its
  panel is open: `canExport`, the panel with `text`, `fileName` and `all`,
  `showAll`, `download`. Gated by the edit lock like Export.
- `usePathCombobox` — autocomplete over existing store paths.
