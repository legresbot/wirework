# ADR-0019: Security — who is trusted with what, and the vulnerabilities found in the eighteen records

- **Status:** Proposed — a review of 0001–0018; finding 1 fixed, the rest open
- **Deciders:** the product owner

## 1. Decision

A review of records 0001–0018 against the code. It writes down who is
trusted with what, lists fourteen findings (one high, six medium, the rest
low) with a fix for each, and proposes four phases. No way was found to run
script. The one HIGH finding is fixed: a person's own view ARRANGES the
cells the page gives them and brings none of its own, so it can no longer
put another widget over the page's data, nor hold a button or a version of
a card that only another role is given. The other thirteen are open;
finding 5 is closed for Import page alone.

## 2. Problem

**Goal.** When a customer's security specialist reviews Wirework, they
ask two questions: "What can a user do that they should not be able to
do?" and "What must our server check?" We want clear, written answers to
both, so that Wirework passes such a review.

**Context.** Nobody has looked at Wirework's security as a whole. Each
design record made its own small decisions, and the gaps between them
were never examined. A product that lets users rearrange pages and
import files is asked these questions before it is bought, and "we have
not checked" loses the sale.

**Scope.**

- In: a list of everybody and everything the application deals with, and
  how far each is trusted; every weak point found by reading the
  eighteen records against the code; how to fix each; in which order.
- Not in: the fixes themselves; an attack test by an outside company;
  the customer's own server.

**Acceptance criteria.**

- One table says, for each party — our developers, the server, a page
  author, a user, a file from somebody else, an answer from a server,
  another browser tab — what it is trusted to do and what the server
  must check.
- Every weak point is listed with the exact file and line, how serious
  it is, and how to fix it.
- What was checked and found safe is listed as well.
- The fixes are grouped into steps that can be released one at a time.

Every candidate weakness was looked for in the code; a finding names the
file and line that carries it. Finding 1 was carried out in a browser,
before its fix and after; so was the reaction of finding 7 that writes the
session's roles, and the link of finding 4. The others are confirmed by reading
the code path; where one rests on how a browser or a library behaves, it
says "not executed".

## 3. Details

### Who is trusted with what

The records assume these without saying them. They are the security model
the findings are measured against.

| Who                                                | May                                                                        | Must not be able to                                                             |
| -------------------------------------------------- | -------------------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| **The host's developers** (code: widgets, actions) | everything                                                                 | —                                                                               |
| **The server**                                     | decide every permission and every row                                      | be bypassed: the browser is never the judge                                     |
| **A page author** (the builder, `editPages`)       | lay out pages, bind widgets, wire reactions to the actions offered to them | reach an action or an address the host did not offer; act as the person viewing |
| **A user** (their own overlay)                     | rearrange, choose views, change settings — for themselves                  | bind, wire, write data the page never wrote, see or do what their role does not |
| **A file from somebody else** (a view, a page)     | be read as data, checked, and refused                                      | carry more than its kind says: a view is a layout, a page file is one page      |
| **A server's answer** (rows, columns)              | be shown as text                                                           | choose a link's target, a cell's kind, markup                                   |
| **Another tab, an older build**                    | read                                                                       | overwrite what it did not load                                                  |

On the USER's row: finding 12 (finding 1 is fixed). On the PAGE AUTHOR's: 2,
3, 4, 7, 9 and 10. On the FILE's: 5, 11 and 13. On the SERVER ANSWER's: 6. On
the last one: 8.

### A personal view arranges what the page gives

A person's own layer — the user overlay, wherever it came from: saved by
the builder, imported from a file, written by hand into what is stored —
says WHERE the page's widgets stand, in which of the page's templates and
with which settings. Which widgets there are, and what each is bound to, is
the page's word.

- **A cell is the page's** when the page has a cell of the same id, widget
  and model AT THAT PLACE. The place is the page itself — every prebuilt
  view of it and the views of the roles the person holds — or one layout
  inside one container: what the container's same setting holds, as the
  widget reads it (its schema's default counts), in the template the
  container is shown in, in each held role's version of it, and in all of
  them laid on together. Any view of the page counts, so a person may bring a
  cell from `compact` into their copy of `default`; moving a cell from the
  page into a card, or out of one, is a change of the page.
- **The id belongs to it.** A role's settings and choices address a cell by
  its id: under another id the same button would come without them.
- **Any other cell is a problem in its place** (`CellProblem` kind
  `foreign-cell`). The widget is not rendered, nothing is bound, no
  reaction runs; the rest of the view works, and an edit takes the cell
  out. That it can be removed is said while the layout is edited, not to
  somebody who cannot. When a page author removes, renames or moves a cell,
  the personal views that still hold it as it was show this note.
- **A template is one the page shows THAT CELL in**, to everyone or to a
  role the person holds: a layout of the page names it for the cell at that
  place, in whatever view, or a role they hold picks it for the cell. With
  any other name — another role's, or one the cell is shown in to nobody —
  the cell falls back to the template the page itself names for it, reported
  the way a missing template is. The rule asks what IS given, never whose
  else a template may be, so what it does not know of is not used. A page
  that leaves the choice to its people names the template in one of its
  views; for a cell inside a container, a role picks it. When a page author
  replaces a cell's template, personal views follow, without the settings made
  for the old one; those stay in the document.
- **While the roles are not known**, a cell that some role would give is
  told apart (`awaiting-roles`): its place says that it is for a role and
  that the roles are not known, and advises nothing. A session that has not
  answered must not make somebody delete their own widget.
- **A layout that a widget makes in its CODE** stands in no template. It is
  the page's as it is while the person has no setting of that widget; once
  they have one, the layout may be made of it, and its cells are not the
  page's. A container whose content people may arrange, or whose settings
  they may change, holds its layout in a setting named in `contains`.
- **Role layers and the shared page are exempt**: page authors write them,
  and a role's view adds widgets on purpose (ADR-0012).
- **It is decided in resolution.** The page, the layouts inside its
  containers, the builder — with it Import, the layout edited as text
  (ADR-0033) and a hidden widget shown again (ADR-0026) — and boot validation
  ask one function (engine `given.ts`). The
  personal layer carries where it is being read — on which page, in which
  container, with which roles (`Layer.own`, put on by `overlayLayers` and
  narrowed by `innerOverlays`) —, also while a layout inside a container is
  opened as a page of its own; a stored document cannot say it — the schema
  refuses the key. **It holds for a layer that carries it:** a host that builds
  the list of layers by hand, without `overlayLayers`, has the person's layer
  read as a page author's.
- **A document the page refuses is refused for everybody who reads it.** A
  personal document is refused WHOLE when it is not what the schema says —
  wiring among a widget's settings, a key nobody knows — or of a format this
  version does not read (`checkOverlay`). The check stands where the layers
  are made (`overlayLayers`): such a document makes no layer, for the page,
  for a layout inside a container opened with "Edit content", for the list of
  views, Save as, Share and Import. What a page's plan was read through goes
  with it (`ResolvedPage.overlays`), and the layouts inside its containers
  are read through the same.
- **Such a document is kept and not written over.** The page shows without
  it and says why, inside a container too; "Customize for me" and the list of
  views are locked (`EditLock` `"refused-data"`, `"newer-data"` for a
  format from later), because an edit would be saved and never shown. The
  way from a container back to the page, and editing for a role or for
  everyone, stay open.
- **The person may give it up, and nobody else.** Otherwise they would be
  locked out of their own pages for good. The way out (ADR-0026) is on every
  page and asks first, naming the pages it is about: everything stored for the
  person there is deleted. It takes the parts of ALL the pages that are refused
  out UNREAD, also of one the application no longer has, and leaves everything
  else as it is stored (`withoutRefusedPages`). It is offered only where it is
  a way out: the document is read afterwards. So these stay locked: a document
  of a later format, which nobody here can read and the write path keeps
  (ADR-0017), and one with a fault outside its pages.
- **A view file is refused at Import** when it holds such a cell, one in such
  a template, or a layout for a template its container is not shown in, naming
  the first: a file is taken whole or not at all. It is held to what the people
  it is imported for are given — "Only me": the person's roles; a role: the
  roles up to it; everyone: the shared page. A layout for a container inside
  another is held to the outer one as the file's view names it: one for a
  template that only another version of the outer container shows it in is
  refused too, although the builder can write such a file where two views show
  the outer container in different templates.
- **A layout edited as text is refused in the same way** (ADR-0033): in a
  person's own view the text is not taken with such a cell, or with one in
  such a template, and names the first. One the view holds already may stay, so
  that the rest can be edited and it can be taken out.
- **Boot validation does not know who is looking**, so it reports a personal
  view's cell that no role at all would give — as an error, like every cell
  that cannot be shown: `ok` is false for a personal view that still holds a
  widget the page no longer has. A template that no role is shown the cell in
  is a warning that says how to offer it. What only some role is given is not
  reported.

The rule reads the session's roles from the store. A page author's reaction
can still write them there (finding 7), and the server decides in any case.

### Rules the fixes follow

- **Finding 1 was an error in the model, not a bug.** Wiring was defined as
  three KEYS, and then layouts were allowed where settings were. The
  repair is in the model — a personal layout is an arrangement of the cells
  the page gives — and in resolution.
- **Protected roots (finding 7) belong beside the configuration roots:**
  one list, one refusal.
- **Chosen, never typed.** Findings 2, 3, 5 and 7 share one pattern: a free
  string where a host should have offered a choice. Anything in
  configuration that reaches outside the page — an action, an address, a
  storage key, a store root — is chosen from what the host registered.
- **One predicate, two places.** The origin check, the model-path check
  and the storage key are each one function, used at the schema and at the
  sink, or they drift.
- **The browser is made honest, not a judge.** The server decides; the
  fixes to findings 1 and 7 do not change that. It is said on the first
  page: today the builder lets a host's team believe a `when` hides
  something.
- **Every fix is a rule that fits in a line** — "an address is checked by
  resolving it", "a file writes under its own page", "a personal view brings
  no widget of its own".

### How the fixes are tested

- Each finding becomes a scenario that fails today and a unit test of the
  rule.
- What is marked "not executed" is run first: a view with a tracking icon,
  a redeploy with two tabs.
- One standing test: a corpus of HOSTILE documents that resolution,
  validation and Import must refuse
  (`packages/engine/src/__tests__/hostile/`): a page, personal views that
  place a control over an echo or take another role's button — on the page,
  inside a card, in tabs, two deep, under a borrowed id — or choose a
  template the page does not show them that cell in, and view files that do
  the same; and personal documents that are refused whole
  (`refused-documents.json`). An entry is added, never edited to make a test
  pass. A page file that writes `roles` and a view with a tracking icon join it
  with findings 5 and 11.
- Finding 1 in the browser: `e2e/features/own-view.feature`.

### Phases proposed

1. **What a user can do.** Finding 1, the trust table in the root README
   and the hostile corpus: built. Finding 7 (protected roots) is what is
   left, and next: it needs a way for the host's own code to write what a
   page may not.
2. **What a file and a row can do.** Findings 4, 5, 6, 10, 11, 13 and the
   small ones of 14: each a rule and its test.
3. **What a page author can do.** Findings 2, 3 and 9 with ADR-0005's
   `scope` built: actions and addresses offered by the host, destructive
   ones never on `load`. Finding 8 with a revision in `SaveTrees`.
4. **Before they are built:** ADR-0011's write-through and ADR-0014's
   check take the guards named under "Two designs not built yet".

The least code that closes the most of what is open is four small changes:
protected roots (7), the address check (4), the page file's paths in
`mergePageFiles` (5), the CSV apostrophe (6).

### For the owner to decide

1. Whether finding 7, the rest of phase 1, goes before any other work.
   Proposed: yes.
2. A user's own layout is restricted to the page's own cells, role layers
   exempt — built as proposed. Users allowed to place widgets from a list
   the host offers would be an addition to that rule, not another one.
3. Whether the browser should hold other roles' pages at all (finding 7):
   keep sending every role's entry and document it, or have the host send
   each session its own.
4. The CSV export neutralising formulas by default (proposed), or only as
   a setting.
5. Whether what is marked "not executed" is tried in a browser before its
   fix is scheduled. Proposed: yes; it is an hour.

## 4. Options weighed

### Alternatives weighed

- **Closing finding 1.** Restrict a user's own layout to the cells the
  page gives them — built. ADR-0003 already forbade a user adding a widget;
  what a person's document loses is a template the page shows nobody in that
  cell. A ROLE's view adds cells on purpose (ADR-0012) and is
  written by page authors, so the rule is for the user's overlay and for
  files, not for role layers. The alternative — widgets from a list the
  host offers — is the owner's point 2.
- **A template that records the KIND it was written for**, and a cell of
  another kind refused. Not needed for this: the widget is part of what a
  cell is matched by, so a personal cell cannot change the kind. It would
  also catch a page author's own mistake, at the price of a new field in
  every stored template and a guess for the old ones.
- **Refuse only a template that another role is SEEN to use.** Refused: the
  use may be in a widget's template, under another cell's id or in code —
  or not be there at all, where the server sends each session its own roles
  only —, and what the search misses would be shown.
- **Refuse such a view when it is SAVED**, in the builder. Refused: the
  builder is one writer of the personal document among several, and what is
  stored already would keep working.
- **Drop the foreign cell in silence, or ignore the whole view.** Refused:
  the first leaves a hole nobody can explain or remove, the second takes a
  person's whole view for one cell a page author renamed.
- **Signed templates, capability tokens.** Refused: nobody would read it.
- **Findings 2 and 3 fixed here.** No: they need ADR-0005's `scope` built,
  not an improvised rule (phase 3).
- **The order.** Finding 1 first: there the records' own words were wrong.

### The findings

| #   | Finding                                                                         | Severity | Who can use it                            |
| --- | ------------------------------------------------------------------------------- | -------- | ----------------------------------------- |
| 1   | FIXED — a user's own layout placed any widget over any template                 | High     | it was any user; whoever sent a view file |
| 2   | Any action on any event, as the viewer (confused deputy)                        | Medium   | a page author; a page file                |
| 3   | A table loads from any URL, into any store path                                 | Medium   | a page author; a page file                |
| 4   | "An address of the application" accepts a tab: a link leaves the origin         | Medium   | a page author; a page file                |
| 5   | A page file writes anywhere in the tree when MERGED (Import page refuses it)    | Medium   | whoever sends a developer a page file     |
| 6   | The CSV export writes live spreadsheet formulas                                 | Medium   | anyone whose text reaches a table row     |
| 7   | Permissions and roles are writable store data; all roles' pages reach all users | Medium   | a page author; a page file                |
| 8   | "Newer data is never overwritten" holds for one browser tab only                | Low–Med  | a second tab, a rolling deploy            |
| 9   | An input's `pattern` is a regular expression from configuration                 | Low–Med  | a page author; a page file                |
| 10  | A table setting names any localStorage key to overwrite                         | Low      | a page author                             |
| 11  | FlexLayout's own document passes unchecked                                      | Low–Med  | whoever sends a view file                 |
| 12  | A cell may leave its box and cover the application                              | Low      | any user's view; a shared view file       |
| 13  | No limits on the size or depth of what is imported or stored                    | Low      | whoever sends a file; a stored document   |
| 14  | Smaller ones: a dialog that cannot close, error text shown as is, and four more | Low–Info | —                                         |

#### 1. A user's own layout placed any widget over any template — High, fixed

- **Where it was.** The overlay's settings may not hold the keys `inputs`,
  `on`, `when` (`packages/schema/src/models/user-view-models.ts`), but they
  may hold a layout (a card's `content`), and a user's `templates` are
  whole page templates. A cell is three free strings — widget, model path,
  template name (`models/page-template.ts`) — and resolution looked the
  widget and the template up independently. A control writes back to its
  bound path by default.
- **What went wrong.** The demo's FlexLayout page echoes the session's
  roles (`widgets.flexlayout.sessionRoles`, bound to `app.user.roles`) —
  also a valid `multi-select` template. A user's view with that widget over
  that model and the setting `options: [{ "value": "admin" }]` was a
  dropdown that wrote the roles; the page was then read through the admin's
  layer. The same way a user placed another role's button in their view, or
  chose another role's template for a card the page gives them. A shared
  view file carries a layout, so a colleague could send one. On a host that
  trusts the page it was privilege escalation.
- **Now.** "A personal view arranges what the page gives", above.

#### 2. Any action on any event, as the viewer — Medium

ADR-0005's `scope` is not built: a handler gets the event, the store and
the arguments — no page, no caller (`packages/engine/src/reactions.ts:144`)
— and resolution only asks whether the action exists. A page author who is
not an admin wires `runs/delete-selected` to the `load` of a shared page;
it runs under the session of the admin who opens it.
**Fix.** Build `scope`: an action declares what it is (`destructive`,
`needs a gesture`); resolution refuses a destructive one on `load` and on
any event that is not a person's click; the builder offers an author only
the actions their own roles may wire.

#### 3. A table loads from any URL, into any store path — Medium

`table-view/load` takes `url: z.string().min(1)`
(`packages/table-view/src/view.ts:48`) and posts to it (`api.ts:72`);
`into` is any string (`loader.ts`); the view is read back from the store
(`<into>.view`), where a reaction may have changed its URL. A page sends
what a user filters by to another origin and shows that origin's rows, or
posts with the user's cookies to any endpoint; `into: "app.user"` writes
into the session's data.
**Fix.** `url` is an address of the application (finding 4's check) or one
of the prefixes the host's transport allows; `into` is a data path outside
the protected roots (finding 7); the view is kept where reactions cannot
write, or checked against the declaration on every request.

#### 4. "An address of the application" accepts a tab — Medium

`appPathSchema` is `/^\/(?![/\\])/`
(`packages/widget-contracts/src/table-cell.ts:24`): it looks at the second
character only. A browser drops tabs and line breaks from a URL, so
`"/\t/evil.example/x"` passes and leads to `//evil.example/x`. The check
guards a link cell's `to`, the `follow` decision (`use-table-rows.ts`), the
fact sheet's links and the demo's `nav/go` / `nav/follow`. Row values
cannot do it (slots are URL-encoded); it takes the `to` literal. On a
plain click the demo's router refuses such a path, so the page stays;
opened in a new tab, the link leaves for the other origin.
**Fix.** Decide by resolving: the address, resolved against the
application's origin, must have that origin; no control character or
backslash anywhere in it.

#### 5. A page file writes anywhere in the tree when merged — Medium

A page file's `widgets` is a map from ANY key to templates
(`packages/schema/src/models/page-file.ts`). Import page refuses a model
path outside `widgets.` and one at, above or below a template the page did
not hold (`importPageFile`, ADR-0011). A developer's `mergePageFiles`
(`packages/engine/src/pages-file.ts`) does not: it writes each with
`setPath(viewModels, model, …)`. `pages.settings`, `roles.admin`, another
page's template are accepted, and replacing what the application had
reports nothing. A file named "inventory" rewrites the admin's settings
page.
**Fix.** The two rules of Import in the merge too; `page` is a kebab-case
name and `route.path` an address of the application, a duplicate path
refused.

#### 6. The CSV export writes live formulas — Medium

`csvField` quotes a value for a comma, a quote or a line break and nothing
else (`packages/antd-widgets/src/cell-range.ts:107`). A row whose text
starts with `=`, `+`, `-` or `@` — a run's name somebody typed — is a
formula when the export, or the copied text, lands in a spreadsheet.
**Fix.** A field that starts with `=`, `+`, `-`, `@`, a tab or a carriage
return is written with a leading apostrophe — on by default, a setting to
turn it off for a host whose data is numbers.

#### 7. Permissions and roles are writable data in the browser — Medium

Only `viewModels` and `userViewModels` are protected from reactions
(`CONFIG_ROOTS`, `packages/schema/src/contracts/names.ts`).
`{ "set": "app.user.roles", … }` and
`{ "set": "app.permissions.editPages", "value": true }` are ordinary
reactions; a loader's `into` or a control's write-back reaches them too —
and the edit lock and the role layers read those paths. Also, a page's
tree carries every role's entry for every session
(`apps/playground/src/pages/index.ts`): a QA user's browser holds the
admin's table address. ADR-0012 says a role layer "is a user interface
arrangement, not access control" — one sentence in one record.
**Fix.** A host declares PROTECTED data roots (`app.user`,
`app.permissions`, `route`) that no reaction, write-back or loader may
write — refused in the schema and in `store.set`. Every package README
that reads a permission says: the server checks again. A host that must
not disclose a role's pages sends each session only its own roles'
entries.

#### 8. "Newer data is never overwritten" holds for one tab only — Low–Medium

The write path refuses to write over a tree whose stamp it cannot read —
the tree as THIS TAB loaded it (`packages/builder/src/use-commit.ts`);
`save` gets the whole tree with no stamp to compare and no revision. A tab
of the older build that loaded before a newer build saved overwrites it;
so does any client that does not use the builder. Also: an owner nobody
registered (`{ "x": 2 }`) or a malformed stamp reads as "saved by a newer
version" — overlay ignored, editing locked, no way out in the user
interface (`stampProblem`, `packages/engine/src/migrations.ts`);
`mergePageFiles` reports files of different formats and merges them anyway
under the older stamp; `parsePageFile` never asks `stampProblem`.
**Fix.** `SaveTrees` carries what the client loaded (the stamp and a
revision) and the host's server refuses a write not based on what it holds
— a duty stated in the builder's README, the demo doing it. An unknown
owner is its own, recoverable, problem; "discard my views and start over"
is an explicit action. A merge of differing formats returns no tree.

#### 9. An input's `pattern` freezes the tab — Low–Medium

`new RegExp(pattern).test(value)`
(`packages/antd-widgets/src/validation.ts:47`) runs while rendering and on
every keystroke (`hooks/use-input.ts`); `pattern` is any string and boot
validation does not look at it. A pattern that backtracks without end,
with a value at the bound path, freezes every viewer's tab. A user's
overlay can set it, against themselves only.
**Fix.** A length cap on the pattern and on the value tested; patterns
checked at boot validation and refused when they nest quantifiers; never
evaluated during render.

#### 10. A table setting names any localStorage key — Low

`columnStateKey` is any string, used as the key as it is
(`packages/antd-widgets/src/column-state.ts:77-78`); the table writes its
column state there or removes it. Pointed at the application's own key — a
token — hiding a column signs the user out. It cannot read anything.
**Fix.** The configured key is always written under `wirework:columns:`,
and is letters, digits, `.`, `:`, `-`, `_`.

#### 11. FlexLayout's own document passes unchecked — Low–Medium

The engine validates the model as "an object with a layout"
(`packages/engine-flexlayout/src/schema.ts`, `.passthrough()`); the library
reads far more. A tab's `icon` is rendered as an image address: a shared
view can report every opening of the page to the sender's server. It is
also ADR-0017's one third-party shape in stored data. _Not executed: the
library's rendering of `icon` was read in its built file._
**Fix.** The engine owns an allow-list of what a node may say — type, id,
weight, selection, name, children — and drops the rest when a template is
resolved and when a view is imported.

#### 12. A cell may cover the application — Low

flex-rows takes `fixed`, `inset-0` and `z-[99999]`
(`packages/engine-flex-rows/src/classes.ts`): a user's view, or one they
were sent, lays a widget over the host's whole window — a false sign-in
form in the application's frame. No CSS can be injected: values go through
React's style object one property each. (css-grid writes a track size it
has itself reported as invalid — harmless in a browser, unescaped markup
on a host that renders on the server. _Not verified: the repository has no
server rendering._)
**Fix.** The page's root contains its cells (`contain: layout paint`), so
`fixed` means "within the page"; an arbitrary `z-[…]` is refused; css-grid
writes only the tracks that pass its own check.

#### 13. No limits on what is imported or stored — Low

A pasted view is parsed whatever its size. The door's walks
(`migrations.ts`: `mapObjects`, `cellsIn`, `mapReactions`) and the page
file's (`mapCells`) recurse without a bound and without a `try`; the
condition parser recurses per parenthesis (`expressions.ts`); a view's
NAME is not checked against the path grammar, so `__proto__` reaches
`setPath`, which throws. Each is a crash, not a breach: a page that will
not open, an Import that shows nothing. _Not executed: whether a browser's
JSON parser lets a document nest deep enough._
**Fix.** Import caps the text, the cells and the nesting; the walks stop
at a depth and report "nested too deep"; the door catches and hands the
document back as unread; a view's name is a path segment.

#### 14. Smaller ones — Low to Info

- **A dialog that cannot be closed.** Closing only emits `changed`; wiring
  that keeps `open` true leaves a modal over the application
  (`hooks/use-dialog.ts`). Fix: validation warns when `changed` does not
  write the `open` path.
- **Error text shown as it is.** A failed code load shows the import's
  message — usually the chunk's address — and a crash its own
  (`packages/react/src/lazy.tsx`, `WidgetErrorBoundary.tsx`). Fix: a
  sentence for the user, the detail to `onError`.
- **An action without `params` takes its arguments unchecked**
  (`reactions.ts:122`). Fix: `params` required at registration.
- **A tag's tone is looked up through the prototype**: a server value
  `"constructor"` finds a function (`table-cell.ts:59`). Fix:
  `Object.hasOwn`.
- **The demo's "reset every setting" checks no session**
  (`settings/reset-all`, `apps/playground/src/demo/install.ts`), against
  ADR-0012's own rule.
- **The demo's test hooks are in its production build**
  (`window.wireworkSavedViews`, `wireworkHoldAnswers`, `wireworkFailCode`,
  `wirework.*`), and `boot.ts` is offered as a host's template. Fix: behind
  `import.meta.env.DEV`.

#### Two designs not built yet

- **ADR-0011, the dev-server write-through.** Its guards are a name
  pattern, the schema, a size limit and "dev only". Missing: a check of
  the request's origin and a token (any web page open in the developer's
  browser could write page files, with reactions, into the working tree);
  that the body's page is the page in the address; finding 5's restriction
  before anything is written. A shared authoring deployment is a
  development server reachable by admins, and "Propose" commits with the
  server's own token for whoever is signed in.
- **ADR-0014, pages written by an AI agent.** `pages:check` proves a
  page's shape, not its intent: findings 2, 3, 4, 9 and 10 all pass it.
  The catalog an agent reads is generated from registry descriptions — a
  third party's widget package included —, a way to give the agent
  instructions. The check takes this record's fixes; the catalog marks
  descriptions as data.

### Checked, and safe

- **No script, no markup, no code chosen by data.** No
  `dangerouslySetInnerHTML`, `innerHTML`, `eval` or `new Function` in any
  package or the demo. A lazy widget's `load` is a function in code; a
  page only names a registered widget. Conditions are a hand-written parser
  over named checks (`packages/engine/src/expressions.ts`).
- **Prototype pollution.** `getPath`, `setPath`, `deletePath` and
  `deepMerge` refuse forbidden segments and read own properties only.
- **A server's answer cannot aim a link or pick a cell's kind.** Slots are
  URL-encoded (`table-cell.ts:74`); a column's `cell` is the page's word
  alone; the answer is parsed by a schema; everything renders as React
  text.
- **An overlay cannot carry the wiring KEYS**, and an invalid one is
  ignored whole, by everybody who reads it, with a note. The keys are not the whole of wiring: a
  layout is held to the page's cells as well (finding 1).
- **Reactions cannot write the view models** (`io.ts`, the store's `set`).
- **Layouts nest four deep, at render and at validation** (`nesting.ts`).
- **Stored column state is read through its schema** (`column-state.ts`).
- **"Sign in as" is the demo's**, in no package.

### Risk to watch

The newer-data guard of ADR-0017 looks like protection and is one tab deep
(finding 8). ADR-0017 should say so before a host relies on it.
