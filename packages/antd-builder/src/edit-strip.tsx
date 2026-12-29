/**
 * THE STRIP over the page while it is changed — render-only (doc/ADR/0026-customization-ux.md). It says what people
 * are most afraid of getting wrong before they do it: whose page this is and who will see it — in another colour when
 * that is anybody but oneself —, which version it is, how many changes wait, and that nothing is kept before Save,
 * whose button says once more for whom. Its buttons do not come and go with the first change, so the page under it
 * stays where it was: what has nothing to do yet is there, and disabled.
 */
import { useId, type ReactNode } from "react";
import {
  CodeOutlined,
  CopyOutlined,
  DiffOutlined,
  EditOutlined,
  EyeInvisibleOutlined,
  EyeOutlined,
  LayoutOutlined,
  LockOutlined,
  PlusOutlined,
  RedoOutlined,
  UndoOutlined,
} from "@ant-design/icons";
import { Button, Dropdown } from "antd";
import type {
  AudienceOption,
  PageStructureState,
  PageToolbarState,
  PageViewsState,
  usePageEditing,
} from "@wirework/builder";
import {
  counted,
  filled,
  forAudience,
  problemTextAtLine,
  structureProblemText,
  viewTitle,
  type CustomizeTexts,
} from "./customize-texts";
import { SaveButton } from "./save-button";
import type { CustomizeUi, EditHistory } from "./use-customize-ui";
import type { CellTitle } from "./widget-words";
import type { WidgetAsked } from "./use-add-dialog";

/** What the open edit takes back, hides and shows again, and takes along from an open form: what `usePageEditing` returns. */
export type CustomizeSession = Pick<
  ReturnType<typeof usePageEditing>,
  "undo" | "redo" | "canUndo" | "canRedo" | "hiddenCells" | "restoreCell"
> &
  Partial<Pick<ReturnType<typeof usePageEditing>, "leaveCell" | "goesForGood" | "cells">>;

export interface EditStripProps {
  toolbar: PageToolbarState;
  audience: AudienceOption;
  views: PageViewsState | undefined;
  structure: PageStructureState | undefined;
  session: CustomizeSession | undefined;
  history: EditHistory | undefined;
  onAddWidget: ((asked: WidgetAsked) => void) | undefined;
  cellTitle: CellTitle;
  /** What a page of the application is called, by its name in the view models. */
  pageTitle: ((page: string) => string | undefined) | undefined;
  texts: CustomizeTexts;
  ui: CustomizeUi;
  /** The layout engine's choice, while the layout is empty; and the three dots. */
  engine: ReactNode;
  menu: ReactNode;
}

/**
 * Which version is changed — said where the page has several: one's own by its name, else what the new one begins with.
 * Another version chosen for a role IS the change: what the role will see.
 */
function versionText({ shown, chosen, views }: PageViewsState, audience: AudienceOption, texts: CustomizeTexts) {
  if (shown === undefined || views.length < 2) return undefined;
  if (chosen) return filled(texts.labels.roleWillSee, { role: audience.role ?? "", name: viewTitle(shown, texts) });
  const own =
    audience.kind === "me"
      ? shown.kind === "user"
      : audience.kind === "everyone"
        ? shown.kind === "base"
        : shown.kind === "role" && shown.role === audience.role;
  const { changingVersion, startingFrom } = texts.labels;
  return filled(own ? changingVersion : startingFrom, { name: viewTitle(shown, texts) });
}

/**
 * How many changes wait. Over the text no number is said — what differs is counted beside it, and these are the edit's,
 * which may be more or fewer —, but what is not in the text is: the settings of a widget.
 */
export function changesText(
  pending: number,
  structure: PageStructureState | undefined,
  { labels }: CustomizeTexts,
): string {
  const { noChanges, samePage, unsavedBeside, unsaved, unsavedMany } = labels;
  if (structure?.open !== true) return pending === 0 ? noChanges : counted(pending, unsaved, unsavedMany);
  if (pending === 0) return structure.differs ? samePage : noChanges;
  return !structure.differs && structure.settingsBeside ? unsavedBeside : counted(undefined, unsaved, unsavedMany);
}

/** Hidden widgets by the names they had, each brought back by a press. */
function HiddenWidgets({
  session: { hiddenCells, restoreCell },
  cellTitle,
  texts,
}: {
  session: CustomizeSession;
  cellTitle: CellTitle;
  texts: CustomizeTexts;
}) {
  return (
    <Dropdown
      trigger={["click"]}
      autoFocus
      disabled={hiddenCells.length === 0}
      menu={{
        items: hiddenCells.map((cell) => ({
          key: cell.id,
          icon: <EyeOutlined />,
          label: (
            <span data-testid="hidden-widget" data-cell={cell.id}>
              {cellTitle(cell.id, cell)}
            </span>
          ),
          onClick: () => restoreCell(cell.id),
        })),
      }}
    >
      <Button icon={<EyeInvisibleOutlined />} data-testid="page-hidden" disabled={hiddenCells.length === 0}>
        {filled(texts.labels.hidden, { count: String(hiddenCells.length) })}
      </Button>
    </Dropdown>
  );
}

export function EditStrip({
  toolbar,
  audience,
  views,
  structure,
  session,
  history,
  onAddWidget,
  cellTitle,
  pageTitle,
  texts,
  ui,
  engine,
  menu,
}: EditStripProps) {
  const { labels } = texts;
  const { pendingChanges, alsoRoles = [], alsoPages = [] } = toolbar;
  const alsoEveryone = audience.kind === "role" && toolbar.reachesEveryone;
  const problem = structure?.problem;
  const inText = structure?.open === true;
  const ofPage = inText && structure.view === "page";
  /** Inside a widget: what it is called. The text of the whole page is of the page, wherever somebody asked for it. */
  const inside = toolbar.crumbs.length > 1 && !ofPage ? (toolbar.crumbs.at(-1)?.label ?? "") : undefined;
  const version = views === undefined ? undefined : versionText(views, audience, texts);
  const apart = audience.kind === "everyone" ? (views?.rolesApart ?? []) : [];
  // Taken out of the only layout that has them: until Save they are under "Hidden" like the others, then nowhere.
  const gone = (session?.hiddenCells ?? [])
    .filter((cell) => session?.goesForGood?.(cell.id) === true)
    .map((cell) => cellTitle(cell.id, cell));
  const lockId = useId();
  // The permission may go while the edit is open: what waits cannot be saved then, and Save says why.
  const lock = pendingChanges === 0 ? undefined : toolbar.editLock;
  const saveBlockedBy = lock !== undefined ? lockId : problem !== undefined ? structure?.problemId : undefined;
  return (
    <div
      id={ui.bannerId}
      tabIndex={-1}
      className="ww-customize-banner"
      role="region"
      aria-label={labels.banner}
      data-testid="edit-banner"
      data-audience={audience.kind}
    >
      <div className="ww-customize-banner-text">
        <span>
          <EditOutlined className="ww-customize-banner-icon" />{" "}
          <strong>
            {inside === undefined
              ? forAudience(texts.changing, audience)
              : filled(forAudience(texts.changingInside, audience), { name: inside })}
          </strong>{" "}
          {forAudience(texts.whoSees, audience)}
          {inside !== undefined && toolbar.otherTemplate
            ? ` ${filled(forAudience(texts.otherForm, audience), { name: inside })}`
            : null}
          {apart.length === 0 ? null : ` ${filled(labels.rolesApart, { roles: apart.join(", ") })}`}
          {alsoEveryone ? ` ${texts.alsoEveryone.whoSees}` : null}
          {alsoRoles.length === 0 ? null : ` ${filled(texts.alsoRoles.whoSees, { roles: alsoRoles.join(", ") })}`}
          {ofPage && toolbar.everyVersion === "inside" ? ` ${texts.insideChanged}` : null}
          {alsoPages.length === 0
            ? null
            : ` ${filled(texts.alsoPages, { pages: alsoPages.map((page) => pageTitle?.(page) ?? page).join(", ") })}`}
          {version === undefined ? null : <span data-testid="edit-banner-note"> {version}</span>}
        </span>
        <span>
          <strong
            className={ofPage ? "ww-structure-changed" : undefined}
            data-testid="pending-changes"
            aria-live="polite"
          >
            {changesText(pendingChanges, structure, texts)}
          </strong>{" "}
          <span className="ww-customize-quiet">
            {!inText ? (
              labels.dragHint
            ) : ofPage ? (
              <span className="ww-structure-wide">{labels.wholePageHint}</span>
            ) : inside === undefined ? (
              labels.textHint
            ) : (
              filled(labels.textHintInside, { name: inside })
            )}
            {/* Said only where it is so: a host that adds widgets at once does not give its session. */}
            {session === undefined ? null : ` ${labels.saveHint}`}
            {gone.length === 0 ? null : ` ${filled(labels.goneHint, { names: gone.join(", ") })}`}
          </span>
        </span>
        {toolbar.lostChanges === 0 ? null : (
          <span data-testid="lost-changes">{counted(toolbar.lostChanges, labels.lostChange, labels.lostChanges)}</span>
        )}
      </div>
      <div className="ww-customize-banner-tools">
        {structure === undefined ? null : inText ? (
          <>
            {/* Outlined in the accent: seen before the others, while Save stays the one filled button. */}
            <Button
              color="primary"
              variant="outlined"
              icon={<LayoutOutlined />}
              data-testid="page-structure-back"
              onClick={() => ui.leaveStructure()}
            >
              {labels.goBack}
            </Button>
            <Button icon={<CopyOutlined />} data-testid="page-structure-copy" onClick={() => ui.copy(structure.text)}>
              {labels.copy}
            </Button>
            <Button
              icon={<DiffOutlined />}
              data-testid="page-structure-compare"
              disabled={!structure.differs}
              onClick={structure.compare}
            >
              {labels.compare}
            </Button>
          </>
        ) : (
          <Button icon={<CodeOutlined />} data-testid="page-structure-show" onClick={structure.show}>
            {labels.showStructure}
          </Button>
        )}
        {engine}
        {onAddWidget === undefined ? null : (
          <Button
            icon={<PlusOutlined />}
            data-testid="page-add-widget"
            onClick={({ currentTarget: opener }) =>
              ui.leaveStructure(() => onAddWidget({ opener, beside: ui.underStrip(opener) }))
            }
          >
            {labels.addWidget}
          </Button>
        )}
        {history === undefined ? null : (
          <>
            <Button
              id={ui.undoId}
              icon={<UndoOutlined />}
              data-testid="page-undo"
              disabled={!history.canUndo}
              onClick={ui.undo}
            >
              {labels.undo}
            </Button>
            <Button
              id={ui.redoId}
              icon={<RedoOutlined />}
              data-testid="page-redo"
              disabled={!history.canRedo}
              onClick={ui.redo}
            >
              {labels.redo}
            </Button>
          </>
        )}
        {/* On the shared page a widget is removed, not hidden. */}
        {session === undefined || inText || audience.kind === "everyone" ? null : (
          <HiddenWidgets session={session} cellTitle={cellTitle} texts={texts} />
        )}
        {menu}
      </div>
      <div className="ww-customize-banner-actions">
        <Button data-testid="page-cancel" onClick={() => ui.guarded(toolbar.cancel)}>
          {labels.discard}
        </Button>
        <SaveButton toolbar={toolbar} views={views} blockedBy={saveBlockedBy} texts={texts} ui={ui} />
      </div>
      {lock === undefined ? null : (
        <span id={lockId} className="ww-structure-problem" data-testid="save-lock-reason" role="status">
          <LockOutlined /> {texts.editLocks[lock]}
        </span>
      )}
      {/*
       * Always there while the text is: one that comes and goes is not announced when it comes. As high as one line, so
       * that the text under it stays where it is — but on a phone, where the text needs the room more. What is said at its
       * line in the text is seen there, and heard here.
       */}
      {inText ? (
        <span
          id={structure.problemId}
          className="ww-structure-problem"
          data-testid="page-structure-problem"
          role="status"
        >
          {problem === undefined ? null : structure.problemLine === undefined ? (
            structureProblemText(problem, texts)
          ) : (
            <>
              {filled(labels.mistakeInLine, { line: String(structure.problemLine) })}{" "}
              <span className="ww-structure-heard">{problemTextAtLine(problem, texts)}</span>
            </>
          )}
        </span>
      ) : null}
    </div>
  );
}
