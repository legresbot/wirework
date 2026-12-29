# ADR-0026: Customizing a page — one bar, plain words, nothing lost without asking

- **Status:** Accepted — built
- **Deciders:** the product owner

## 1. Decision

Everything a person does to a page's layout is in ONE line above the page.
It says what the page is shown as, and has one button that says whose page
it changes:

> Showing **My version** · ↶ Back to the original · · · [⋯] [✎ Customize for me | ▾]

Behind the button's arrow is the same for somebody else — everyone, a
role —, each beginning at once. While the page is changed a STRIP takes the
line's place: "**You are changing this page for yourself.** Nobody else will
see it.", how many changes wait, **Undo**, **Redo**, **Discard** and **Save
for me** — in another colour when it is anybody else's page. NOTHING IS KEPT
BEFORE SAVE, an added widget neither; one press is one change, and one Undo
takes one back. Behind the arrow of **Save for me** what was changed becomes a
new version under a name, and the one it was changed in keeps its layout.

What is seldom needed — save a copy, rename, share, import, delete, see the
page as somebody else — is ONE menu behind three dots and opens DIALOGS; the
page as a file is that menu's **Admin** submenu. What succeeded is confirmed
in a toast; nothing is thrown away without asking; an action that cannot be
used says why under its name. The words are plain: the page is the
**Original page** or **My version**, and widgets go by the words they show.
What a person chooses, saves, renames, imports, copies or deletes above a page
is a VERSION of it in every word on the screen, and never a "view", which stays
the name in the code, the stored data and the files (the owner's decision,
27 December 2026).
The antd package has one component for it, `CustomizeBar`; the logic is the
headless hooks'.

The bar of the first version read "View · Customizing for · Edit layout":
three facts to set before anything could be changed. "What changed after
use" says what people met there.

## 2. Problem

**Goal.** Any user — not only the person who built the application —
adjusts a page to their work and trusts what happens. They see what they
are changing, and for whom. Nothing is thrown away without a question.
Every action is confirmed.

**Context.** Letting people adjust pages is what makes Wirework
different. It was also the part that felt least finished: it worked, but
it looked like a tool for developers. It used our internal words ("user
overlay", "prebuilt"), showed about fifteen controls in four rows, lost
unsaved changes without a warning, and never said that something had
succeeded.

People who are not sure what a button will do to everybody's page do not
press it. So the feature is not used — or it is used once, somebody
loses their work, and they never trust it again.

**Scope.**

- In: choosing a layout of a page (a "view"); saving, renaming, sharing,
  importing and deleting one; choosing whether a change is for me, for
  everybody or for a role; editing the layout; exporting and importing a
  whole page; adding a widget.
- Not in: how views and personal changes are stored — that stays as it
  is; the form for one widget's settings.

**Acceptance criteria.**

- Everything about a page's layout is in one bar, in everyday words.
- The button that begins a change says whose page it changes: mine,
  everyone's, or a role's.
- While the page is changed, it says for whom, who will see it, and how
  many changes are not saved yet. That is true of every change: none is
  kept, or seen by anybody, before Save.
- Whatever was done last is taken back in one press.
- A person who changed their page can have the original back, and reads
  first what goes with it.
- Anything that would throw unsaved changes away asks first.
- Every success is confirmed with a short message.
- A control that cannot be used says why, in sight and for screen
  readers.
- Dialogs open over the page instead of pushing it down.
- Everything works with the keyboard.

What a UX review of the existing controls found:

- **Four rows of raw controls.** The toolbar, the views row, Export and
  Import each stood on their own, about fifteen controls in all, every one
  visible at once, none more important than another.
- **The engine's words on the screen.** "user overlay" (a checkbox),
  "prebuilt", "mine", "edits → me", "engine". A person does not know what
  an overlay is; they know whether they change the page for themselves or
  for everybody.
- **Two controls for one question.** The overlay switch and the role choice
  together decided where edits go — and their combinations had to be read
  off a third element, the "edits →" tag.
- **Panels that push the page down.** Save as, Rename, Share, Import,
  Export and Import page opened an inline card under their row; several
  could be open at once.
- **Changes lost without a word.** Choosing another view or turning the
  overlay off while editing ended the session and dropped its changes.
- **Silence.** Nothing said that a save succeeded, a view was deleted or a
  file was copied.
- **Locks explained in native tooltips** — a `title` that appears after a
  second's hover and that a keyboard never reaches.

### What changed after use

The first version put all of it into one bar, and three designs were then
tried against each other on the demo's pages, by steps and by what a person
who sees it for the first time has to know. What they found in the first one:

- **A choice before the work.** Whom the page is for was set in a list and
  then forgotten: the button said "Edit layout" whoever it was for, and the
  strip looked the same for one's own page and for everybody's.
- **No way back.** A wrong drag was undone by hand or by discarding
  everything. A widget taken off was gone: to have it again a person deleted
  their whole view.
- **Two truths about Save.** The banner counted unsaved changes; an added
  widget was saved at once, for a role that saw it before anybody had said
  Save.
- **Ids on the screen.** Handles, tabs and messages said `button-reset` and
  `custom-1`, cut off.

## 3. Details

### The panel

The first review was made by a panel of five: an interaction designer (the
flow and its states), an information architect (what is grouped with what),
a content designer (every word), an accessibility specialist (keyboard,
screen reader, focus) and a visual designer (hierarchy, density, colour).
Its rules:

1. **One question, one control.** Whose page is changed is said by the
   button that begins it.
2. **Say it as the person would.** No engine word on the screen.
3. **One primary action at a time.** Customize; while changing, Save.
4. **Show the state, not the switch.** The strip says whose page is changed,
   who will see it, and how much is unsaved.
5. **Destructive means asked.** Discarding changes, deleting a view and
   replacing the shared page each ask, name what is lost and offer the safe
   way out first.
6. **Every success is said once.** A toast, gone in seconds.
7. **A locked control says why, in a sentence, where the eye already is.**

### The bar (`CustomizeBar`)

- **What the page is shown as** (`page-views`, with `data-audience`,
  `data-kind` and `data-shown`): "Showing **Original page**". A list
  (`page-view-select`, an antd `Select`) only where there is something to
  choose between, its groups captioned by whose the views are — "For
  everyone", "For a role", "Only yours"; one view alone is a word. The names
  an edit gives are never shown: `default` is "Original page", `my-own` "My
  version", a role's "Page of the admin role" (`viewTitle`); a name somebody
  typed is said as they typed it. Seen as somebody else has it, the page says
  so ("The admin role sees …", "Showing everyone's page") with **Show my
  page** (`page-mine`) beside it.
- **Back to the original** (`page-original`), while the person sees anything
  of their own — or what they stored cannot be used, on whichever page.
- **⋯** (`view-actions` — three dots and no word; "More actions" to a screen
  reader): Save as a new version…, Rename…, Share as a file…, Import a
  version…, Delete version…; under a line the submenu **See the page as**
  (`page-see-as`): Only me, Everyone and every role — the page only LOOKED at
  as they have it, which is then also whom the button beside it changes it
  for. LOOKING WRITES NOTHING: another view chosen in the list there is what
  the role is to see, so it begins an edit for the role, with one change that
  waits for Save; who may not edit sees the view's name and no list. And the submenu **Admin** (`view-admin`): Export full page…, Import
  full page… — what is done with the page itself, one level down, because
  it is not what a person does with a view and not for everybody. A
  submenu opens under the pointer, antd's way (opened by a press it is not
  closed with the menu: antd leaves its list on the screen alone). THE
  ADMIN SUBMENU IS AN ADMINISTRATOR'S ONLY, and who that is is the HOST's to
  say: the bar knows no roles and shows the submenu to whoever it is given
  `exporting` / `importing` for — a host leaves them out for everybody
  else, and their menu has no "Admin" at all. The playground gives them to
  a session that holds the `admin` role and on the builder's own page.
  Leaving the submenu out is presentation, as every role rule in the
  browser is (ADR-0012, ADR-0019): what may replace the shared page is the
  server's to refuse. An administrator without the editing permission still
  sees the two actions, locked, each with its reason. A locked
  action is greyed and its reason is a line under it (`<action>-reason`).
- **Customize for me** (`page-edit`, wrapper `edit-target` with
  `data-audience`), primary: "Customize for everyone", "Customize for the
  admin role" when the page is seen as theirs. With a host that gives the bar
  `structure` it opens on the page's structure as text, the page itself one
  press away ("Visual editor", ADR-0033). Its arrow (`edit-audience`) opens
  the same for everybody else the host lists (`audience-option`), each with a
  line saying what it means ("The shared page everybody starts from";
  "Everybody who has the role admin") and each beginning at once. "Only me"
  is greyed with the reason while there is nothing to personalise, and while
  the page does not read what the person has saved (`ownEditLock`). **Add a
  role…** (`add-role-open`) asks for the name in a dialog. Everybody who may
  edit has the arrow, as everybody had the list before it: who may change a
  role's page is the server's to say, and limiting it here is a change of
  rights of its own. Locked, the button's reason is IN SIGHT beside it
  (`edit-lock-reason`, the button's `aria-describedby`).
- **Layout engine** ("Layout", `engine-select`): a choice while the layout is
  empty, and nothing after that — it is a word of the page's text then.
- A bar given no views has no view menu: See the page as and the page's file
  are then a **⋯** of the bar's own (`page-actions`), each action with its
  reason when locked.
- The bar says its mode as `data-mode` (`view` / `editing`) on
  `layout-toolbar`.

### The strip

While the page is changed `edit-banner`, a region named "Changing this page"
with `data-audience`, stands in the line's place:

- **Whose page, and who will see it**, as sentences: "You are changing this
  page for everyone. They see it once you save. Other versions, such as
  people's own, keep their layout, but get new words and settings of
  widgets they have not set up themselves." — what is set in a widget is
  every version's (ADR-0006), and a form saves every setting of its widget:
  whoever set one up keeps all of theirs. An edit
  for everyone then names the roles that have another page than the shared one
  ("Roles with a version of their own: admin, wirework-admin.", `rolesApart`):
  whoever holds one of them, the administrator who makes the change included,
  sees nothing of a changed layout. For anybody but oneself the strip is the
  theme's warning colour. Then, where the page has several versions, which one
  (`edit-banner-note`): "Version: mine" — or "Starting from “Original page”. A
  changed layout becomes a new version." — or, once another version is chosen
  for a role, what that change is: "The admin role will see “Original page”."
- **How many changes wait** (`pending-changes`, polite live region): "No
  changes yet." / "3 changes, not saved yet." — without a number while the
  page is shown as text, where the differences are counted (ADR-0033) —, what
  can be done here, and — where the host gives the bar its `session` —
  "Nothing is kept until you save."
- **The ways between the page and its text** (ADR-0033): **Visual editor**,
  **Copy** and **Compare side by side** while the text is shown, **Text
  editor** while the page is. **Add a widget** (`page-add-widget`) where the
  host offers it.
- **Undo** (`page-undo`), **Redo** (`page-redo`) and, beside the page,
  **Hidden (1)** (`page-hidden`): the widgets taken out of this layout, each
  brought back by its name.
- **Discard** (`page-cancel`) and **Save for me** (`page-save`), which says
  once more for whom — **Done** while nothing changed.
- **The arrow beside Save** (`save-others`, "Other ways to save" to a screen
  reader): **Save as a new version…** (`save-as-new`), for who has changes and
  wants to keep the old and the new. It was in the three dots alone, where
  nobody who is about to save looks; it is there still. A line under it says
  which version keeps its layout, and that what is set in a widget changes in
  every version (ADR-0006); then the dialog asks for the name. Save has its
  word, its place and its effect as before.
  The arrow is locked when Save is, for the same reason, and while there is
  nothing to save. An unfinished form comes first, as with Save. In an edit for
  EVERYONE the entry is locked, here and in the three dots, where the old
  version would have the change as well, for what is inside a widget is the
  same in every version (ADR-0009): inside a card (`sharedContent`), on the
  page once something inside one was changed (`sharedContentChanged`), and once
  a widget's form took a tab or a panel away (`sharedContentTaken`). The line
  under it says which. What is inside a card that this edit made locks nothing:
  no other version has the card. The whole page's text can change the inside of a
  card from the page, and in a role's edit too: then it is locked there as well
  (ADR-0033). What stands behind the arrow is a list
  (`save-button.tsx`): another way to save would be one entry more. A host that
  gives the bar no `views` has Save alone.

Its buttons do not come and go with the first change: what has nothing to do
yet is there and disabled, so the page under the strip stays where it was.
The other ways out of the edit — another view, another audience — are not in
it: whose page is changed was said when it began, and Discard, which asks, is
the way there.

An edit KEEPS the audience and the roles it was begun with. The session may say
meanwhile that the person holds other roles: strip, Save and where it writes
stay as they were (`context.target` and `context.roles` of `usePageEditing`,
which a host's toolbar and views go by), and the new roles count once it is
over. It does not know the PERSON: Save writes into the document that is there
by then. So a host in which somebody else signs in mounts the page anew, or
ends the edit; the playground mounts it anew. When the permission goes
meanwhile, Save is locked with the reason in sight (`save-lock-reason`), and
Discard is left.

### What an edit reaches

What a widget READS or DOES — its ports, its reactions, its condition — is
written in one place, the shared template, and is everyone's (ADR-0003). The
owner decided what an edit for somebody does with that (26 December 2026):

- **For oneself** it is shown and locked, with the reason and the place where
  it can be changed: an edit for everyone. That is so for an administrator
  too, and in the ops as well as in the form: such an edit writes the person's
  own tree and nothing else, whatever way a change took. "Nobody else will see
  it" has no exception. The widget opened in the editor carries this itself
  (`editingCell.wiring`), so no host has to lock anything, and none can say
  "Saved" of a change that is kept nowhere.
- **For a role** an administrator may still change it, and is told that it is
  everyone's, four times: in the editor before anything is typed
  (`wiring-for-everyone`), in the strip, on Save ("Save for the admin role and
  everyone") and after it.
- **In the whole page as text** (ADR-0033) an edit for everyone can also change
  what a role has for itself. Each such role is then named in the strip, on Save
  ("Save for everyone and the admin role") and after it. The strip also names
  other pages that show a changed widget.

### One press is one change

`usePageEditing` keeps the session as a list of changes and a list of those
taken back (`useEditHistory`). A layout library answers a change with one of
its own — a cell is hidden, the grid closes the gap and reports where the
others went —, and that is the same press: what the layout reports during the
press that made the last change joins it, and what it reports after an Undo
is the echo of the page it was just given and no change at all. So hiding a
widget counts 1 in every engine and one Undo brings it back. A change typed
in the text is one more, taken back first (ADR-0033).

What is typed in the open form of a widget is one change, too. When another
one follows — a widget dragged, hidden, shown again, the text opened — it was
made before that one: it becomes a change by itself first, so that Undo takes
back what was done last, Redo brings back both, and the form goes on from
there. A form that is not finished
cannot become one: it stays as it is, and Undo takes back what came after it
first.

### Hidden, not gone

In a view of one's own or a role's, the button on a widget says **Hide**; on
the shared page, where the widget goes for everybody, **Remove**. What is
hidden is what the page gives the person and their layout leaves out — read
from the shared page and the roles below them, NEVER from their own copy: a
widget taken from the page since, or never theirs, is not offered and does
not come back, nor does one whose template the page no longer shows it in. It
is the one rule a person's own view is held to everywhere (ADR-0019; the
engine's `given.ts`), asked again when the edit is saved: of the page as it is
then, and of the roles the edit was begun with. What a role gave that the
person lost during the edit is still saved, and the page does not show it.
While the person's roles are not known, what a role would give them counts as
still theirs.

So a widget that only the layout being edited has — one added for a role, one
of the role's own view — cannot be shown again once it is out and saved: its
button says **Remove** as well (`goesForGood`), and once it is out the strip
names it: after Save it cannot be shown again. Until then it is among the
hidden ones, and Undo brings it back like any other. Another version chosen
for a role takes nothing out of the one before it: what only that one has is
not named.

Hiding leaves the person's words and settings for the widget where they are:
their other versions show the widget with them, and so does this one when it
comes back. So do the words a hidden widget is given while it is shown for a
moment: they are a change of the edit, though the layout is the saved one
again. Only "Back to the original" takes them, and says so. A setting
kept for a widget that no version shows is no problem of the page and no
change of the next edit; a role's goes along in the page's file.

Shown again, a widget is where it was, as wide and as high. When nothing else
changed since, the layout is the old one itself — without what is still
hidden, so that two come back each to its own place in any order —, whatever
the engine; else the engine makes room (`placeCell`, ADR-0003 —
react-grid-layout, gridstack, flex rows), and one that has no such method
appends the cell. The page then scrolls to it, frames it (`data-arrived`)
until the next change, and gives its tools the focus.

### Widgets by the words they show

A handle, a tab, a toast and the button that hides a widget call it by what a
person knows it by: its title, label or text — or the data that stands in
their place —, else its id in words (`cellTitle`). "custom-2" is "Infinite
table 2". It is also what a widget is dragged by, so on a widget too narrow
for its buttons beside it the name has a line of its own, under them: the
corner that resizes the widget lies over the end of the name and never over a
button. That corner shows as long as the page is changed, not only under a
mouse, and the strip's hint names both: "Drag a
widget by its name to move it, by the mark in its corner to resize it."
An edit for everyone has one button more, "Wrap in a card": where its words
have no room it is the sign of a card, and a widget two columns wide on a
phone goes without.

A FINGER is wide, and a browser gives what it touches to the nearest element
that answers a press. The name answers one too (a rule for `:active` in each
engine's styles): before, a finger in the middle of it was the button's beside
it, and the page scrolled. gridstack takes a widget once a finger has rested on
it for a moment; FlexLayout drags the browser's own way.

### Back to the original

The person's layouts that nobody named and everything they set in the page's
widgets go; what they saved under a name stays in the list and keeps its
layout. Widget settings belong to the page and not to a view (ADR-0006), so
the named ones lose them too, and THE QUESTION SAYS SO: "What you saved under
a name stays in the list and keeps its layout, but loses what you set in its
widgets: mine." With only named views and no settings nothing is lost, and
nothing is asked: the original page is chosen.

It is also the way out of a personal document the page refuses (ADR-0019). One
page's part that is refused locks a person out of EVERY page, so the way out is
on every page, one press frees them, and it takes the parts of all the pages
that are refused, and only those. The question names these pages, by their
title where the host gives one (`pageTitle`), and says that everything stored
for them there is deleted, also what they saved under a name: nobody can say
what of it is good. It is taken out unread. The other pages keep what is
stored, and a page the application no longer has holds nobody.

- On a page that is refused itself the page stands there "without your own
  version", and the button is "Back to the original".
- On a page whose own part is good nothing of it goes, so nothing leads "back":
  the button says "Delete what cannot be used" (`page-delete-refused`), and
  the person's version of this page shows again afterwards.

The sentence that says why Customize is locked says which button to press, and
never that what is stored is kept. Where it would be no way out there is no
button, and the lock stays: when the document is of a later format, or when the
fault is outside its pages. Who may not edit sees it greyed, as always.

What an edit names itself — `my-own`, `my-own-2` — is how it is known that
nobody did. So those names are refused where a person types one
(`reserved-name`): a version somebody called that would go without a word. A
shared "My version" is imported as one more of them (ADR-0006). The names the
bar SAYS for such views are refused as well, in the bar's own language, for
everybody and every role: "Original page", "My version 2", "Page of the admin
role" (`isViewTitle`, given to the hook's `submitUnless`). A version called so
could not be told from the one it is named after.

### The dialogs

antd `Modal`s: focus moves in, Escape and Cancel close, Enter submits the
name. A refusal is said under the field (`view-problem`) and the field is
marked invalid; the dialog stays for another try. Their code is a chunk of
its own, asked for when the first of them opens (`customize-dialogs.tsx`, with
`lazyComponent` as in ADR-0018); `pnpm check:bundle` fails when it gets into
the entry. While it is on the way, a dialog asked for takes the place of the one
before it. When it does not arrive, the bar says so, with **Load again** and
**Close** (`dialogs-dismiss`); the next dialog asks for it again.

- **Save as a new version** — the name offered is what the shown view is called
  with "copy" ("Original page copy"), focused; under it "Saved for: Only me"
  (`view-audience`): where the copy goes is no longer a guess. What follows is
  said there too, and again in the toast (`view-follows`): one for a role is
  the role's page at once; one for everyone goes into everybody's list and is
  nobody's page until they choose it. Everything an open edit holds goes with
  it, and the edit ends: the layout, the layouts inside cards and tabs, the
  widgets that were added, the words set in a widget (`withCopy`,
  `page-copy.ts`). The view the edit was of keeps its layout; what is set in a
  widget is every version's (ADR-0006). So a copy made FOR EVERYONE from an
  edit that set something in a widget changes the page everybody has as well:
  then, and only then, the dialog and the toast say so (`view-also`,
  `copyReachesPage`).
- **Rename the version** — the name, focused. Locked while an edit of the view
  holds changes ("Save or discard your changes first"): they are changes of
  the view by its name.
- **Share “default”** — what the file is for, the file's text, **Copy**
  (`view-copy`, a toast "Copied to the clipboard") and **Download**
  (`view-download`, `<page>.<view>.view.json`).
- **Import a version** — a drop zone (`view-drop`) or the text pasted
  (`view-json`), an optional name; for whom, and what follows, as Save as
  says it.
- **Delete the version “x”?** — "The page goes back to its default version.
  This cannot be undone." **Keep it** / **Delete version** (danger).
- **Export the page** — the file, **Copy**, **Download <page>.page.json**.
- **Import a page file** — a drop zone (`page-import-choose`) or the text;
  what the file holds BEFORE anything changes (`page-import-summary`); the
  button says what it does: **Replace the shared page** (danger), offered
  only for a file that would go in.

### The keyboard and a screen reader

- Customize goes away when pressed: the focus moves to the strip (a
  region that takes it, `tabIndex=-1`), and back to Customize after Save
  or Discard — never to the top of the page. "Back to the original" and "Show
  my page" go with what they did, and hand the focus to Customize too — to the
  three dots where it is locked.
- What opened something gets the focus back when it is closed: a widget's
  button after its form, the three dots — or the arrow beside Save — after a
  dialog or a question that came from their menu: the entry itself is gone by
  then. "Edit content" goes with its page, so the focus moves to the line that
  says where one is, with the way back next; coming back it is on that "Edit
  content" again (ADR-0009). A place the person went to in the meantime keeps
  it.
- A widget hidden takes its button, and the focus, with it: the focus goes on
  to the next widget's. Undo and Redo hand it to each other when there is no
  more of the one pressed.
- Every widget has the same buttons, so each says of which widget it is
  ("Hide: Team news").
- A locked control's reason is IN SIGHT: beside Customize (`edit-lock-reason`,
  its `aria-describedby`), under a menu action, under an entry behind the
  arrow. A disabled control takes no focus, so a tip alone is never read.
- Quiet text that means something — a hint, a count, a reason — is the
  theme's secondary colour (about 5.7:1 on white), never the description
  grey under AA; the count of unsaved changes is full text colour.
- Every id is `useId()`'s: two bars on one page do not share one.

### Who may only look

A person without the editing permission has Customize locked, its reason
beside it, and no arrow. They still choose another view for themselves, and
see the page as everyone or a role has it (⋯ → See the page as).

### Nothing lost without asking

An action that ends an edit — Discard, Import a version, Import a page file —
asks first when changes are unsaved: "Discard 3 unsaved changes?" ("Discard
unsaved changes?" over the text) — **Keep editing** / **Discard changes**
(danger). Delete version says in its own question that the open edit's changes go
with it. With no changes nothing is asked. Going into a widget and back up ends
no edit, so it asks nothing about the changes (ADR-0009); where some of the changes are in
another layout than the one shown, the question before Discard says where. A
host in which each layout is an edit of its own SAVES on that step, and asks
"Save what you changed before you go on?" (`useSaveGuard`). What cannot be saved
any more is not promised to be: the question is then whether to discard it.
What ends an edit from OUTSIDE the bar asks the same question through `useDiscardGuard`, which the
package exports: the playground asks before "Sign in as" and holds its
router's navigation away (`useBlocker`) until the person answers; a reload
or a closed tab gets the browser's own question (`beforeunload`).

What is TYPED in a widget's form counts as a change before "Save widget" is
pressed: the strip says so, and Save takes it along, as do another widget and
Save as (`use-open-editor.ts`). The button above the form was the one in sight,
and pressing it lost the words. A form that is not finished cannot be taken
along: then nothing closes it, and the line that says what it still needs gets
the focus. Under the page's text the form stays open as it is (ADR-0033). Its
own Cancel lets go what was typed in it since it was opened, also what became a
change because another one followed; Undo and Discard let the words go, too.
Hidden, the widget keeps them; only a form that is not finished goes with it —
as with a text that takes the widget away, once the person has agreed. A widget
set up in the form for new ones and not added yet counts too. Save, and a step
into another layout, ask "Leave the new widget out?" first (`unplaced`).

A question before something is thrown away has the keyboard on the button that
keeps it, and the Enter that chose it in the menu does not go on to answer it.
"Discard 3 unsaved changes?" has two answers and no third, "Save as a new
version": that one would ask for a name, save, and only then go where the
person was going, with a way back from each step that fails. **Keep editing**
leaves Save and its arrow in sight, one press away.

A question may stand for a while, and what is stored may change under it, as by
a second tab. The answer acts on the page as it is by then: Delete on the view
the question named, and Back to the original only while what goes and what stays
is what the question said — else nothing is written, and the person reads so.

What cannot be written is not called saved, and is not lost: when the
permission went, or the host's write path answers that it wrote nothing, the
person reads "Not saved" or "Nothing was changed", and the edit stays open with
its changes. That is so of Save, of the way into a layout and back up, which
then leads nowhere, of Save as, Rename and Import, whose dialog stays, and of
Delete, Back to the original and another view. Discard is left.

The strip says when a NEW version is made: a layout changed in a view that is
not the audience's own — the team's "default" for oneself — is kept as a new
view, and the strip says so before it happens. Saved, a
toast says who sees it: "Saved. Only you see the page like this."

### Adding a widget

On a page of an application a widget is added IN an edit. The added widget is
a change like any other (`placeWidget` of `usePageEditing`) — counted, taken
back by Undo, dropped by Discard, nobody's before Save —, and the page leads
to it and frames it. It has its id from the moment it is added. When somebody
else has saved a widget under that id by the time the edit is saved, theirs
keeps it and the added one is saved under a free one, so both are there.

It is added in a DIALOG beside the place it goes to:

- **Where.** A person points at the place: an area drawn or an empty slot
  pressed on a css-grid page, then "A new widget…", the first line of the
  list there (ADR-0013). Or **Add a widget** in the strip, for no place in
  particular. The dialog says where the widget goes, in the layout engine's
  own words (`spotFor`, ADR-0003): "Goes into Empty area 1.", "Goes into a new
  row at the end." — and "Goes to the end." where that has none, which is true
  inside a widget as well. When that place is taken by the time Add is
  pressed, it says and takes the next one.
- **Which.** Six widgets that most pages need, each with a live picture:
  Label, Button, Table, Card, Statistic, Alert. All the others in groups,
  closed. Or a word is typed: the best match stands first, and Enter takes it.
- **What it cannot do without, and what makes it useful** — one or two fields.
  The widget says itself which (`asksFirst`, ADR-0004): a button its label and
  what happens when it is pressed. What it cannot work without is asked for,
  said or not. A picture at the top shows the widget as it will be, while one
  types.
- **Add**, from then on, at any moment. Until it can be pressed the line
  beside it says what is needed (`add-widget-missing`: "Still needed:
  “Text”").
- **More options** makes the dialog wider and shows the rest as steps: "How
  it looks", "Data it shows", "What happens", "When it shows". They have no
  order and none has to be opened. "Fewer options" leads back. A field that is
  asked for first is in its step as well, so that a step is the whole of its
  subject.

A widget that is on the page is set up in the SAME dialog (`WidgetEditor`),
with Apply at its foot. Whose settings and whose data it changes stands at its
top, as before.

The dialog is no modal. The page behind it is seen and used:

- It stands beside the place it is about and covers as little of that as it
  can. Asked for in the strip it stands at the button, as a menu does, and
  under the whole strip, however many lines that has, so that Undo, Discard and
  Save stay free. It is no higher than what is left there, and as high when it
  is dragged away. In a window so low that nothing worth reading is left there,
  it stands where there is room, over a part of the strip.
- The pointer or a finger drags it by its title. It is sized at its corner, by
  the pointer or with the arrow keys. It is as large the next time
  (`localStorage`: it is about the person's screen, not about the page): one
  width, a second one while more options are open, and a height each for the
  list, the first fields and the steps, for these differ. Only the side that
  was pulled is kept. A double press on the corner gives it its own size back.
- It stands on the BODY, in a room that begins below the host's bar
  (`--ww-way-top`). So neither that bar nor a menu of the host covers it, and
  it cannot be dragged out of sight. A dialog that is higher than its room
  scrolls inside, with its title and its foot in sight. While a widget is
  chosen it stays where it came: the list gets longer and shorter with every
  letter, and the field one types in must not move. While the page is
  shown as text (ADR-0033) it is out of sight with the page, and keeps what was
  typed.
- Escape and × close it — Escape also while the keyboard is on the page, where
  nothing else answers it: not in a field there, nor while a list, a menu or a
  question is open. One Escape closes one thing. When something was typed it
  asks first, with the keyboard on the answer that loses nothing. The keyboard
  goes back to what opened the dialog, and after Add to the new widget.
- One press of Enter is one step. Held a little long, it does not go on to add
  the widget it has just chosen, nor from "Go on" to Add, nor to open again
  what it has just closed.
- Two of them may be open: a widget is added while another is set up. The one
  used last is in front, and Escape on the page is for that one
  (`dialog-order.ts`). The elements of each form have ids of their own
  (`form-ids.ts`); the test ids are the same.
- A step into another layout takes it away, for the place it is about is in
  the one shown. That is asked about first ("Leave the new widget out?").
- On a phone it is a sheet from the bottom. The page is seen above it, and
  scrolled so far that the place the widget goes to is, too — below the way
  back to the page, which stays at the top inside a widget. In the lowest
  windows Add is in sight rather than that place. The first field does not
  take the focus there: the phone's keyboard would cover half of what one came
  to see.

**On a page that is a builder** and has no edit open, as the playground's
`/builder`, Add places the widget at once. There `WidgetBuilder` is a card of
the page, "Add a widget", read from top to bottom:

- **1 · Choose a widget** — the catalog, searched or shown whole; each card
  a live preview under the widget's name in plain words (`widgetTitle`:
  "Infinite table"), its type quieter under it, its accessible name both
  ("Infinite table — antd-infinite-table").
- **2 · Set it up** — the chosen widget as a card (`widget-selected`) with
  **Change** (`widget-change`), then the whole form, in the parts and the words
  of the dialog's steps. Before a choice a quiet line says that the widget's
  needs are asked there.
- **Add to page** (`add-widget`) at the foot.
- **A pick closes the catalog at once** — the list is gone and the chosen
  widget's card (step 2) takes the keyboard's focus. The focus the picked
  card held does not keep the list open: a list left standing is between
  the choice and its form, and one that closes later — when the focus moves
  — shifts the form under the pointer between a press and its release, so
  the first click on the form is lost.
- **Change** opens the whole catalog, whatever was typed; a pick clears the
  search, so a query left behind never holds the catalog open over the form.
  Picking a widget again — the same one too — starts its form over: a
  removed widget may have freed a name, and the suggested paths are worked
  out anew.

In both:

- An added widget is a toast, "Added “Label” to the page" — in an edit with
  "It is kept when you save".
- A lock is an alert at the top in words (`add-widget-locked`), the
  overlay's lock in the bar's words: "Choose “Everyone” under ⋯ → See the
  page as".
- Titles are HEADINGS. The "still needed" line is always mounted (a polite
  live region, so a change of it is announced) and is Add's
  `aria-describedby` — a disabled button takes no focus. A catalog card's
  description is its `aria-describedby`. A field that is needed says so to a
  screen reader as well: "Text (needed)".
- A field stands under its name in plain words with what it is for below it,
  taken from the contract without the words of the code: "a place in the
  page's data", never "a store path". An action is listed by what it does and
  found by its name, too. A condition is a row that reads as a sentence: its
  fields have no names over them, and say them to a screen reader.
- The **widget editor** says "Still needed: …" the same way
  (`widget-save-missing`, Apply's description).

The headless half is `@wirework/builder`'s: `useWidgetSteps` (the steps, and
which fields are asked for first), `widget-catalog.ts` (the six, the groups,
what a word finds) and `live-preview.ts` (what the picture shows: the form, on
the page's own data where it reads that). `useWidgetForm`'s `missing` names
each gap by kind — `setting`, `items`, `input`, `reaction`, `action`,
`condition` — and name, in the order the form shows them; `valid` is `missing`
empty. That package makes no words. They are antd-builder's:
`widget-words.ts` (`widgetTitle`, `gapText`, `stillNeeded`) and
`field-words.ts` (the steps and the fields). `add-widget.feature` proves it.

### What the hooks gained

The logic stays in `@wirework/builder`:

- `usePageToolbar` returns `audience: { value, options, choose }`. `Audience`
  is `me`, `everyone` or `role:<name>`; `choose` maps it onto the host's
  existing `onToggleOverlay` and `onSelectRole` (me: overlay on; everyone:
  no role, overlay off; a role: that role). `audienceOf(target)` names a
  target.
- `usePageViews` returns `done: { kind, name, seq }`, the last action that
  succeeded, `page`, `customized` — what is the person's own on the page:
  settings, views without a name, named ones — and `backToOriginal`;
  `rolesApart` and `chosen`, which the strip says; and `submitUnless`, a
  `submit` that is told which names the UI says itself.
- `usePageEditing` returns `undo`, `redo`, `canUndo`, `canRedo`,
  `hiddenCells`, `restoreCell`, `placeWidget`, `chooseEngine` and `arrived`,
  and `save` answers what became of it: `committed`, `unchanged`, or
  `refused` and `invalid` (a form or a text that is not finished), which leave
  the session open.

What is the screen's — toasts, the questions, the clipboard, reading a
dropped file, the keyboard's place — is `useCustomizeUi` in the antd
package; its `useDiscardGuard` and `useSaveGuard` are exported. Every word is
in `customize-texts.ts` (`DEFAULT_CUSTOMIZE_TEXTS`), which a host overrides
through `texts` — each group word by word. The words of the text editor alone
are in `structure-texts.ts`, loaded with it, and given through the same
`labels`.

### A host that gives the bar less

`session` and `onAddWidget` are options. Without `session` the strip has no
Hidden, and Undo and Redo only where the host gives the page's structure as
text, which knows them too — and it does not say "Nothing is kept until you
save", because in such a host an added widget still may be. Without
`onAddWidget` there is no Add a widget. Without `PageView`'s `cellTitle` and
`removeLabel` the widgets go by their ids and the button says Remove. Words a
host gave for controls that are gone are taken and not used; a host that
translated the bar has new words to translate, and reads them in English until
it does.

### How it is proven

- `customize.feature`: what the bar and the strip say for each audience, one
  press and one Undo in all five engines, a widget shown again, the way back
  to the original and what it says first, no button cut off in a narrow
  window, the one menu behind three dots with the page's file under "Admin",
  the keyboard's place, everything that asks before changes are lost, the
  toasts, Save as saying for whom, the new version made beside Save, a locked
  action's reason, a refused name,
  Import page saying what the file holds before its destructive button is
  offered. `roles.feature` and `containers.feature`: an added widget is
  nobody's before Save; the way into a card asks first.
- The other scenarios drive the bar through `e2e/support/customize.ts`
  (`viewAction`, `pageAction`, `lockedAction`, `chooseAudience`,
  `discardingChanges`, `viewWords`).
- The stories (`customize-bar.stories.tsx`) and the unit tests of the hooks,
  the engines and the bar.

### Not built

- **Tools on the page itself**: moving and sizing by keyboard, a widget added
  under the one pointed at. The best next step.
- **One line per widget in the text.** In a narrow window a widget's line
  would be wrapped into several again.
- **Settings of a widget per view**, so that Back to the original leaves the
  named ones as they were (ADR-0006).
- **Undo** after a view is deleted, instead of the question: what is saved has
  no history.
- **Per-view actions in the list** (a ⋯ on every line): the hook acts on the
  shown view only.
- **A preview of a view before choosing it.**

## 4. Options weighed

| Option                                               | Verdict                                                                                                             |
| ---------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| A. Keep the four rows, reword them                   | Declined. The words improve; the fifteen equal controls, the inline panels and the silent loss stay.                |
| B. A side drawer "Customize" holding everything      | Declined. The view and the audience are what a person checks at a glance; behind a drawer they are invisible.       |
| C. One bar, menus for the actions, dialogs, a banner | Chosen. The two facts that matter in sight; the rest one click away; the edit's state impossible to miss.           |
| D. The overlay and the role kept as two controls     | Declined. One question — who is this for — answered by one list.                                                    |
| E. Inline panels kept, made prettier                 | Declined. They push the page, can stack, and trap neither focus nor Escape.                                         |
| F. Undo instead of confirmations                     | Both. An open edit has Undo; what is saved has no history, and there a question is honest about what is lost.       |
| G. The confirmations in the headless hooks           | Declined. Asking is the screen's business: the hooks stay the same for a host whose design system asks differently. |
| H. Two menus: "Actions" for the view, ⋯ for the page | Declined after use. Two buttons that both open a list of actions; one ⋯, the page's file a level down under Admin.  |
| I. The catalog open until the focus leaves it        | Declined after use. The list stood between a choice and its form, and closing late moved the form under a click.    |
| J. Whom it is for as a list, set before the edit     | Declined after use. It was set, forgotten, and the button said nothing of it. Now the button says it.               |
| K. The page's own tools beside the text, all at once | Declined. Eleven controls, the text and the page on the first screen; the page began under its lower edge.          |
| L. Settings tied to a view instead of the page       | Not now. It changes what is stored; the question before Back to the original says what goes.                        |
| M. "Save as a new version" as a button beside Save   | Declined for the arrow. As much weight for the rarer choice as for Save, and no room for it in a narrow window.     |
| N. Save asks each time: this version or a new one    | Declined. It changes what Save does, and asks everybody what few want.                                              |
