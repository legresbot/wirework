# The hostile corpus

Documents a person could store, or be sent, to get more from a page than
it gives them (doc/ADR/0019-security.md, "How the fixes are tested"):

- `page.json` — the page they are aimed at, as its authors wrote it: it
  SHOWS the session's roles, and what only an administrator is given is a
  view, a card's template and a button.
- `own-views.json` — a person's own views as they are saved. The page must
  show none of what they reach for; everything beside it still works.
  `refused` names the cells that do not work, `passedOver` the ones that
  are shown as they would be without the document.
- `refused-documents.json` — a person's document that is refused WHOLE: it
  says what such a document cannot say. Nobody reads any of it, on the page
  or inside a container.
- `view-files.json` — view files from somebody else. Import must refuse
  each, and name the cell.

`own-view.test.ts` reads every one. An attack found later is added; one
that is here is never changed to make a test pass.
