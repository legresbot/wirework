/**
 * The ONE button that begins a change, and says whose page it changes — render-only
 * (doc/ADR/0026-customization-ux.md): "Customize for me". Behind its arrow the same for somebody else — everyone, a
 * role —, each beginning at once, so nobody sets who it is for first and has to remember that they did. Somebody who
 * may not edit has the button locked, and reads why beside it.
 */
import { useId } from "react";
import { DownOutlined, EditOutlined, LockOutlined, PlusOutlined } from "@ant-design/icons";
import { Button, Dropdown, Space, type MenuProps } from "antd";
import type { AudienceOption, PageToolbarState } from "@wirework/builder";
import { forAudience, type CustomizeTexts } from "./customize-texts";
import type { CustomizeUi } from "./use-customize-ui";

/** Why the page cannot be customized for an audience: it cannot be seen as theirs, or theirs cannot be changed. */
const lockedBecause = ({ lock, editLock }: AudienceOption, texts: CustomizeTexts): string | undefined =>
  lock !== undefined ? texts.overlayLocks[lock] : editLock !== undefined ? texts.editLocks[editLock] : undefined;

export interface CustomizeButtonProps {
  toolbar: PageToolbarState;
  audience: AudienceOption;
  /** "Add a role…": its dialog is the bar's, with the others (add-role-dialog.tsx). */
  onAddRole: () => void;
  texts: CustomizeTexts;
  ui: CustomizeUi;
}

export function CustomizeButton({ toolbar, audience, onAddRole, texts, ui }: CustomizeButtonProps) {
  const { labels } = texts;
  const lockId = useId();
  const { editLock, newRole } = toolbar;
  const reason = editLock === undefined ? undefined : texts.editLocks[editLock];
  const others = toolbar.audience.options.filter((option) => option.value !== audience.value);

  const items: MenuProps["items"] = [
    ...others.map((option) => ({
      key: option.value,
      disabled: lockedBecause(option, texts) !== undefined,
      label: (
        <span className="ww-customize-action" data-testid="audience-option" data-audience={option.value}>
          <span>{forAudience(texts.customizeFor, option)}</span>
          <span className="ww-customize-action-reason">
            {lockedBecause(option, texts) ?? forAudience(texts.audienceHints, option)}
          </span>
        </span>
      ),
      onClick: () => {
        toolbar.audience.choose(option.value);
        toolbar.edit();
      },
    })),
    ...(newRole === undefined
      ? []
      : [
          { type: "divider" as const },
          {
            key: "add-role",
            icon: <PlusOutlined />,
            label: <span data-testid="add-role-open">{texts.addRole}</span>,
            onClick: onAddRole,
          },
        ]),
  ];

  return (
    <span className="ww-customize-edit" data-testid="edit-target" data-audience={audience.value}>
      {/* Why it is locked, IN SIGHT: a disabled button takes no focus, so a tip it could show is never read. */}
      {reason === undefined ? null : (
        <span id={lockId} className="ww-customize-quiet ww-customize-lock" data-testid="edit-lock-reason">
          <LockOutlined /> {reason}
        </span>
      )}
      <Space.Compact>
        <Button
          id={ui.editId}
          type="primary"
          icon={<EditOutlined />}
          data-testid="page-edit"
          disabled={reason !== undefined}
          {...(reason === undefined ? {} : { "aria-describedby": lockId })}
          onClick={toolbar.edit}
        >
          {forAudience(texts.customizeFor, audience)}
        </Button>
        {reason !== undefined || items.length === 0 ? null : (
          <Dropdown menu={{ items }} trigger={["click"]} placement="bottomRight" autoFocus>
            <Button
              id={ui.othersId}
              type="primary"
              icon={<DownOutlined />}
              data-testid="edit-audience"
              aria-label={labels.customizeOthers}
            />
          </Dropdown>
        )}
      </Space.Compact>
    </span>
  );
}
