/**
 * The CUSTOMIZE BAR — render-only (doc/ADR/0026-customization-ux.md): one line above the page. At its left what the
 * page is shown as ("Showing Original page"), at its right ONE button that says whose page it changes ("Customize for
 * me"), the same for somebody else behind its arrow, and behind three dots what a person seldom needs. While the page
 * is changed the line gives way to a strip (edit-strip.tsx) that says whose page it is, who will see it, and offers
 * Undo, Discard and Save. What is done with a view or the page file happens in a dialog, what succeeded is confirmed
 * in a toast, and nothing is thrown away — or saved on the way to something else — without asking.
 *
 * The logic is @wirework/builder's hooks' (usePageToolbar, usePageEditing, usePageStructure, usePageViews,
 * usePageExport, usePageImport, usePageInstructions); what is the screen's — toasts, questions, the clipboard, the
 * keyboard's place — is useCustomizeUi's. Every word is in `customize-texts.ts`, which a host overrides through
 * `texts`.
 */
import { useId, useMemo, useState } from "react";
import { ExportOutlined, ImportOutlined, RobotOutlined } from "@ant-design/icons";
import { Button, Flex, Select, type MenuProps } from "antd";
import { lazyComponent } from "@wirework/react";
import type {
  PageExportState,
  PageImportState,
  PageInstructionsState,
  PageStructureState,
  PageToolbarState,
  PageViewsState,
} from "@wirework/builder";
import { CustomizeButton } from "./customize-button";
import { ActionLabel, CustomizeMenu } from "./customize-menu";
import {
  forAudience,
  textsOf,
  textsWhileRefused,
  type CustomizeTexts,
  type CustomizeTextsInput,
} from "./customize-texts";
import { EditStrip, type CustomizeSession } from "./edit-strip";
import { useFormsAhead } from "./lazy-widget-forms";
import { useCustomizeUi, type CustomizeUi } from "./use-customize-ui";
import { useLazyDialogs, type DialogState } from "./use-lazy-dialogs";
import { audienceShown } from "./use-save-guard";
import { ViewSwitcher } from "./view-switcher";
import { cellTitle as titleOfCell, type CellTitle } from "./widget-words";

/** In place of the dialogs until their code is there — and, when it does not arrive, a problem with "Load again". */
const CustomizeDialogs = lazyComponent(() => import("./customize-dialogs"), {
  name: "dialogs",
  failed: "This could not be loaded.",
  minHeight: "0",
});

export interface CustomizeBarProps {
  toolbar: PageToolbarState;
  /** The page's views; without them the bar has no view switcher (a host with one layout per page). */
  views?: PageViewsState | undefined;
  /** The page as a file — offered under "Admin" in the view's menu when given (in a menu of its own without views). */
  exporting?: PageExportState | undefined;
  importing?: PageImportState | undefined;
  /** The instructions for an AI agent that is to change the page — offered beside the page's file when given. */
  instructing?: PageInstructionsState | undefined;
  /**
   * The page's structure as text (doc/ADR/0033-page-structure-as-text.md): the strip's Copy, "Compare side by side" and
   * "Visual editor" while the edit shows it, "Text editor" while it shows the page. The text itself, and the comparison,
   * are `PageStructure`'s, around the page.
   */
  structure?: PageStructureState | undefined;
  /**
   * The edit session (`usePageEditing`): Undo, Redo and the hidden widgets. Given, the strip says that nothing is
   * kept before Save — so give it where every change is the session's, an added widget (`placeWidget`) too.
   */
  session?: CustomizeSession | undefined;
  /** Show the form that adds a widget: the strip offers "Add a widget" while it is given. */
  onAddWidget?: (() => void) | undefined;
  /** What a hidden widget is called; what it says on the page when absent (`cellTitle`). */
  cellTitle?: CellTitle | undefined;
  /**
   * What a page of the application is called, by its name in the view models: a person whose stored views are refused
   * is told which pages lose them. The name itself where it answers nothing — the application may have it no more.
   */
  pageTitle?: ((page: string) => string | undefined) | undefined;
  /** The words, over the defaults (English) — the labels one by one. */
  texts?: CustomizeTextsInput | undefined;
}

/** The layout engine: a choice only while the layout is empty — after that it is a word of the page's text. */
function EngineSelect({
  choice: { engines, chosen },
  onSelect,
  texts,
}: {
  choice: NonNullable<PageToolbarState["engineChoice"]>;
  onSelect: (name: string) => void;
  texts: CustomizeTexts;
}) {
  const id = useId();
  return (
    <span className="ww-customize-engine">
      <label htmlFor={id} className="ww-customize-label">
        {texts.labels.layout}
      </label>
      <Select
        id={id}
        data-testid="engine-select"
        className="ww-customize-engine-select"
        placeholder={texts.labels.chooseLayout}
        {...(chosen === undefined ? {} : { value: chosen })}
        onChange={onSelect}
        options={engines.map((name) => ({ value: name, label: name }))}
      />
    </span>
  );
}

/**
 * Inside a container (doc/ADR/0009-containers.md): the way back up, a crumb per layout. A list of our own: antd's
 * Breadcrumb would be 6 kB more for every visitor of every page (doc/ADR/0018-lazy-widgets.md).
 */
function LayoutCrumbs({ toolbar: { crumbs, goTo }, ui }: { toolbar: PageToolbarState; ui: CustomizeUi }) {
  const last = crumbs.length - 1;
  return (
    <nav data-testid="layout-crumbs">
      <ol className="ww-customize-crumbs">
        {crumbs.map((crumb, index) => (
          <li key={crumb.at ?? ""}>
            {index === last ? (
              <span data-testid="layout-crumb">{crumb.label}</span>
            ) : (
              <Button
                type="link"
                size="small"
                data-testid="layout-crumb"
                className="ww-customize-crumb"
                onClick={() => ui.savingEdit(() => goTo?.(crumb.at))}
              >
                {crumb.label}
              </Button>
            )}
          </li>
        ))}
      </ol>
    </nav>
  );
}

export function CustomizeBar({
  toolbar,
  views,
  exporting,
  importing,
  instructing,
  structure,
  session,
  onAddWidget,
  cellTitle = titleOfCell,
  pageTitle,
  texts,
}: CustomizeBarProps) {
  // The same words object while the host's are the same: what the hooks build from it keeps its identity.
  const given = useMemo(() => textsOf(texts), [texts]);
  const refused = views?.customized?.refused;
  const words = useMemo(() => textsWhileRefused(given, refused, pageTitle), [given, refused, pageTitle]);
  const { labels } = words;
  // The text knows what was typed in it; without a text the session's changes are all there is.
  const history = structure ?? session;
  const ui = useCustomizeUi(toolbar, views, words, structure, history, session, cellTitle);
  const { engineChoice, hasPage, editing } = toolbar;
  useFormsAhead(editing);
  const [askingRole, setAskingRole] = useState(false);
  const addingRole: DialogState = { panel: askingRole ? "add-role" : undefined, close: () => setAskingRole(false) };
  const dialogs = useLazyDialogs(
    CustomizeDialogs,
    [views, exporting, importing, instructing, addingRole],
    editing ? ui.bannerId : ui.editId,
  );
  const audience = audienceShown(toolbar);

  const fileLock = (lock: PageExportState["editLock"]): string | undefined =>
    lock === undefined ? undefined : words.editLocks[lock];
  const pageItems: NonNullable<MenuProps["items"]> = [
    ...(exporting === undefined
      ? []
      : [
          {
            key: "page-export",
            icon: <ExportOutlined />,
            disabled: !exporting.canExport,
            label: (
              <ActionLabel testId="page-export-open" text={labels.exportPage} reason={fileLock(exporting.editLock)} />
            ),
            onClick: exporting.open,
          },
        ]),
    ...(importing === undefined
      ? []
      : [
          {
            // Not "import": that is the view's, in the same menu.
            key: "page-import",
            icon: <ImportOutlined />,
            disabled: !importing.canImport,
            label: (
              <ActionLabel testId="page-import-open" text={labels.importPage} reason={fileLock(importing.editLock)} />
            ),
            onClick: () => ui.endingEdit(importing.open),
          },
        ]),
    ...(instructing === undefined
      ? []
      : [
          {
            key: "page-instructions",
            icon: <RobotOutlined />,
            disabled: !instructing.canExport,
            label: (
              <ActionLabel
                testId="page-ai-open"
                text={labels.exportInstructions}
                reason={fileLock(instructing.editLock)}
              />
            ),
            onClick: instructing.open,
          },
        ]),
  ];

  const menu = <CustomizeMenu toolbar={toolbar} views={views} texts={words} ui={ui} admin={pageItems} />;
  /** In a session that is told of it the engine is a change like another; else choosing it starts the layout over. */
  const kept = session !== undefined && structure?.changed !== true;
  const engine =
    engineChoice === undefined ? null : (
      <EngineSelect
        choice={engineChoice}
        texts={words}
        onSelect={(name) => (kept ? toolbar.selectEngine(name) : ui.guarded(() => toolbar.selectEngine(name)))}
      />
    );

  return (
    <section
      className="ww-customize"
      data-testid="layout-toolbar"
      data-mode={editing ? "editing" : "view"}
      aria-label={labels.section}
    >
      {ui.toastHolder}
      {ui.modalHolder}
      {ui.guardHolder}
      {toolbar.crumbs.length > 1 ? <LayoutCrumbs toolbar={toolbar} ui={ui} /> : null}
      {editing ? (
        <EditStrip
          toolbar={toolbar}
          audience={audience}
          views={views}
          structure={structure}
          session={session}
          history={history}
          onAddWidget={onAddWidget}
          cellTitle={cellTitle}
          pageTitle={pageTitle}
          texts={words}
          ui={ui}
          engine={engine}
          menu={menu}
        />
      ) : (
        <Flex wrap gap="middle" align="center" className="ww-customize-row">
          <ViewSwitcher toolbar={toolbar} audience={audience} views={views} texts={words} ui={ui} />
          <span className="ww-customize-begin">
            {engine}
            {menu}
            {hasPage ? (
              <CustomizeButton
                toolbar={toolbar}
                audience={audience}
                onAddRole={() => setAskingRole(true)}
                texts={words}
                ui={ui}
              />
            ) : null}
          </span>
        </Flex>
      )}
      {dialogs.shown ? (
        <CustomizeDialogs
          newRole={toolbar.newRole}
          addingRole={addingRole}
          views={views}
          exporting={exporting}
          importing={importing}
          instructing={instructing}
          audience={forAudience(words.audiences, audience)}
          texts={words}
          ui={ui}
        />
      ) : null}
      {dialogs.failed ? (
        <Button size="small" className="ww-customize-dismiss" data-testid="dialogs-dismiss" onClick={dialogs.dismiss}>
          {labels.close}
        </Button>
      ) : null}
    </section>
  );
}
