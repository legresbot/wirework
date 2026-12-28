/**
 * EVERYTHING ELSE that is done with the page, behind three dots — render-only (doc/ADR/0026-customization-ux.md):
 * save a copy, rename, share, import, delete —, each action that cannot be used saying why in a line under it; the
 * page as somebody else sees it; and what an administrator does with the page as a file, the "Admin" submenu. A bar
 * without views has the last two alone.
 */
import {
  CheckOutlined,
  DeleteOutlined,
  EditOutlined,
  EllipsisOutlined,
  EyeOutlined,
  ImportOutlined,
  SaveOutlined,
  ShareAltOutlined,
  ToolOutlined,
} from "@ant-design/icons";
import { Button, Dropdown, type MenuProps } from "antd";
import type { PageToolbarState, PageViewsState } from "@wirework/builder";
import { forAudience, type CustomizeTexts } from "./customize-texts";
import type { CustomizeUi } from "./use-customize-ui";

type Items = NonNullable<MenuProps["items"]>;

/**
 * An action of a menu: its words, and — when it cannot be used, or does what its words do not say — why, or what, in a
 * line under them that keeps its own colour (a disabled item fades everything in it; the reason must stay readable).
 */
export function ActionLabel({ testId, text, reason }: { testId: string; text: string; reason: string | undefined }) {
  return (
    <span className="ww-customize-action" data-testid={testId}>
      <span>{text}</span>
      {reason === undefined ? null : (
        <span className="ww-customize-action-reason" data-testid={`${testId}-reason`}>
          {reason}
        </span>
      )}
    </span>
  );
}

export interface CustomizeMenuProps {
  toolbar: PageToolbarState;
  views: PageViewsState | undefined;
  texts: CustomizeTexts;
  ui: CustomizeUi;
  /** What an administrator does with the page itself — its file: the "Admin" submenu, absent with none. */
  admin: Items;
}

/**
 * The layout inside a widget is changed for EVERYONE: it is the widget's own, the same in every version of the page
 * (doc/ADR/0009-containers.md). The version it was changed in would have the change as well as the new one.
 */
const changesEveryVersion = ({ editing, crumbs, audience }: PageToolbarState): boolean =>
  editing && crumbs.length > 1 && audience.value === "everyone";

/**
 * "Save as a new version…": in this menu, and behind the arrow beside Save, where a line under it says what becomes of
 * the version it is made from.
 */
export function saveAsItem(
  toolbar: PageToolbarState,
  { editLock, canShare, sharedInside }: PageViewsState,
  texts: CustomizeTexts,
  ui: CustomizeUi,
  { testId, hint }: { testId: string; hint?: string },
): Items[number] {
  // In the whole page's text it can be changed too, alone or with the version's own layout (doc/ADR/0033).
  const inEveryVersion = changesEveryVersion(toolbar) || sharedInside === "alone" ? texts.sharedContent : undefined;
  const noView = canShare ? undefined : texts.problems["no-view"];
  const lock = editLock !== undefined ? texts.editLocks[editLock] : (noView ?? inEveryVersion);
  return {
    key: testId,
    icon: <SaveOutlined />,
    disabled: lock !== undefined,
    label: <ActionLabel testId={testId} text={texts.labels.saveAs} reason={lock ?? hint} />,
    // The copy takes along what was changed — and an open edit then ends.
    onClick: () => ui.keepingEdit(ui.saveAs),
  };
}

/** What is done with the shown view. */
function viewItems(toolbar: PageToolbarState, views: PageViewsState, texts: CustomizeTexts, ui: CustomizeUi): Items {
  const { labels } = texts;
  const { editLock, canManage, canRename, canRemove, canShare } = views;
  const manageLock = editLock === undefined ? undefined : texts.editLocks[editLock];
  /** Rename and Delete: the permission first; then whether the view is the audience's own; Rename waits for an open edit's changes, too. */
  const ownLock = manageLock ?? (canRemove ? undefined : texts.notOwnView);
  const renameLock = ownLock ?? (canRename ? undefined : texts.problems["unsaved-changes"]);
  const noView = canShare ? undefined : texts.problems["no-view"];
  return [
    saveAsItem(toolbar, views, texts, ui, { testId: "view-save-as" }),
    {
      key: "rename",
      icon: <EditOutlined />,
      disabled: !canRename,
      label: <ActionLabel testId="view-rename" text={labels.rename} reason={renameLock} />,
      onClick: views.openRename,
    },
    {
      key: "share",
      icon: <ShareAltOutlined />,
      disabled: !canShare,
      label: <ActionLabel testId="view-share" text={labels.share} reason={noView} />,
      onClick: views.openShare,
    },
    {
      key: "import",
      icon: <ImportOutlined />,
      disabled: !canManage,
      label: <ActionLabel testId="view-import" text={labels.importView} reason={manageLock} />,
      // An imported view is shown at once: an open edit ends — asked first when it holds changes, and ended then.
      onClick: () => ui.endingEdit(views.openImport),
    },
    { type: "divider" },
    {
      key: "delete",
      icon: <DeleteOutlined />,
      danger: true,
      disabled: !canRemove,
      label: <ActionLabel testId="view-delete" text={labels.deleteView} reason={ownLock} />,
      onClick: ui.confirmDelete,
    },
  ];
}

/** The page as somebody else sees it: only looked at — whose page is CHANGED is the Customize button's. */
function seeAsItems({ audience, editing }: PageToolbarState, texts: CustomizeTexts): Items {
  if (editing || audience.options.length < 2) return [];
  return [
    {
      key: "see-as",
      icon: <EyeOutlined />,
      label: <span data-testid="page-see-as">{texts.labels.seeAs}</span>,
      children: audience.options.map((option) => ({
        key: `see-${option.value}`,
        disabled: option.lock !== undefined,
        ...(option.value === audience.value ? { icon: <CheckOutlined /> } : {}),
        label: (
          <ActionLabel
            testId={`see-as-${option.value}`}
            text={forAudience(texts.audiences, option)}
            reason={option.lock === undefined ? undefined : texts.overlayLocks[option.lock]}
          />
        ),
        onClick: () => audience.choose(option.value),
      })),
    },
  ];
}

export function CustomizeMenu({ toolbar, views, texts, ui, admin }: CustomizeMenuProps) {
  const { labels } = texts;
  // Groups with a line between: the page itself comes last and one level down — it is not for everybody.
  const adminItems: Items =
    views === undefined || admin.length === 0
      ? admin
      : [
          {
            key: "admin",
            icon: <ToolOutlined />,
            label: <span data-testid="view-admin">{labels.admin}</span>,
            children: admin,
          },
        ];
  const groups = [
    views === undefined ? [] : viewItems(toolbar, views, texts, ui),
    seeAsItems(toolbar, texts),
    adminItems,
  ];
  const items = groups
    .filter((group) => group.length > 0)
    .flatMap((group, index): Items => (index === 0 ? group : [{ type: "divider" }, ...group]));
  if (items.length === 0) return null;
  return (
    <Dropdown menu={{ items, onClick: ui.chosenFrom(ui.menuId) }} trigger={["click"]} placement="bottomRight" autoFocus>
      {/* Three dots and no word: its name is for a screen reader. */}
      <Button
        id={ui.menuId}
        icon={<EllipsisOutlined />}
        data-testid={views === undefined ? "page-actions" : "view-actions"}
        aria-label={views === undefined ? labels.pageActions : labels.viewActions}
      />
    </Dropdown>
  );
}
