# ADR-0035: Breadcrumbs — a line that says where one is, and in which a crumb can be a choice

- **Status:** Accepted — built
- **Deciders:** the product owner

## 1. Decision

A standard kind, `breadcrumbs`: a line of small links, `Applications / Billing
/ Runs / Run 123456`, in which any crumb can be a CHOICE: press "Billing",
pick another application, be there. It is drawn as antd draws its Breadcrumb.
A page holds it like any widget, or the host mounts it. The playground does the
latter: a BAR across the window, in view on every page, holds the application's
name and the line.

## 2. Problem

**Goal.** A person who works in several applications changes from one to
another where they read which one they are in: in the line at the top. The same
line says on every page where they are, and leads back.

**Context.** Breadcrumbs are the small links at the top of a page, from the
outermost place to the one that is open. Applications that belong together
often have the same sections: runs, reports, settings. Without a choice in the
line, a person who reads the runs of Billing and wants those of Shop goes back
to the list of applications, looks for Shop, and opens its runs again. Jenkins
has such a line in its header, with a list behind a name, and people look for it
there.

**Scope.**

- In: the line as a standard widget; crumbs that are links, and crumbs that
  are choices; a list from the settings or from the server, with a search,
  captions, icons and options that may not be chosen; a line too long for its
  place; the bar in the demo application.
- Not in: deciding who may see which application — the application decides and
  its server enforces it; the way through nested layouts while a page is
  edited, which is the editor's own (ADR-0009).

**Acceptance criteria.**

- The line looks as antd's own Breadcrumb does: the same places, widths and
  colours.
- A press on the application opens the list; picking another one leads to the
  same section of that application. The browser's Back leads back.
- From eight options on there is a search. Options can stand under captions,
  have icons, and be shown without being offered.
- A crumb or an option can be opened in another tab.
- Everything works with the keyboard, and the keyboard is never without a
  place: after a pick it is on the choice, after a link on that link.
- Where there is no room the outer crumbs fold behind one button. The choices
  and where one is stay.
- No address in the line leads out of the application, whatever the values are.
- The bar is on every page and stays in view while the page scrolls. Nothing of
  the page lies over it, and what the keyboard reaches is never behind it. A
  dialog lies over it.
- Whoever adds a page writes nothing for the bar: it shows the page's title.

## 3. Details

### The contract

`breadcrumbsContract` (`packages/widget-contracts/src/breadcrumbs.ts`):

- **Crumbs** — the setting `items`, from the outermost inwards: `key`, `label`,
  an optional `icon` (a name the host registered) and an optional `href`. The
  optional `items` PORT wins over the setting.
- **Places** — `{name}` in a label or an address is filled from the optional
  `values` port, for example `route.params`. A crumb with a place that nothing
  fills is LEFT OUT, so one list serves every depth of an application: with no
  run open the line ends before "Run {run}".
- **A choice** — a crumb with `choice: true`. What is chosen is the value at the
  crumb's own key, shown by the option's label; with none it says
  `placeholder`. Any number of crumbs may be choices.
- **What it offers** — the optional `options` port: one list, or `{ <crumb's
key>: list }` where several crumbs choose; else the crumb's own `options`. An
  option has a `value` and may have `label`, `icon`, `group` (its caption),
  `href` and `disabled`. A bound port that holds nothing yet is a list on its
  way: "Loading…".
- **Where it leads** — `to` on the crumb: an address with a place for the
  value, filled with the values as they are AFTER the choice, and nothing for
  the crumbs behind it: a run of Billing is none of Shop. An option's own
  `href` wins. An option that is to lead somewhere and has no usable address is
  disabled.
- **A link and a choice** — a crumb with `choice` and `href` is both: the name
  is the link, an arrow beside it opens the list. Without `href` the whole
  crumb opens it.
- **What it says** — `selected` `{ key, href, value? }`: go there; the page
  answers with `nav/follow`, the host with its router. `chosen` `{ key, value,
values }`: an option without an address was picked, for a page that keeps the
  choice in its store. Nothing is written back by itself: where one is, is what
  the page says.
- **Where one is** — the last crumb, with `aria-current="page"`. A choice at
  which nothing is chosen only offers to go further: the one before it is where
  one is. The last crumb stays a link when it has an address: a link pressed
  with the keyboard often becomes the last crumb, and the keyboard is on it.

Pure helpers, shared by every implementation: `crumbsOf`, `filledLabel`,
`filledHref`, `valuesAfter`.

### Addresses

An address in the settings or in an option is an application path (the menu's
`menuHrefSchema`, ADR-0025). A value is URL-encoded into it, and the FINISHED
address is checked again, because the values may come from anywhere: one that
walks up (`..`), leads to another origin or lacks a value is no address. Labels
and options are drawn as text only. The widget protects nothing: an option left
out or disabled is the server's word about what to offer, and the page it would
lead to refuses the user itself (ADR-0012, ADR-0019).

### What is drawn

`antd-breadcrumbs` is antd's `Breadcrumb` — its navigation, its ordered list,
its separator, its colours — with crumbs of our own in it. Every colour and size
is one of antd's variables, so what an application sets for Breadcrumb in its
theme shows here too. The story `LooksAsAntdDrawsIt` stands both side by side
and compares every text, separator and arrow: place, size and colour.

- **The choice** is a button with `role="combobox"`, named by the crumb's
  label, its value what is chosen. Its list hangs in antd's `Dropdown` and is
  drawn as the menu antd's own Breadcrumb opens there.
- **The list** is a `listbox`. The keyboard stays in one element, the search box
  or the list itself, which names the option it is at. Arrows walk and go
  around, past what is disabled; Enter picks; Escape closes; Tab closes and goes
  on to the next crumb. Without a search box a letter goes to the next option
  that starts with it.
- **The search** (from eight options on) finds the options that hold every word
  typed, in the label or the value.
- **A finger** gets 40 px of every crumb and 44 of every option, and no phone
  keyboard over the list: the box is one touch away.
- **No room** — the line never wraps. `foldedLine` (`crumb-fold.ts`, pure) folds
  the outermost crumbs into a button "···" that names them; the choices and the
  last crumb stay, and are cut when nothing is left to fold.
- **The keyboard after a pick** is on the choice again, also where the page and
  its line are opened anew. After a crumb behind "···" it is on that crumb: the
  button is often gone then.
- Icons are the menu's, registered by name: `createAntdBreadcrumbs({ icons })`,
  `createAntdWidgets({ menuIcons })`.

### The bar of the playground

`apps/playground/src/components/shell-bar.tsx`: the application's name, a link
to its first page, and the line, mounted with `WidgetMount` as the menu is
(ADR-0025). `shell-crumbs.ts` (pure) says the line of a page that has something
above it or a choice in it; any other page has its title. What a choice offers
is read in the store of the page that is open. Until a page just opened has its
list, the one before it stays: the crumb reads "Shop" at once, never `shop`.

Staying in view needs four rules of the host's stylesheet (`index.css`), and a
host with a bar of its own needs the same:

- the page is a layer of its own (`isolation`), else what lies high in it — a
  table's line that counts its rows — lies over the bar;
- the window keeps the bar's height free when the browser itself scrolls
  (`scroll-padding-top`), else Tab leads to a link behind the bar;
- the menu sticks under the bar;
- and is as tall as the window less the bar.

On a phone a house stands for the name.

The page `/demo/applications/:application?/:section?/:run?` shows the choice:
the applications, the runs of one, and one run.

### Not built

- A width per crumb as a setting: a crumb is as wide as its words, up to 256 px,
  and the last one takes what is left.
- The bar's own entries at its right end — who is signed in, a search.
- Right to left: antd's line turns around, the folding was not tried.

## 4. Options weighed

| Option                                                   | Verdict                                                                                                                                                                         |
| -------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A. antd's Breadcrumb with its own `menu` on a crumb      | Declined. It opens under a pointer that merely passes, no key reaches it, and it is a list of commands: no search, no word for "still loading", nothing said of what is chosen. |
| B. An antd Select in the line                            | Declined. Its box is as wide as the crumb and cuts what is typed, and a form control among links looks as if there were something to fill in.                                   |
| C. antd's Breadcrumb with a choice of our own in it      | Chosen. The line, its look and its theme are antd's; the choice is a combobox a screen reader knows.                                                                            |
| D. A component of the playground, no contract            | Declined, as for the menu (ADR-0025). Every host would write the folding, the keyboard and the checks of the addresses again.                                                   |
| E. The whole crumb opens the list                        | Chosen as the default. One large place to press, nothing to miss with a finger, one stop for the keyboard.                                                                      |
| F. The name is a link, an arrow beside it opens the list | Kept, one setting away (`href`). It is right where an application has a start page people go to often. Jenkins does it so.                                                      |
| G. An address in every option                            | Kept for an application that lives elsewhere. As the only way it repeats one address per option; `to` says it once.                                                             |
| H. Keep the crumbs behind the choice after a change      | Declined. A run of one application is none of another; the line would lead to a page that is not there.                                                                         |
| I. The last crumb as text, as antd draws it              | Declined after use. The keyboard was on the link that became the last crumb, and then nowhere. It is a link that looks as the last crumb does.                                  |
| J. The line in each page, no bar                         | Declined for the demo. A header is where people look for it, one place serves every page, and it stays in view. The widget stands in a page as well.                            |
| K. A bar that scrolls away with the page                 | Declined. It gives back 48 px and takes the choice out of reach on a long page.                                                                                                 |
| L. Load the widget late (ADR-0018)                       | Declined. It is in the first screen of every page: it would come late and push the page down.                                                                                   |
