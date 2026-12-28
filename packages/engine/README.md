# @wirework/engine

The framework-free core of Wirework: registries, page resolution, boot
validation, reactions, tree editing. Depends on `@wirework/schema` (and
`zod`); knows nothing about React or any layout engine's template shape.

## Registries

`createRegistry({ contracts? })` (widgets), `createContracts()`,
`createActions()`, `createLayoutEngines()`, `createPredicates()` — each
with `register`, `get`, `keys`, `list`, and `seal()` once boot is over (a
later registration throws). A definition that breaks the registry's invariants throws a
`RegistrationError` whose message names the registry and the key; a widget claiming a
contract `kind` is checked against that contract, and the message names
the departing port or event. `layoutEngineProblems` is the conformance
check a layout-engine test runs.

## Pieces

An application's own things, registered one common way
(doc/ADR/0029-client-pages-in-pieces.md). A PIECE is made in its own folder
and registers nothing: `defineWidgetPiece({ contract, definition })`,
`definePredicate`, `defineAppearance`, and `defineAction` — which an
application makes once, typed for its services:
`export const defineAction = actionsOf<Services>()`. An action says the
services it `uses` and its handler is given exactly those. A LIST names one
owner's pieces — `definePieces({ page: "invoices", pieces, extends })` or
`{ common: true, … }` —, with what extends a widget under that widget
(`extends: { table: [cell, filter] }`) and `only("manager", piece)` for a
piece of one page template.

```ts
const pieces = collectPieces([common, ...pagePieces], { services, layout: 1, names });
registerPieces(registries, pieces); // widgets with their contracts, actions, predicates, appearances
createAntdWidgets({ pieces }); // a widget's factory reads the extension points it accepts
```

`collectPieces` throws a `RegistrationError` that names the piece: an owner
listed twice, a piece in the wrong list, a name that is malformed, the
library's (`antd-…`, `ag-grid-…`, `table-view-…`, `ww-…`), retired,
without a namespace (`names`: `{ namespaces, retired, legacy }`) or used
twice, a standard name taken without `replaces`, no description, a service
the application has not. Its result knows every piece's scope
(`scopeOf(sort, name)`); nothing reads the scope yet — validation and the
builder treat every piece as everybody's.

## Resolution

`resolvePage(input: ResolveInput): ResolvedPage` turns view models plus a
user's overlay into the plan a renderer draws: the engine, its validated
template, `ResolvedCell`s and warnings, or a page problem; every cell is a
`ResolvedCellOk` or carries a typed `CellProblem`, and an engaged fallback
is reported. `resolveTemplate` (a `TemplateResolution`) validates one page
template with its engine.

The base is read through LAYERS (doc/ADR/0012-roles.md): the entries of
`viewModels.roles.<role>` for the roles the user holds (`ResolveInput.roles`,
in the session's order from the broadest to the most specific), then the
user's overlay — the last layer that sets a thing wins, per page view, cell
template and setting. `overlayLayers(viewModels, roles, userViewModels, migrations)`
builds the list (`Overlays`) — without the user's document when it is refused:
`checkOverlay(userViewModels, migrations)` says why — and `pageTemplates(viewModels, overlays, page)`
layers the templates. The input says the layers ONE of two ways
(`ResolveLayers`): `roles` and `userViewModels` for a page, or `overlays`
ready-made for a layout inside a container (`innerOverlays`, or the
`overlays` of what `locateLayoutAt` found), with the `overlayProblem` its
plan should say. A plan carries the layers it was read through
(`ResolvedPage.overlays`). `updateRole` writes a role's entry with the same
functions that write the user's overlay; `selectUserCellView` chooses a
cell's template in an overlay.

The user's own layer ARRANGES what the page gives them
(doc/ADR/0019-security.md, "A personal view arranges what the page gives"). A
cell in a layout read through it is the page's — the same id, widget and
model at that place, in the shared page or in the views of the roles held —
or a `foreign-cell` problem; `awaiting-roles` while the roles are
`undefined` and some role would give it. It is shown in a template the page
shows THAT cell in: one that a layout of the page names for it, or that a
role held picks for it; any other name falls back to the page's own, with a
`fallback` note. So to let people choose a template for a cell, name it in
one of the page's views; for a cell inside a container, let a role pick it.
`overlayLayers` marks that layer
(`Layer.own`), so build the list with it: a layer you put together yourself
and do not mark is read as a page author's, unchecked. A container's layout
is found in its template or in its schema's default, by `contains`; one that
the widget makes in its code is given to `innerOverlays` as its last
argument, and counts while the person has no setting of that widget.
`givenAt(input, place)` answers for one cell — `holds`, and `shows` in a
template — where a person's layer stands: `ownPlace(plan.overlays)`, nothing on
a page read without one.
`viewLayoutCells` reports a view file's such cells, the ones in another
template, and a container with a layout for a template it is not shown in, as
`foreign`; give it the `roles` of who it is for.

Breaking since 26 December 2026: `innerOverlaysAt` is gone — `locateLayoutAt`
returns the `overlays` its layout is read through, and the `container` with
its widget and model; `innerOverlays` takes the
container cell (`{ key, widget, model, template }`) instead of its key;
`CellProblem` has the kinds `foreign-cell` and `awaiting-roles`; a user's
choice of a template the page does not show them that cell in falls back —
also one that the page's authors have replaced and kept: the user's settings
for it stay stored and are not shown, and a view file that names it is
refused; `viewLayoutCells` returns `foreign`; `ResolvedPage` has `overlays`, also on
a page that cannot render; `overlayLayers` leaves out a user's document that
is refused, and one stamped with a format above 1 unless you give it your
`migrations`. `validateViewModels` reports a widget that a user's own view
holds and the page no longer has as an ERROR, so `ok` is false: an
application that does not start then should look at the `location` first
(`user pages.…`).

Breaking since 6 November 2026: `pageTemplates` and `locateLayoutAt` take a
list of overlays instead of one; `innerOverlayAt` became `innerOverlaysAt`
over a list; `ValidateInput` is no longer `Omit<ResolveInput, "page">`.

## Validation

`validateViewModels(input)` walks every template of every tree at boot —
the shared page as everyone sees it, then once more through each layer (a
role's entry read with the roles before it in `knownRoles`' order, the
user's overlay) at the layer's location (`roles.admin pages.runs.default`,
`user pages.runs.templates.mine`), so a problem a layer causes names the
layer and what the shared page reported is not repeated — and into every
layout a container holds (`… (#card-1) content cell[0] (#inner)`), refusing
one nested deeper than `MAX_LAYOUT_DEPTH`. The
user's overlay is read as if they held every role: a template that no role is
shown the cell in is a warning, one that only some role is shown is not
reported. It warns about a layer's view nobody has and a role outside
`knownRoles` (the application's roles, when the host gives them).
`problemText`, `errorText` and `issuesText` turn thrown values and
validator issues into sentences.

## Appearances

How a conditional widget appears and disappears (`appear` / `disappear`,
doc/ADR/0008-conditions.md "Appearance") is a NAME from the sixth registry:
`createAppearances()` starts with the standard five (`standardAppearances`)
and takes the host's own (`{ name, description }`, the name kebab-case, the
animation itself `@keyframes ww-<name>` in the host's stylesheet);
`STANDARD_APPEARANCES` is the standard set alone, sealed.
`appearanceProblems(viewModel, appearances?)` reports a name nobody
registered — part of `contractProblems`, given `ResolveInput.appearances`.

## Layouts inside widgets

doc/ADR/0009-containers.md: a container's template holds a page template in
a setting its definition names in `contains`. `layoutsOf(definition,
viewModel)` lists the layouts held (`{ path, template }` — `content`, or
`tabs.0.content` for an item of a list); `layoutPart(viewModel, path)` says
which of several one is, by its number and its label; `innerCellKey`, `innerOverlay` and
`innerOverlays` give the overlay layers as the cells inside see them
(`card-1/button`);
`chainSteps(at)` reads a chain of containers; `layoutPathAt(layoutEngines,
viewModels, page, at)` finds where such a layout lives in the view models;
`cellsWithin(registry, layoutEngines, viewModels, template)` lists a
layout's cells, the ones inside its containers included, in every template
a container has; `layoutsSetInside(entry)` lists the layouts that a role's
or a person's entry for a page puts inside its containers. The registry
refuses a `contains` naming a setting the widget does not have.

## Events and reactions

`createEmitter` (a cell-scoped, validating `emit`: an undeclared name or a
refused payload throws), `bindReactions` / `bindCellReactions` (a page's or
one cell's declared reactions on the bus), `withDefaultReactions` /
`defaultReaction` / `sameReaction` (the write-back an event does by
default, in place first under its event — what `checkTemplate` applies to
every resolved view model), `emitPageLoad` (the page has opened),
`readableStore` (the read side a widget receives).

## Conditions

A widget's `when` (doc/ADR/0008-conditions.md) names predicates from the
fifth registry: `createPredicates()` starts with the standard eight and
takes the host's own (`runs/retryable`), checked like every registration
(a name in the action grammar, a `test`, a `phrase`, a `description`, an
`argument` that validates); `STANDARD_PREDICATES` is the standard set
alone, sealed, what every function here uses when no registry is given.
`holds(when, read, predicates?)` evaluates a condition against whatever
`read` gives at a path, `whenPaths` lists what it reads, `testText` /
`whenText` are its one wording ("unless run.error is empty"), and
`whenProblems` what resolve and boot validation report (an unknown
predicate, a literal it refuses, takes none of or lacks) — part of
`contractProblems`, given `ResolveInput.predicates`. A member written in
words (`{ expression }`, the constructor: `and`, `or`, `not`, parentheses
over `path phrase value` leaves) is parsed once per registry and text
(`parsedExpression`, `ConditionNode`, `ParsedExpression`); one that cannot
be read is a problem with the reason, and never holds.

## Trees and paths

`pageTemplates`, `updatePageTemplate`, `updateWidgetTemplate`,
`updateUserPageTemplate`, `updateUserCellSettings`, `removeUserCell` — pure
edits of the trees; `suggestedInputPaths`, `boundPaths`,
`compatibleStorePaths` — the store paths a builder proposes, holds and
offers.
