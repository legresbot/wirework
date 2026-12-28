# ADR-0035: Breadcrumbs — a line that says where one is, in which a crumb can be a choice

- **Status:** Proposed — built, waiting for the owner's review
- **Deciders:** the product owner

## 1. Decision

A standard widget, `breadcrumbs`: a line of small links, `Applications /
Billing / Runs / Run 123456`. Any crumb can be a choice: press "Billing",
pick another application, be there. It looks as antd's own Breadcrumb
does. A page holds it like any widget, or the host mounts it. The
playground mounts it in a bar at the top of the window, on every page.

## 2. Problem

**Goal.** A person who works in several applications changes from one to
another where they read which one they are in: in the line at the top.
The same line says on every page where they are, and leads back.

**Context.** Breadcrumbs are the small links at the top of a page, from
the outermost place to the one that is open. Applications that belong
together often have the same sections: runs, reports, settings. Without
a choice in the line, a person who reads the runs of Billing and wants
those of Shop goes back to the list of applications, looks for Shop, and
opens its runs again. Jenkins has such a line in its header, with a list
behind a name, and people look for it there.

**Scope.**

- In: the line as a standard widget; crumbs that are links and crumbs
  that are choices; a list from the settings or from the server; a line
  too long for its place; the bar in the playground.
- Not in: deciding who may see which application, which the application
  does and its server enforces; the way through nested layouts while a
  page is edited (ADR-0009).

**Acceptance criteria.**

- The line has the places, widths and colours of antd's Breadcrumb.
- A press on the application opens the list. Another one leads where the
  page says, in the playground to that application's runs. The browser's
  Back leads back.
- From eight options on there is a search. Options can stand under
  captions, have icons, and be shown in grey without being offered.
- A crumb or an option can be opened in another tab.
- Everything works with the keyboard, and the keyboard never loses its
  place.
- Where there is no room the outer crumbs go behind one button. The
  choices and the last crumb stay.
- No address in the line leads out of the application.
- The bar is on every page and stays in view while the page scrolls.
  Nothing of the page lies over it or is reached behind it. A dialog lies
  over it.
- Whoever adds a page writes nothing for the bar: it shows the page's
  title.

## 3. Details

### The contract

`breadcrumbsContract` (`packages/widget-contracts/src/breadcrumbs.ts`):

- **Crumbs** are the setting `items`, from the outermost inwards. Each
  has a `key` and a `label`, and may have an `icon` (a name the host
  registered) and an address (`href`). The optional port `items` wins
  over the setting.
- **Places.** `{name}` in a label or an address is filled from the
  optional port `values`, for example `route.params`. A crumb with a
  place that nothing fills is left out. So one list serves every depth:
  with no run open the line ends before "Run {run}".
- **A choice** is a crumb with `choice: true`. What is chosen is the
  value at the crumb's own key, shown by the option's label. While
  nothing is chosen it says `placeholder`. Any number of crumbs can be
  choices.
- **What a choice offers** is the optional port `options`: one list, or
  one for each crumb's key. Else it is the crumb's own `options`. An
  option has a `value` and may have `label`, `icon`, `group` (its
  caption), `href` and `disabled`. A bound port that holds nothing yet is
  a list on its way. In a list that is wrong at one place the good options
  are offered: a broken one is left out, a part nobody knows is ignored,
  and the console says which.
- **Where a choice leads** is said once, on the crumb: `to`, an address
  with a place for the value. It is filled with the values as they are
  after the choice, and with nothing for the crumbs behind it: a run of
  Billing is none of Shop. So a crumb's key is the name of the place it
  fills. An option's own `href` wins. An option that
  should lead somewhere and has no usable address is disabled.
- **A link and a choice.** With `choice` and `href` the name is a link,
  and an arrow beside it opens the list. Without `href` the whole crumb
  opens it.
- **Events.** `selected` `{ key, href, value? }` says: go there. A page
  answers with `nav/follow`, a host with its router. `chosen`
  `{ key, value, values }` says that an option without an address was
  picked, for a page that keeps the choice in its data. Nothing is
  written back by itself.
- **Where one is** is the last crumb. A choice at which nothing is chosen
  only offers to go further, so the crumb before it is where one is.

### Addresses

An address is a path of the application, as the menu's is (ADR-0025). A
value is encoded into it, and the finished address is checked again,
because values can come from anywhere. One that walks up (`..`, also
written `%2e%2e`), leads to another site or lacks a value is no address.
Labels are drawn as text only.

The widget protects nothing. An option left out or disabled is the
server's word about what to offer. The page behind it must refuse the
user itself (ADR-0012, ADR-0019).

### What is drawn

It is antd's `Breadcrumb` with crumbs of our own in it. Every colour and
size is one of antd's variables, so an application's theme for Breadcrumb
shows here too. Icons are registered by name, the same ones as the
menu's (`createAntdBreadcrumbs({ icons })`).

- A choice is a combobox to a screen reader, named by the crumb's label.
  Its list looks as the menu antd's Breadcrumb opens.
- In the list the arrows walk past what is disabled, Enter picks, Escape
  closes, and Tab closes and goes on to the next crumb. Without a search
  a letter goes to the next option that starts with it.
- The search finds the options that hold every word typed, in the label
  or the value.
- A finger gets 40 pixels of every crumb and 44 of every option. The
  phone's keyboard does not open by itself over the list.
- The line never wraps. The outermost crumbs go behind a button "···"
  that names them (`crumb-fold.ts`). When nothing is left to fold, the
  last crumb is cut, and then the choices.

### Where the keyboard is

- After a pick it is on the choice again, also where the page and its
  line are opened anew.
- After a link it is on that link. A link pressed with the keyboard often
  becomes the last crumb, so the last crumb stays a link when it has an
  address. It looks as antd's last crumb does.
- After a crumb behind "···" it is on that crumb: the button is often
  gone then.

### The bar of the playground

The bar (`apps/playground/src/components/shell-bar.tsx`) holds the
application's name, a link to its first page, and the line, mounted with
`WidgetMount` (ADR-0025). On a phone a house stands for the name.

- `shell-crumbs.ts` says the line of a page that has something above it
  or a choice in it. Any other page has its title.
- The bar has taken the place of a big title over every page. The page's
  title is still its first heading, not seen, for a screen reader to find
  the page by. A page that brings a first heading has that one alone.
- What a choice offers is read in the data of the page that is open.
  Until a page just opened has its list, the one before it stays, so the
  crumb reads "Shop" at once and never `shop`.

A host with a bar of its own needs the same five rules of `index.css`:

- The page is a layer of its own (`isolation`). Else what lies high in
  it, such as the line that counts a table's rows, lies over the bar.
- The window keeps the bar's height free when the browser itself scrolls
  (`scroll-padding-top`). Else Tab leads to a link behind the bar.
- The menu sticks under the bar.
- The menu is as tall as the window less the bar.
- The bar sticks to the left too, for a page wider than the window. A
  phone needs `minimum-scale=1` in the `viewport` of `index.html` as
  well: else it lays the page out wider than its window, and a finger
  moves the window over the page, away from the bar.

### How it is tested

By `breadcrumbs.feature`, the widget's stories, one of which measures it
beside antd's own Breadcrumb, and the unit tests of the contract and the
folding.

### Not built

- A width per crumb. A crumb is as wide as its words, up to 256 pixels,
  and the last one takes what is left.
- Entries at the bar's right end, such as who is signed in.
- Right to left: antd's line turns around, the folding was not tried.

## 4. Options weighed

How it is drawn:

- antd's Breadcrumb with its own `menu` on a crumb. Dropped. It opens
  under a pointer that merely passes, no key reaches it, and it has no
  search.
- An antd `Select` in the line. Dropped. Its box is as wide as the crumb
  and cuts what is typed, and a form control among links looks as if
  there were something to fill in.
- antd's Breadcrumb with a choice of our own in it. Chosen. The line, its
  look and its theme are antd's.
- The last crumb as text, as antd draws it. Dropped. The keyboard was on
  the link that became the last crumb, and then nowhere.

How a choice behaves:

- The whole crumb opens the list. Chosen as the default. It is one large
  place to press and one stop for the keyboard.
- The name is a link and an arrow opens the list, as in Jenkins. Kept as
  a setting, for an application whose start page people go to often.
- An address in every option. Kept for an application that lives
  elsewhere. As the only way it repeats what `to` says once.
- Keep the crumbs behind the choice after a change. Dropped. The line
  would lead to a page that is not there.

Where the line lives:

- A component of the playground, without a contract. Dropped, as for the
  menu (ADR-0025). Every host would write the folding, the keyboard and
  the checks of the addresses again.
- The line in each page, no bar. Dropped for the playground. A header is
  where people look for it, and one place serves every page.
- A bar that scrolls away with the page. Dropped. It gives back 48 pixels
  and takes the choice out of reach on a long page.
- Load the widget late (ADR-0018). Dropped. It is in the first screen of
  every page: it would come late and push the page down.
- Load only the list of a choice late. Chosen. The crumb is there from the
  start, so nothing moves. The list's code is asked for as soon as a line
  has a choice, not at the press. On its way the list says "Loading…", as
  for its options. When it does not arrive the list says so, and the next
  press asks again. A line without a choice needs none of it.
