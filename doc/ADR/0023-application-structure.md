# ADR-0023: The structure of an application that uses Wirework — the demo as the reference

- **Status:** Proposed — partly built by ADR-0029
- **Deciders:** the product owner

## 1. Decision

Proposed; the owner has not chosen. An application that grows to forty
pages is divided into areas: a part of the product that one team owns.
What two areas use is in `shared/`, and a lint rule stops one area from
using another. An application of up to about fifteen pages keeps a
page's description in the page's folder and its code in folders by kind.
ADR-0029 has since built parts of this, some differently.

## 2. Problem

**Goal.** A team that starts using Wirework knows how to organise their
project: which folder is for what. The structure still works when the
application has forty pages and several teams. Our demo application is
the example they copy.

**Context.** Whether we plan it or not, customers copy the structure of
our demo. The demo grew one page at a time. One file sets everything up
for all pages, and the parts of a single page are spread over six
folders. With eight pages nobody notices. With forty pages and three
teams it means conflicts in the same files every day, and nobody knows
where a new thing belongs.

**Scope.**

- In: what a page's folder holds; where the logic, the widgets and the
  styles of one page go, and where shared ones go; how the menu and the
  pages' addresses are defined; what a large application needs from us
  on top.
- Not in: the structure of the library itself; the exact way a page's
  own code is switched on (ADR-0029).

**Acceptance criteria.**

- For every kind of thing an application has there is exactly one place,
  and a new developer finds it without asking.
- Adding a page means working in that page's folder and adding one line
  to one list.
- What two teams share lives in one clearly named place, and an
  automatic rule checks who may use what.
- The demo follows the chosen structure, and all its automated tests
  pass.
- There is advice for a small application (about fifteen pages) and for
  a large one (forty).

There are five questions: the page's folder, actions, widgets, styles,
and the menu with the addresses. Each has three answers. Because one
answer limits the next, they are also put together as three whole
structures.

What the engine fixes, whatever the folders:

- Widgets and actions are registered for the whole application when it
  starts. The builder offers each on every page. Nothing is "of one
  page" to the engine.
- The name of an action or a widget type is stored data. A new name is a
  migration (ADR-0017).
- A page's id is its folder's name, and its stored data stands under it.

## 3. Details

### What ADR-0029 has changed

ADR-0029 has built a layout for the demo: `common/` holds what every
page may use, `pages/<page>/` holds what one page uses, and each has one
list, `pieces.ts`.

- It is meant to take the place of this record's answers for actions,
  widgets and styles, and of its refusal to put a page's code with the
  page.
- It has built from this record: `page.ts`, with a page's first data and
  what runs when it opens; a folder for each widget; and the folder
  `host/`, whose start (`boot.ts`) gets no new line for a new page or
  piece.
- Not built from this record: a `boot.ts` that imports nothing of the
  demo, `devtools/`, a place for the shell, the navigation, the areas,
  the lint rules and the needs of forty pages.

Whether ADR-0029 replaces these answers for good is a point for the
owner there. The menu now has submenus and entries by role (ADR-0025).

### Proposed

- Areas, for an application that will reach forty pages. The demo would
  have three. It is the only structure whose rule, "what a team owns",
  stays true as pages are added. Structure 1 ends there too, on a harder
  road.
- Structure 1, for an application that stays under about fifteen pages
  with one team. It is also the first step to areas: most of the split
  is the same.
- Structure 2 at no size. Its rule contradicts how the engine treats
  names, and it costs more with every page.

### Areas

Not built. **An area** is a part of the product that one team owns: its
pages, the actions behind them, the code that talks to the server, and
the widgets only it needs.

```
src/
  host/  devtools/  theme.ts  wirework.css
  install.ts         the list of areas, a line each
  navigation.json    the menu, a line for each page
  shell/             the frame around the pages
  shared/            what two areas use, and nothing else
  areas/
    runs/            index.ts actions.ts predicates.ts api.ts
      widgets/
      pages/         pagination/ infinite-list/ run/
    account/
    showcase/
```

- An area imports `shared/` and the library, never another area.
  `shared/` imports no area. A lint rule checks this. A page imports
  nothing: its JSON names actions and widgets, also those of another
  area, and the names are checked.
- `page.ts` is the only code of a page: the data it starts with, what
  runs when it opens, a check of its address's parameters, and its
  bridge, `connect(bus, store)`: code that turns an event of the page
  into data.
- Names do not change when files move. The first part of an action's
  name is its area's subject (`runs/…`). A page's id is its folder's
  name and unique in the application: the start refuses two. Its address
  is in `page.json`.
- Code moves to `shared/` when a second area needs it, not a second
  page.
- A new page is a folder and one line in `navigation.json`. A new area
  is one line in `install.ts`.
- An area can become a package of its own without a change inside it.
- The weakness: a page that serves two areas goes to the one whose team
  owns it, and that is a judgement. For seven pages three areas are more
  folders than the demo needs. It costs about four days.

### What forty pages need whichever structure is chosen

These are needs of the host and the engine, not of the folders. Only the
submenus of point 9 are built.

1. A page's files loaded when it opens. Today every page's JSON is in
   the first download. The check of saved views, which needs all pages,
   must then move to the opening of a page.
2. Every page checked in the build. A page is fully checked only when it
   opens, and nobody opens forty. `pnpm pages:check` (ADR-0014, not
   built) would do it, and a `check:actions` would find a call to an
   action nobody registered and an action nobody calls.
3. Lists of pages made from the folders, never kept by hand.
   `navigation.json` is the one list a person writes.
4. `scope` on actions (ADR-0005, phase 4). With eighty actions the
   builder's list is unusable. And that any page can call any action for
   the person who looks at it (ADR-0019, finding 2) is then no small
   finding. An area's `install` is where its actions would get their
   scope.
5. A rule for the names in the store. A page's data stands under the
   page's id, what an area shares under the area's name. The start can
   check it. In the demo two pages both start `demo.counter`.
6. Actions loaded late. A widget's component can be (ADR-0018), an
   action's code cannot. This needs a record of its own.
7. One template used by many pages. A table's columns are copied into
   every page that shows them. This needs a record of its own.
8. One chain of migrations for several teams. The application's data
   format is one number (ADR-0017), and two areas that add a step in the
   same week collide. Either the pull request that merges first takes
   the number, or each area has its own. That is for ADR-0017 to say.
9. A menu with depth: sections, submenus and a search for thirty-five
   entries. ADR-0025 has built submenus.

### How it is tested

No scenario would change, because the tests find pages by address and
test id. New checks would join `pnpm check`:

- the lint rule for areas;
- a lint rule for a widget's folder: only its `index.ts` and
  `contract.ts` are imported from outside;
- `check:actions`.

The start would refuse a `navigation.json` with an unknown page or the
same page twice.

### Consequences

- The package `view-data-models-examples` would no longer hold the
  demo's list of pages and their first data. It would keep the people,
  the servers' data and the broken examples for the tests.
- `boot.ts` would get the pages and the installer as arguments, and
  import nothing of the demo.
- `route.menu` would leave `page.json`. The menu would be a file of the
  host. Import page ignores the field already.
- New names for `reset-counter` and `log-event`, and removing
  `clear-selected-run`, would be a new data format of the demo
  (ADR-0017), because a stored page may name them.

### Phases

1. `src/` divided into `host/`, `devtools/` and the rest; a `boot.ts`
   without the demo; `page.ts`.
2. Actions by namespace, and `check:actions`. The action nobody calls
   (`clear-selected-run`) and the presets file nobody loads are removed.
3. A folder for each widget, and its lint rule.
4. `theme.ts`, `wirework.css`, and each style beside its owner.
5. `navigation.json`, then pages loaded when they open.

ADR-0029 has built `page.ts`, the folder `host/` and the folders for
widgets. It files an action with the page that uses it or in `common/`,
not by namespace. The rest is not built.

### For the owner to decide

1. The structure: 1, 2 or 3, with areas for forty pages, or another mix
   of the answers below. With areas: are `runs`, `account` and
   `showcase` the right three? Do pages stand inside their area, or all
   in one `pages/`?
2. The three action names without a namespace: renamed now, or left?
3. `scope` on actions: built with this, or only the check by a script?
4. Can the demo's one bridge, the code that reacts to a selected row, be
   a plain reaction of the page? Then the demo needs no bridge at all.
   Not tried.
5. May a page have a stylesheet of its own, limited to the page?
6. The menu: an entry hidden from a role by a condition in
   `navigation.json`, by a list from the server, or both?
7. An unknown address, or a parameter that fails its check: to the first
   page, as now, or a message "no such page"?
8. Names of widget types: plain (`status-badge`) or with a prefix
   (`demo-code-editor`)? Before teams copy them, since a new name is a
   migration.
9. Unit tests in the application, or scenarios as its only proof?
10. May a host name the CSS animation of an appearance itself? Now it
    must write in the library's `ww-` names.
11. Which of the nine needs come with this, and which get records of
    their own?

## 4. Options weighed

### What there is

This was the demo when the structures were weighed. ADR-0029 has changed
much of it since.

- The parts of one page were in six places, and adding a page touched
  five places in three packages.
- One file of 280 lines, `install.ts`, registered everything and built
  the test servers too. The code a customer should copy could not be
  told from the demo's.
- Most actions are called by one page, but are named after what they are
  about (`runs/retry`). So they survive when a page gets a new name.
- One widget was spread over three folders.
- A widget's template cannot be shared by pages.
- The stylesheet mixed the frame, the pages, an animation and the tools
  for developers.

### The five questions, three answers each

All answers divide `src/` into `host/` (what every application keeps),
`devtools/` (can be deleted) and the application's own code.

#### 1. The page's folder

- 1A. It holds what describes the page: its JSON and its first data. All
  code is filed by kind. The least to move. But `run/load` is far from
  the run page.
- 1B. It also holds the page's own code. What two pages use moves to
  `shared/`, and a page never imports another page (lint). But the
  engine knows no "code of a page", so this is only a habit.
- 1C. As 1B, but shared code is filed by subject (`domains/runs/`). But
  the demo has one subject, and a cell "copy" belongs to none.
- Dropped early: no change; a package for each page, too much ceremony;
  finding pages by a search of the folders, because the order gets lost.

#### 2. Actions

In all three, the first part of a name is the subject, never the page.
An action of the library is registered, never wrapped.

- 2A. By kind: `actions/<namespace>.ts`. Half a day. But a page and its
  only action are in two places.
- 2B. By subject: `domains/<namespace>/` with its actions, its checks
  and its server code. About a day. The namespace is the folder. But it
  is one more idea to learn, and small helpers have no subject.
- 2C. With the page. About a day, and `scope` must be built, or it is
  only a habit. But the code for one server is split over two folders.
- Dropped early: a list on each page of the actions it may call, because
  the JSON says it already.

#### 3. Widgets

- 3A. A folder for each widget with all its parts, and one list. But a
  widget that one page uses is far from that page.
- 3B. With the page, until a second page uses it. But the builder offers
  the widget on every page, so the folder says something false, and
  nobody moves it when an administrator adds it to a second page.
- 3C. A package for the application's widgets. It can have stories. But
  it is ceremony for two widgets; it is the step for a second
  application.
- Dropped early: by kind, over three folders; registering for each page,
  which ADR-0018 declined.

#### 4. Styles

In all three, the antd theme is one file, the application's CSS types no
colour of its own, and what the library needs from the host is one named
section.

- 4A. Beside its owner. A page's own look, if one is ever needed, is
  `page.css`, for the look only and never for the place of things. Two
  hours. But such a file can change a layout behind the back of views,
  roles and the builder.
- 4B. One folder `styles/` with an order. One hour. But a deleted
  component leaves its CSS behind.
- 4C. Only the theme, and no CSS for a page. About a day. But "this page
  in the brand's colour" has no home.
- Dropped early: one file for all; CSS Modules, whose changed names
  cannot reach the library's; Tailwind (ADR-0010).

#### 5. Menu and routing

In all three, a hidden entry is only not shown. The address still opens,
and the server refuses the data.

- 5A. One file `navigation.json` with sections, order, submenus and the
  first page. The address stays in `page.json`. A page that is not in
  the file is reached by a link only. Half a day. But two files speak of
  one page.
- 5B. One typed file `routes.ts`. Addresses are checked by the compiler.
  But an exported page does not say where it lives, and a new page is
  not only a folder.
- 5C. The folders are the addresses. A day and a half. But a page's id
  is then no longer its folder's name, and stored data depends on the
  id.
- Dropped early: a number for the order in each page, because a new
  order changes many files; the menu as a widget on a page, because a
  user's own view could change the navigation (ADR-0019); a menu sent by
  the server, except as a list of what to hide.

### The three whole structures

- Structure 1: description with the page, code by kind (1A with a
  `page.ts`, 2A, 3A, 4A without `page.css`, 5A). It is how the engine
  treats names already, and the least to explain. About two days. To
  read all a page does, one opens two places.
- Structure 2: the page with all its code (1B, 2C, 3B, 4A, 5A or a list
  in code). Everything about a page is in one folder, and deleting the
  page is deleting the folder. About three days, and `scope` must be
  built. The folder says "of this page" while the engine says "of the
  application", and somebody must notice when a thing has to move.
- Structure 3: by subject (1C, 2B, 3A inside the subjects, 4A, 5A). It
  is what a large application grows into. About three days. "Which
  subject?" is a judgement for each file, and the pages stand apart from
  their code. Areas are this structure with the pages inside, cut by
  what a team owns.

### The demo's numbers, carried to forty pages

Measured on seven pages and multiplied. A real application will differ,
but not in the order of size.

- The pages' JSON: 61 kB now, about 350 kB then. That is a sixth of the
  first download of 2,169 kB, and all actions come on top.
- Actions: 13 now, 75 to 90 then, under 10 to 15 names.
- Entries in the menu: 6 now, 35 to 40 then.
- Lists of pages kept by hand: 4, with 40 entries each.
- People who change it at once: one now, several teams then.

### What gives way first

- Structure 1 holds to about fifteen pages. Then `actions/runs.ts` has
  five hundred lines and becomes a folder: Structure 3 by accident, one
  piece at a time. No folder belongs to a team, any file may use any
  other, and every piece of work touches the same lists.
- Structure 2 gets worse with every page. What two pages use only grows.
  At forty pages it is cheaper to copy an action than to move it, and
  people will.
- Structure 3 is the only one whose weakness gets smaller with size:
  forty pages do have several subjects. It lacks the pages beside their
  code, and areas add that.
