# ADR-0028: An application in storage — exported, imported, upgraded and rolled back without losing what people built

- **Status:** Proposed — not built
- **Deciders:** the product owner

## 1. Decision

An application is one document. A storage keeps every version of it as a
revision that never changes. The operator, who runs the product, moves
the storage to a new data format. Until then a new build upgrades in
memory and writes nothing. A mistake in an upgrade can pause editing,
but cannot lose or silently change what is stored. Files and stored
documents are checked, never trusted. Not built.

## 2. Problem

**Goal.** People build whole applications with Wirework and keep them
for years — in their browser or in a database. Every upgrade of our
product leaves their application as they built it. Their work is never
lost and never changed behind their back. And they can take it out as a
file and bring it back in.

**Context.** What a customer builds is worth more to them than the tool
they built it with. One upgrade that damages somebody's application is
remembered longer than any new feature. And helping a user whose
application was saved three years ago, by a version nobody runs any
more, is the most expensive kind of support.

Today saving writes over the only copy. There is no history and no way
back, and a failed upgrade is saved along with everything else. Of two
people or two tabs that save, the last one wins (ADR-0019, finding 8).
Data in a newer format cannot be read by an older build. Only one page
can be exported and imported (ADR-0011), and the demo keeps nothing.

**Scope.**

- In: a whole multi-page application treated as one thing; keeping it
  safely for years; upgrading it; going back to the previous version of
  our product; getting an application back as it was; two browser tabs
  or two people saving at once; export and import; protection against
  harmful files and data.
- Not in: one user's personal layouts (ADR-0017 covers those); the
  customer's own database and its backups; several people editing the
  same page at the same moment.

**Acceptance criteria.**

- An application is exported as one file and imported again — in place
  of the current one, or as a new one — after the user has been shown
  what will change.
- An upgrade changes nothing in storage until the person responsible
  switches it on. Before that it is tried out on the real data, and the
  result is reported.
- If an upgrade step fails or produces something wrong, the people it
  touches still see their application but cannot edit it until that is
  sorted out. Nothing is destroyed, and nothing is changed without them
  knowing.
- If we go back to the previous version of the product, it shows the
  last state it understood.
- Any earlier state of an application can be brought back.
- Two people, or two tabs, saving at the same time never overwrite each
  other without being told.
- A harmful or broken file is refused, with a reason, before anything is
  done with it.
- A user who comes back after three years opens their application.

What goes wrong over the years, and what this record answers:

1. An upgrade step throws, makes something invalid, or, the worst case,
   makes something valid that is not what the person built.
2. Data nobody imagined: edited by hand, or written by a build with a
   bug.
3. The build goes back after the data went forward.
4. Two tabs, two builds or two people write at once.
5. Storage fails: no room, a browser cleared, half a write.
6. A user comes back after three years.
7. The people who wrote the steps have left.
8. A file, a stored document or its format stamp is hostile.

Nobody can promise that a step will never have a bug. What can be
promised: its mistake never destroys saved work, and never changes it
behind its owner's back. The most it may do is pause editing for the
people it touches, with their application on screen and a way out.

## 3. Details

This is a design. It makes four promises to a person, in this order:

1. The application never destroys what I built: not by an upgrade, an
   import, a rollback or another tab.
2. My application opens after every upgrade.
3. I can go back to any version that today's rules still allow.
4. A file I am sent cannot do more than a page author could.

### Opening and saving

The words:

- The **format** of a document is its stamp `versions`, a number for
  each owner (ADR-0017).
- Its **revision** says which save it is, counted from 1 by the storage.
  A save, an import, an upgrade and a rollback each write a new one. The
  newest one is the **head**.
- A **pin** is the newest revision of each format the document ever had.
  It is never removed.
- The **door** is `upgradeTrees`, the one place that upgrades
  (ADR-0017).

**On open** the head is read.

- A head of a format this build does not read: the newest pin it does
  read is shown, for reading only, and the page says so.
- A head older than what the build writes: it is upgraded in memory
  through the door. The stored revision is not touched. What follows
  depends on the storage's format, see "Upgrading".

**On save** the whole document is written with `base`, the revision this
tab last read or wrote. The storage accepts it only when `base` is still
the head and the document is in the storage's format.

- If somebody saved in between, each page is compared with the revision
  both started from. The pages only they changed are taken, and the
  pages only I changed are kept. The result is validated as one
  document. Nothing is merged inside a page.
- For a page both changed the builder asks: "<name> saved this page
  while you were editing". The answers are "Reload theirs" and "Save
  mine over theirs", and theirs stays in the history.
- A tab of an older build is refused. It says "The application was
  updated — reload" and offers "Download my changes", the page being
  edited as a page file. So no work is lost.
- A failed write goes to the builder's `SaveError`. The page on screen
  keeps the change and says it is not saved.
- An import and a restore write to the storage first and load the page
  from the new head. They never pass through the store on the way.

### The application document

An application is the shared configuration of a host, the application
that uses Wirework: what `viewModels` holds for every page. It has one
shape, in storage and in a file:

```json
{
  "kind": "wirework-app",
  "version": 1,
  "versions": { "wirework": 7, "app": 3 },
  "app": { "id": "operations", "name": "Operations" },
  "order": ["inventory", "orders"],
  "pages": {
    "inventory": {
      "route": { "path": "inventory", "title": "Inventory", "menu": true },
      "templates": {},
      "on": {},
      "widgets": {},
      "roles": {}
    }
  }
}
```

- A page is ADR-0011's page file without its envelope. A save writes a
  widget template to every page that holds it, so it is the same in all.
- `route.path` is relative to where the host mounts the application. The
  host's router reads the routes from the document, and its menu reads
  each page's title and `menu`, in the order of `order`. A menu with
  sections and entries by role stays the host's code (ADR-0025).
- A page that exists only in storage has no code. Its store root starts
  empty, and its `load` reactions bring its data.
- A page's id is permanent. A person renames its title and address.
- `version` stays 1. Another envelope would be another `kind`.
- A user's own views (`userViewModels`) are another document, one for
  each user and application, with its own revisions.
- Neither document holds rows, the session, `app.settings`, permissions,
  or who has which role. It holds configuration only.

The store does not change. `mergeApp` makes the trees the resolver reads
today, and `appFile` cuts them back into the document. `openApp` keeps
the document outside the store, so a host whose store holds one page at
a time, like the playground, saves that page into it. `addPage` and
`removePage` add and remove a page. Its absence from a tree never does.

### The storage port

It is a package of its own, `@wirework/app-storage`, without React:

```ts
interface AppStorage {
  format(): Promise<FormatStamp>;
  list(): Promise<readonly DocumentId[]>;
  read(id: DocumentId, revision?: number): Promise<Revision | undefined>;
  history(id: DocumentId): Promise<readonly RevisionInfo[]>;
  write(
    id: DocumentId,
    next: { document: unknown; base: number | null; cause: Cause },
  ): Promise<Written | Conflict | Refused>;
}
```

- **`write` compares and swaps.** It answers `Written` only when `base`
  is the head. `Conflict` carries the head. `Refused` carries a code:
  `format` (not the storage's format), `too-large`, `read-only`,
  `forbidden` or `no-room`.
- **`format()` is the one format the storage takes.** Moving it is an
  operator's act and not in the port, because a page author's browser is
  given the port.
- **Revisions never change**, and no client removes one. How many are
  kept is the adapter's choice, within two rules its tests check: the
  head and every pin stay, and nothing newer than the head is touched.
- `cause` is `edit`, `import`, `upgrade`, `restore` or `rollback`. It is
  a note for the history, and no right depends on it.
- The adapters are `memoryStorage` for tests, `browserStorage` and
  `httpStorage`. A host tests its own with the suite
  `storageContract(adapter)`, over a storage that fails at the n-th
  call, so half a write is tested too.
- A host calls
  `openApp(storage, { app, user, registry, layoutEngines, migrations })`.
  It opens and upgrades as below, and returns the document, the trees
  for a page, `save`, `addPage`, `removePage`, `history`, `restore` and
  the lock in force.
- The types `EditableTrees` and `SaveTrees` move from the builder to the
  schema package. The builder takes this `save` as it takes a host's
  today.

A host that keeps its own `SaveTrees` has the guarantees of ADR-0017 and
none of this record's.

### Upgrading

`upgradeApp` is `mergeApp`, the door and `appFile`, with a proof of the
result.

**Clean** means three things: no step reported a problem, every document
parses, and validation against today's registries finds no error at a
template, a cell or a reaction that a step changed. An error elsewhere
is reported but locks nothing. A widget the host removed on purpose is
an example: its problem box is for an author to take away.

**The storage's format moves when an operator moves it**, never because
somebody opened a document:

1. The new build is deployed. It shows the upgraded copy and writes
   nothing. Editing is paused (`EditLock` `"update-in-progress"`). Every
   open calls the host's
   `onUpgrade({ document, from, to, clean, problems })`. Builds on the
   old code read and write as before. This is the rehearsal, on the real
   data. Going back now costs nothing.
2. When every report is clean or explained, the operator runs
   `upgradeAll(storage)`. It moves the format and writes every document
   that upgrades clean, with the cause `upgrade`. The revision each came
   from is now a pin. A document it missed is written when it is opened.
3. From then on older builds are refused (`format`) and say "reload".

A host that rehearsed on a copy of its database does step 2 in its
deploy script, and the pause lasts seconds. In a browser the person is
the operator: the build that opens the application moves the format at
once.

**A document that is not clean is never written by an upgrade.** It
shows from the upgraded copy. A piece whose step failed is a problem box
and is not rendered. Editing is locked (`"upgrade-pending"`), and the
lock is reported. There are two ways out:

- The corrected step. It ships as a patch, because the wrong one wrote
  nothing, and upgrades the document from the original.
- **Edit anyway**, for whoever may edit the document. The question names
  the pieces that stay broken. Then the upgraded copy is written, and
  the pin keeps the original.

**A user's own views** are upgraded with the application they lie over,
but checked and written apart. When they are not clean, the user keeps
the shared pages and cannot edit only their own. An entry that matches
no cell is dropped: the upgrade cannot know its kind, and must not stamp
as current what it did not upgrade. The entry stays in the revision
before.

When two tabs upgrade at once, the second takes the head of the first
without a word. Nobody edited anything.

A report's `problems` hold a step's id, a place and a code. They never
hold a value or the text of an exception, because a setting holds a
customer's text.

For an incident a host has a brake: `openApp({ readOnly })`, driven by a
flag at run time. It is an `EditLock` (`"read-only"`), so nothing
changes on screen that cannot be saved, and the storage refuses as well.

### What a step may be

This adds to the four rules of ADR-0017:

- **A released step is frozen.** Its output for every document of the
  corpus is a committed file. (The corpus is a set of documents that
  released builds stored.) A change that alters an output fails the
  build. One edit is allowed: for input on which the step threw or made
  something invalid, because that output was never written.
- **A step imports nothing that changes**, only the verbs and the path
  helpers of the schema package. It must still run when the contract or
  widget it migrates is gone.
- **A format is a set of steps.** The registry refuses a gap in an
  owner's formats when it is sealed. When two teams' steps meet at a
  merge, the second takes the next number.
- **Each owner has its places.** An owner other than `wirework` and
  `app` registers only `settings` and `template` steps. A third party's
  package cannot rewrite a cell, a reaction or a page.
- **Two more verbs** come when an application kept in source first needs
  them: `renamePage(from, to)` and `removePage(id)`, a gap ADR-0011
  knows. They cover the document, its `order` and every user's entry.
  There is no free function over a whole document.
- **An owner is never unregistered.** A package that leaves keeps its
  last format registered. Else every document that names it reads as
  newer.
- **No step is dropped while a browser holds data.** A batch brings a
  database forward, but nothing does so for a browser whose user returns
  after years. Steps are pure, frozen and tested, so they are cheap to
  keep.
- **The verbs test a document's own keys** (`Object.hasOwn`). A key
  named `constructor` is data.

A change that is not additive goes like this:

1. `pnpm migration:new <owner> "<what changes>"` writes the step with
   the next number and its `description`, the corpus folder for the
   format left behind, the stored application for the e2e suite, and the
   line under "The chains" in ADR-0017.
2. The author writes the step from the verbs and commits the outputs
   that `checkMigrations` makes.
3. Somebody other than the author reviews the change of the outputs.
   Only there can a result that is valid and wrong be seen before it
   ships.
4. The release notes say that the format changes. The operator follows
   the three steps of "Upgrading".

### Going back

- **My application.** "History" lists the revisions: when, who, why.
  Restore says which later versions it puts aside. Then it writes the
  chosen one, through today's door and validation, as a new head. A
  version they refuse is not restored, and the dialog says why.
- **The build, before the format was moved.** Nothing was written in the
  new format. The old build reads and writes everything.
- **The build, after it.** The old build shows the newest pin it can
  read of each document. The newer build, when it is back, finds its
  heads untouched.
- **The data, when a release is given up.** The operator moves the
  storage's format back and runs `rollbackAll(storage)`. It writes each
  document's pin as its head, with the cause `rollback`. A document
  edited since its upgrade is skipped and listed. An operator decides
  those one by one, or forces them. Nothing is removed.

A build can read a pin when it reads every owner's number in the pin's
stamp. A document made under the newer format has no pin: the older
build does not open it and says "made with a newer version". The code
that reads pins must be in the packages before a host keeps
applications. It cannot be added to a build that is already in use.

There are no steps down, and a patch release never changes the format
(ADR-0017). The older shape is not computed. It is still there.

### Export and import

**"Export application…"** downloads `<app>.app.json`: the head, with its
keys in a fixed order and on lines of their own, so two exports can be
compared. It has no history and no user's own views. It needs the
permission to edit. A summary first says what the file carries: the
pages, the roles it names and the addresses its tables load from. An
address with a query string or credentials in it is marked.

**"Import application…"** takes a file and shows a plan before anything
is written: the pages added, replaced, removed and unchanged; what
validation warns about; what the file needs and this host lacks (a
widget type, an action, a role); and what the application will do as its
viewer (rule 6 below).

- There are two ways in: **Replace this application**, and **As a new
  application**. Taking one page out of a file is Import page
  (ADR-0011).
- An older file goes through the door. A newer one is refused with the
  reason, and so is one that names an owner nobody registered.
- An import is one write. To undo it, restore the revision before.
- What is stored is cut from the merged trees (`appFile`). It is never
  the file's text, so a key that no schema knows cannot come along.

### Security

The rules. Each new party in them (an application file, what a browser
kept, a format stamp, the storage server, an old revision, a step, a
report) gets a row in the trust table of ADR-0019.

1. **Limits come before anything else** (`APP_LIMITS`, which a host may
   lower): the text (5 MB), the pages (200), the cells of a page and in
   all, the roles and views, the length of a string, the depth of the
   JSON (32) and of a condition. The walks of the door and of the files
   stop at the depth and report it. Every `write` has the same limits.
2. **Names are path segments.** One predicate checks the id of an
   application, a page, a view and a role, before any of them reaches
   `setPath` or a storage key. The storage gives a new application its
   id. It is never taken from a file.
3. **A page writes only what is its own.** A model path in a file is
   under `widgets.`. It is no path another page holds, nor one above or
   below it. Import page checks less today: it refuses a path only when
   something stands there already (`page-import.ts`). So
   `widgets.orders.table.default.on` passes when that template of
   another page has no `on`. This is corrected for Import page too.
   Nothing in a file writes a permission, the session or the order of
   roles. A layer for a role the host does not list is dropped, and the
   plan says so.
4. **Routes stay inside.** A route is made of kebab-case segments and
   `:param`, relative to the mount, without `..` and `*`. Two pages
   whose routes overlap are refused. No file can take the host's own
   addresses.
5. **Nothing of a file runs before Import is pressed.** The plan is
   text, and names from the file are shown escaped. A live preview would
   run the file's `load` reactions as the person who looks at it.
6. **The plan says what the application will do as its viewer.** Import
   refuses a reaction, a write-back or a loader that writes a protected
   root (`app.user`, `app.permissions`, `route`: the list of ADR-0019,
   finding 7, built with this). It also refuses a literal address
   outside the origin. It shows, new ones first and never collapsed:
   every action called on `load`, every other action, every address
   loaded from, and each address that is read from the store when the
   request is made, which no plan can know. One administrator agrees,
   and every later viewer runs it. Until the `scope` of ADR-0005 exists
   this is disclosure, not control.
7. **The stamp excuses nothing.** It is the document's own claim. It
   only says which steps the document still needs. What is removed for
   security is removed by a step, and is also an error of validation in
   the current format. So a document that is stamped current meets the
   rule too. A piece that breaks such a rule, or whose step failed, is
   not rendered and its reactions are not bound, whatever lock is in
   force. A server takes only its own format. So a head stamped far
   ahead, to push everybody onto an old pin, is refused.
8. **A stored document is read as a file is**, each time, through the
   door, the limits and validation. That "we wrote it" is no reason to
   believe it. A head may fail to parse, name an unknown owner or be
   ahead of the storage's format. A person can recover from that, and it
   is never settled in silence: the newest readable revision is shown
   for reading only, with "Restore this version" and "Start over". Start
   over offers the download first, writes a new head and removes
   nothing. What was never a head is never taken up as one.
9. **A restore is a write.** It meets today's door, today's validation
   and today's rule 6, so it cannot bring back what a later rule
   removed.
10. **A browser holds one person's application.** `browserStorage` makes
    its keys from the tenant and the user of the session, and never
    opens another session's. Anybody at that browser profile, an
    extension or one injected script can still read and change it. So a
    host whose server grants roles keeps no shared configuration in a
    browser. `by` and `cause` are shown there as unverified. After an
    incident a host's `epoch` abandons everything kept.
11. **The server is the judge.** It decides who reads and writes which
    document. The adapter is only a client, and the browser is never the
    judge. Its duties are under "In a database".
12. **Steps are code that runs over every document.** A step changes
    only its own owner's shapes, and reaches no network, no store and no
    clock. A batch runs for one tenant, without network, with a time
    budget for each document, and goes on after a failure.
13. **Export and history disclose.** A file holds every role's layouts
    and addresses, and the history holds what was removed since. Both
    need the permission to edit, and the server logs them. An operator's
    audited purge removes a secret that reached a revision. This is the
    only removal of a pin. A report holds no value from a document.
14. **Files are not signed.** A signature proves who sent a file, not
    that it is safe, and every check runs either way. A host that sends
    applications between organisations signs on its server.

Of the findings of ADR-0019 this closes 5 (rule 3) and 13 (rule 1), and
8 for a host that uses `openApp` over a storage that compares, in a
browser or on a server. Findings 2, 3, 4, 7, 9, 10, 11 and 12 stay open.
For that reason an application file is for administrators of one
organisation only. Finding 1 is fixed. It kept a user's own views out of
a backup, because such a file could carry it.

A hostile corpus stands beside the frozen formats. Import and `openApp`
must refuse each of its files or recover from it: one writes under
another page's template, one routes to `..`, one nests a thousand deep,
one names a page `__proto__`, one stamps `{ "x": 999 }`, one sets
`app.permissions` on `load`. A file in it is never edited, and every
finding adds one.

### In a browser

`browserStorage({ tenant, user, epoch })` keeps whole revisions in
IndexedDB. One transaction compares the head and adds the revision, in
every tab.

- The layout of the database has its version in the database's name. A
  new layout is a new database. The data is copied forward once, and the
  old database is kept. An adapter that meets a layout newer than its
  own only reads.
- A write of another tab arrives over a `BroadcastChannel`, and the tab
  says that the application changed.
- When there is no room, the write is `Refused: no-room`, and nothing is
  removed. The bar offers "Download a copy" and "Free space", which
  lists the old versions it would remove, and asks.
- Some private windows have no storage. Then `memoryStorage` is used,
  and the bar says "Not kept in this browser".
- With nothing kept and nothing to open, it offers "Import a file".

**A browser is not a place for years.** Browsers clear a site's storage
on their own, some after a week without a visit. People clear it too,
and it is one profile on one machine. So `browserStorage` asks for
persistent storage. The bar says "Kept in this browser only" and asks
for an export after the first save and after every twenty. A host that
promises years keeps applications in a database. The browser is for
trials, one person's tools and work without a network.

### In a database

`httpStorage({ url, fetch })` is a client. The server is the host's. It
decides with one pure function,
`decideWrite(head, next, session, format)` of
`@wirework/app-storage/server`, which the same `storageContract` tests.
The rest is the host's own:

- **Who.** The tenant and the user come from the session, never from a
  document's id. Users read and write their own views. Page authors
  write shared documents. Operators move the format, run `rollbackAll`
  and purge. `by` is the session's user and `at` the server's clock.
- **What.** It compares and swaps on `base`, takes only the storage's
  format, keeps the limits and only appends. Each user has a quota and a
  limited rate of requests. Only authors read the history and an old
  revision.
- **An audit log outside the store of revisions**: every write, export,
  rollback and purge.
- **With cookie sessions** it checks the request's origin and a token.
- **It runs the door and validation itself** where it can: the engine's
  functions are pure and run in Node. It refuses a document that would
  not open. A server that cannot do this trusts its authors' browsers,
  and says so in its own security notes.
- A server that cuts documents by role for viewers (ADR-0019, finding 7)
  gives the whole document to an author only, and only a whole read is a
  `base`.

`upgradeAll` and `rollbackAll` run in a script of the host. With
`{ dryRun }` `upgradeAll` only reports: how many documents are clean,
the problems of the others, and for each step a sample of what it
changed, as keys and types and never as values. The dry run is done
before every release, also a patch: a rule of validation made stricter
is found there and not by users.

### How a format change reaches production

Each gate stops a different mistake.

- **In the pull request:**
  - the contract guard (ADR-0017): a change that is not additive and has
    no step;
  - `checkMigrations` on the corpus: a step that breaks a rule, alters a
    released output or leaves an error;
  - a second person who reads the outputs: a result that is valid and
    wrong;
  - `pages:check` (ADR-0014) on every page in the source: a shipped page
    left behind;
  - an e2e test that opens stored applications of every format: one that
    no longer opens as a storage kept it;
  - the built playground of the release before, which opens a storage
    that today's build wrote: a pin the older build cannot read.
- **Before the release**, the dry run on a copy: data nobody imagined.
- **At the release**, the pause: everything missed so far, on the real
  data, with nothing written.
- **After it**, "not written unless clean" for the document nobody
  opened during the pause, and the pin for a release that is wrong
  itself.

A host with browsers only has no dry run and no pause. After the pull
request it has only the last two.

`checkMigrations({ migrations, registry, layoutEngines }, corpus)` is in
`@wirework/engine/testing`, for hosts too. It reports an output that
differs from the committed one, a result that does not validate, a door
that changes something the second time, a settings step that does wrong
by `{}` or by one key alone, and chains of owners whose order makes a
difference. The corpus holds what a released build stored: the demo's
own documents, and what a host gives with its values removed. It never
holds what a step's author wrote for the step.

When a wrong step has shipped:

- It threw, or made something invalid. The pause shows it, and nothing
  was written. A patch corrects the step for that input, and the
  document joins the corpus.
- Its result is valid and wrong. The review or the sample shows it, and
  wrong revisions were written. A new step corrects them. `rollbackAll`
  brings back the documents nobody edited since. This is the risk that
  remains: nobody can prove it absent.
- The whole release is wrong. The build goes back: free before the
  format moved, with the pins and `rollbackAll` after it.

A host watches, from `onUpgrade` and the storage's refusals: opens
during a pause, upgrades that are not clean by step and code, pins
shown, conflicts, and refused writes by code. One report nobody can
explain stops the move of the format. Moving it, moving it back and a
forced rollback are for the operator, whom the host's runbook names.
"Edit anyway" and Restore are for the document's author.

### What the bar says

The words are texts of `@wirework/antd-builder` (ADR-0026). The packages
without a UI carry only the lock's code.

- `update-in-progress`: "An update is being finished. Your application
  works; editing is paused for a short while."
- `upgrade-pending`: "Your application is safe and works. <n> pieces
  could not be updated, so editing is paused until a fix arrives." With
  it stand What, Download and Edit anyway.
- `read-only`: "Editing is paused by the administrators."
- A pin is shown: "You are seeing your application as it was before the
  last update. Later changes are kept."

### Names and where the code goes

- `@wirework/schema`: `appFileSchema` (`models/app-file.ts`).
- `@wirework/engine`, all pure: `appFile`, `parseAppFile`, `mergeApp`,
  `planAppImport` and `upgradeApp`. The `problems` of the door and of
  validation get a structure (a code, the page, the cell), which the
  reports and "clean" need.
- `@wirework/app-storage`: the port and all that works on a storage.
- `@wirework/builder` and `@wirework/antd-builder`: `useAppExport`,
  `useAppImport` and `useAppHistory`, and in the bar's ⋯ menu "Export
  application…", "Import application…" and "History…".

If this record is accepted, four things in ADR-0017 change: no step is
dropped while a browser holds data; a pin is shown under "Data this
version cannot read" where there is one; an operator moves the format,
in place of "written back with the next save"; and a step is frozen with
its outputs committed.

### How it is tested

`storageContract` runs against every adapter, with failures injected.
`checkMigrations`, the frozen corpus and the hostile corpus run too. A
tester reads and writes a scenario for each acceptance criterion above,
and for these:

- After a fix, a document that was not clean upgrades from the original.
- The newer build, back after a rollback, finds what it saved.
- Two tabs change different pages, and both are kept.
- A tab of an older build cannot save and offers its changes.
- A browser with no room refuses the save and removes nothing.
- A version that today's checks refuse is not restored.

### Phases

1. **The file.** The schema, `appFile`, `planAppImport`, the limits and
   rules 1–6, with the correction of Import page (rule 3) and the
   protected roots; Export and Import application. It is useful alone:
   an application moves between environments, and an export is a backup.
2. **Kept safely**, in one release, because the readers of pins cannot
   follow later: `@wirework/app-storage` with memory and the browser,
   `openApp`, conflicts by page, History and Restore; all of
   "Upgrading", with the pins, the locks and the structured problems;
   the gates of the pull request, with `pnpm migration:new`. The demo
   keeps its application in the browser.
3. **The database.** `httpStorage`, `decideWrite`, a reference server in
   the demo, `upgradeAll`, `rollbackAll` and the audit log.

### Not in this record

- A backup with a user's own views.
- An application that began as the host's own pages. A page nobody
  changed would take the shipped one. A changed page would stay and
  offer "Reset to shipped". It would work by page and by equality alone,
  and needs a record of its own.
- A draft and a published version, as two pointers at revisions.
- Versions with names, old addresses kept as redirects, and pages loaded
  one at a time from a server.
- Documents generated from the frozen schemas of each format and run
  through the door. That would prove more than the corpus does.

### For the owner to decide

1. **The pause.** Editing stops for users of the new build until the
   operator moves the format (proposed; seconds for a host that
   rehearsed). Or a user's own views are written at once, and after a
   rollback of the build those users see their views but cannot edit
   them. This is the place to change the promise "a mistake can only
   pause editing".
2. **The browser's storage.** IndexedDB (proposed): no limit of 5 MB
   shared with everything else, a real transaction, and out of reach of
   a table's `columnStateKey`. Or local storage, the simplest, which
   holds the head and one pin of a small application.
3. **Who may use Restore, Import and "Edit anyway".** Whoever has the
   permission to edit (proposed), or a permission of its own.
4. **What of ADR-0019 comes first.** Findings 5 and 13 and the protected
   roots of 7 come with phase 1 (proposed). Finding 1 had to be fixed
   before any file carries a user's views, and it is.
5. **How long steps are kept.** Forever (proposed), against the 24
   months of ADR-0017.
6. **How much history** a browser and the reference server keep beyond
   the head and the pins. Twenty revisions (proposed), or by age.
7. **Whether the server runs validation.** Required of every host, or of
   hosts on Node only (proposed).

## 4. Options weighed

**Where an application is kept.**

- A. `SaveTrees` as it is, the rest being the host's business. Dropped.
  Every host invents revisions, the compare and the rollback, or, more
  likely, does not. Finding 8 stays open.
- B. One document and whole revisions. Chosen. The file and the stored
  thing have one shape, one write is the commit, and there are no
  references to clean up. It costs bytes, which IndexedDB and a database
  have. An adapter may share unchanged pages to save some.
- C. A manifest that names a revision for each page. Dropped. Its
  history is cheaper. But page heads conflict with saves nobody
  finished, a clean-up races with a writer, and a snapshot must be kept
  in one format by rule. Its only reason was a local storage of 5 MB.
- D. A log of operations that is replayed. Dropped. Every operation's
  shape becomes a stored format, forever, and opening replays years.
- E. Merging automatically (a CRDT). Dropped. Bugs live in the merge of
  two layouts, and editing together is out of scope.

**How an upgrade is made safe.**

- Whoever opens the application writes the upgrade at once. Dropped. The
  first new build to open a shared application locks every older build
  out. It is right only in a browser, where the person is the operator.
- The operator moves the format. Chosen. The pause is a rehearsal, going
  back before the move is free, and a forged stamp cannot push a server
  ahead. It costs editing during the pause.
- Steps down. Dropped in ADR-0017: they lose data, and every step is
  written twice. A rename alone could be undone, for the documents
  `rollbackAll` skips. That is not worth a second chain.
- Read the new format and keep writing the old. Dropped. With one shape
  in memory, that is a step down at every save.
- "Clean" by a list of errors kept with the data. Dropped. The list is
  the document's own claim, and validation's sentences change. A widget
  removed on purpose would lock an application that no patch could
  unlock.
- Write forward whatever happened, as ADR-0017 does alone. Dropped,
  because a step's failure becomes the stored truth. "Edit anyway" keeps
  it as a person's choice.
- A backup file before every upgrade. Dropped. Nobody presses that
  button. The pin is that backup, made every time.
- Drop old steps. Right for a database with a batch. In a browser it
  deletes the work of a user who returns.

**The file.**

- An archive of folders. Dropped. It cannot be pasted, has no single
  diff, and is a second format. `pageFolder` splits a page for the
  source already.
- A digest in the file. Dropped. It refuses a file edited by hand, which
  a developer and an agent do on purpose (ADR-0014).
- A live preview. Dropped. It runs the file's reactions before anybody
  agreed.
- Taking some pages of a file. Dropped. A template shared by a page
  taken and a page left has no safe answer. Import page does it for one
  page.
- The menu as data in the document. Dropped. It is a second thing to
  migrate, import and secure, for what the host's code and each page's
  `route` say already.

**Risks accepted.**

- A pause and a lock look like bugs to the person who meets them. They
  are chosen over a wrong document nobody notices.
- A host with a database has one more thing to write: five calls. It is
  given the function that decides, and a suite that says when they are
  right.
- History discloses. The permission to edit and an operator's purge
  stand before it.
- A browser can lose everything, whatever is built here. The bar says
  so, and a database is the answer.
- A result that is valid and wrong can only be made rare, by the second
  reader, the sample and the pause. The pin makes it possible to
  recover.
