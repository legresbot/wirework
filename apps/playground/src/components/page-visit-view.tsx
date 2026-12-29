/**
 * The view of ONE page visit — ONLY presentation (guidelines: render-only
 * components). Left: the visit's state tree (editable) and the collapsed
 * diagnostics; right: the page toolbar, the builder or a widget editor when
 * they apply, and the live page. All logic lives in hooks/use-playground.ts,
 * which composes the @wirework/builder hooks. The router keys this component
 * by visit, so every piece of UI state here starts over with the visit.
 */
import { Flex, Select, Typography } from "antd";
import { PageView } from "@wirework/react";
import { CustomizeBar, PageStructure, WidgetBuilder, WidgetEditor } from "@wirework/antd-builder";
import type { PageVisit, Playground } from "../host/boot";
import type { InsideHistory } from "../host/inside-history";
import { pageTitle } from "../host/routes";
import { useInsideHistory } from "../hooks/use-inside-history";
import { useLeaveGuard } from "../hooks/use-leave-guard";
import { BUILDER_PAGE, usePlayground } from "../hooks/use-playground";
import { CollapsibleCard } from "./collapsible-card";
import { EventLog } from "./event-log";
import { StateInspector } from "./state-inspector";

export interface PageVisitViewProps {
  playground: Playground;
  visit: PageVisit;
  inside: InsideHistory;
}

export function PageVisitView({ playground, visit, inside }: PageVisitViewProps) {
  const {
    registry,
    contracts,
    layoutEngines,
    actions,
    predicates,
    appearances,
    store,
    bus,
    report,
    rejections,
    page,
    at,
    goTo,
    goesInside,
    stateSections,
    layoutPage,
    target,
    roles,
    people,
    person,
    signInAs,
    adding,
    askToAdd,
    asked,
    stopAdding,
    spot,
    addLock,
    addWidget,
    onSetUp,
    editLayout,
    wrapInCard,
    nameOf,
    titleOf,
    removeLabel,
    templateChoice,
    toolbar,
    views,
    exporting,
    importing,
    instructing,
    catalog,
    session,
    structure,
    shownViewModels,
    shownUserViewModels,
    editing,
    changeLayout,
    arrived,
    removeCellById,
    resetLayout,
    ownLayoutCells,
    editingCell,
    selectCell,
    clearCell,
    saveWidget,
    plan,
    reloadKey,
  } = usePlayground(playground, visit);
  // Leaving the page, or signing in as somebody else, with unsaved changes asks first (doc/ADR/0026).
  const leave = useLeaveGuard(toolbar, structure.open);
  // Inside a widget the browser's Back leads one level up (doc/ADR/0009).
  useInsideHistory(inside, { visit: visit.id, at, goTo, enters: goesInside, asking: leave.asking });

  return (
    /* Left: state tree (editable) + collapsed diagnostics. Right: the live app. */
    <div className="pg-columns">
      <div className="pg-side">
        {/* A demo page's own data and views, then the global settings and session; the builder's store whole. */}
        <StateInspector store={store} sections={stateSections} />
        <EventLog bus={bus} />
        <CollapsibleCard
          id="validation"
          title="Validation"
          summary={
            <span data-testid="validation-status">
              {/* Warnings (an engaged fallback) do not fail a boot. */}
              {report.ok
                ? report.warnings.length === 0
                  ? "view models: OK"
                  : `view models: OK, ${report.warnings.length} warning(s)`
                : `view models: ${report.errors.length} problem(s)`}
            </span>
          }
        >
          <ul data-testid="validation-report" className="pg-report">
            {report.problems.map((problem) => (
              <li key={`${problem.location}:${problem.message}`} data-severity={problem.severity}>
                <Typography.Text code>{problem.location}</Typography.Text>{" "}
                <Typography.Text type={problem.severity === "error" ? "danger" : "warning"}>
                  {problem.severity}
                </Typography.Text>{" "}
                <Typography.Text type="secondary">— {problem.message}</Typography.Text>
              </li>
            ))}
          </ul>
        </CollapsibleCard>
        <CollapsibleCard
          id="registration"
          title="Broken-widget registration"
          summary={`${rejections.length} definitions checked`}
        >
          <ul data-testid="registration-report" className="pg-report">
            {rejections.map((line) => (
              <li key={line} data-rejected={!line.includes("ACCEPTED")}>
                <Typography.Text type="secondary">{line}</Typography.Text>
              </li>
            ))}
          </ul>
        </CollapsibleCard>
      </div>

      <div>
        {/* The page's title for a screen reader, which jumps by headings; the eye has it in the bar (doc/ADR/0035-breadcrumbs.md). */}
        <h1 className="pg-page-title">{pageTitle(page)}</h1>
        {/* "Sign in as" (doc/ADR/0012-roles.md): the HOST's, not a widget — the session request goes out again for the person picked. */}
        {people ? (
          <Flex gap="small" align="center" className="pg-sign-in" data-visit={visit.id} data-person={person ?? ""}>
            <label htmlFor="sign-in-as">Signed in as</label>
            <Select<string>
              id="sign-in-as"
              data-testid="sign-in-as"
              className="pg-sign-in-select"
              size="small"
              {...(person === undefined ? { placeholder: "signing in…" } : { value: person })}
              onChange={(next: string) => leave.guarded(() => signInAs(next))}
              options={people}
            />
          </Flex>
        ) : null}
        {/* The page's customization in one bar (doc/ADR/0026-customization-ux.md): what it is shown as, "Customize for
            me" and the strip of an open edit — and, in its menu, the whole shared page as a file (doc/ADR/0011-pages-as-code.md). */}
        {leave.holder}
        <CustomizeBar
          toolbar={toolbar}
          views={views}
          exporting={exporting}
          importing={importing}
          instructing={instructing}
          structure={structure}
          session={session}
          onAddWidget={askToAdd}
          cellTitle={nameOf}
          pageTitle={pageTitle}
        />
        <Typography.Paragraph type="secondary" data-testid="visit-note" className="pg-note">
          {page === BUILDER_PAGE
            ? "Opening this page starts it from its initial state: no data at all."
            : "Opening a page starts its own data over. The demo app's global state (app, view models, your overlay) stays until you open the builder or reload."}
        </Typography.Paragraph>

        {/* The page and what is done on it — or, while the edit shows it, the page's structure as text in their place
            (doc/ADR/0033-page-structure-as-text.md). They stay mounted under it: a form half filled in is kept. */}
        <PageStructure structure={structure} session={session} cellTitle={nameOf} catalog={catalog} store={store}>
          {adding ? (
            <WidgetBuilder
              registry={registry}
              contracts={contracts}
              store={store}
              actions={actions}
              predicates={predicates}
              appearances={appearances}
              page={page}
              addLock={addLock}
              onAdd={addWidget}
              onSetUp={onSetUp}
              asked={asked}
              onClose={stopAdding}
              spot={spot}
            />
          ) : null}

          {editingCell ? (
            <WidgetEditor
              /* A fresh form per cell — and per template: a template chosen for an overlay prefills the form anew. */
              key={`${editingCell.key}:${editingCell.template ?? ""}`}
              cell={editingCell}
              store={store}
              actions={actions}
              predicates={predicates}
              appearances={appearances}
              templates={templateChoice}
              onSave={saveWidget}
              onCancel={clearCell}
            />
          ) : null}

          <PageView
            /* The page — or, inside a container, the layout shown under its nested name (doc/ADR/0009-containers.md). */
            page={layoutPage}
            viewModels={shownViewModels}
            userViewModels={shownUserViewModels}
            roles={roles}
            registry={registry}
            layoutEngines={layoutEngines}
            actions={actions}
            predicates={predicates}
            appearances={appearances}
            /* The host already resolved this page (use-page-editing); reuse
               that plan instead of resolving the same inputs again. */
            plan={plan}
            store={store}
            bus={bus}
            editable={editing}
            onLayoutChange={changeLayout}
            onEditCell={selectCell}
            onRemoveCell={removeCellById}
            /* A new widget goes to the place it is asked for at: an area drawn, a slot pressed (doc/ADR/0013-css-grid.md). */
            onNewWidget={askToAdd}
            /* A widget is called by what it says; taken out of a view of one's own or a role's it is hidden, not gone — unless only that view has it. */
            cellTitle={titleOf}
            removeLabel={removeLabel}
            arrived={arrived}
            /* A container's content is edited as a layout — the user's own copy with the overlay on; a cell is wrapped in a card on the shared page only. */
            onEditLayout={editLayout}
            wrapCell={target === "base" ? { label: "Wrap in a card", onWrap: wrapInCard } : undefined}
            /* In a user's or a role's view every container can go back to the layout it had: its own one is dropped. */
            resetLayout={
              target === "base"
                ? undefined
                : { label: "Reset to original", cells: ownLayoutCells, onReset: resetLayout }
            }
            /* After Add and after Save page the page loads again: its `load`
               event and its widgets' run by the new configuration. */
            reloadKey={reloadKey}
            /* Every widget can be shown alone across the page (doc/ADR/0027-one-widget-alone.md). */
            focusable
          />
        </PageStructure>
      </div>
    </div>
  );
}
