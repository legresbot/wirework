/**
 * The ONE button that begins a change, and says whose page it changes — render-only
 * (doc/ADR/0026-customization-ux.md): "Customize for me". Behind its arrow the same for somebody else — everyone, a
 * role —, each beginning at once, so nobody sets who it is for first and has to remember that they did. Somebody who
 * may not edit has the button locked, and reads why beside it.
 */
import { useId, useRef, useState } from "react";
import { DownOutlined, EditOutlined, LockOutlined, PlusOutlined } from "@ant-design/icons";
import { Button, Dropdown, Input, message, Modal, Space, Typography, type MenuProps } from "antd";
import type { AudienceOption, PageToolbarState } from "@wirework/builder";
import { filled, forAudience, type CustomizeTexts } from "./customize-texts";
import type { CustomizeUi } from "./use-customize-ui";
import { TOAST } from "./widget-words";

interface AddRoleProps {
  newRole: NonNullable<PageToolbarState["newRole"]>;
  open: boolean;
  onClose: () => void;
  /** The dialog is gone from the screen: the keyboard's focus is free. */
  onClosed: () => void;
  onAdded: (name: string) => void;
  texts: CustomizeTexts;
}

/** "Add a role…": the name asked for in a dialog of its own. */
function AddRole({ newRole, open, onClose, onClosed, onAdded, texts }: AddRoleProps) {
  const { labels } = texts;
  const problemId = useId();
  const add = () => {
    if (!newRole.canAdd) return;
    newRole.add();
    onAdded(newRole.name);
    onClose();
  };
  return (
    <Modal
      open={open}
      title={labels.addRoleTitle}
      okText={labels.addRoleButton}
      cancelText={labels.cancel}
      okButtonProps={{ disabled: !newRole.canAdd }}
      onOk={add}
      onCancel={onClose}
      afterClose={onClosed}
      width={440}
      destroyOnHidden
    >
      <div className="ww-customize-dialog">
        <label className="ww-customize-field">
          <span>{labels.name}</span>
          <Input
            data-testid="add-role"
            autoFocus
            aria-invalid={newRole.problem !== undefined}
            aria-describedby={problemId}
            status={newRole.problem === undefined ? "" : "error"}
            value={newRole.name}
            onChange={(event) => newRole.change(event.target.value)}
            onPressEnter={(event) => {
              // The same press must not reach the button that has the focus when the dialog is gone (view-dialog.tsx).
              event.preventDefault();
              add();
            }}
          />
        </label>
        <Typography.Text id={problemId} type="danger" className="ww-customize-hint" data-testid="add-role-problem">
          {newRole.problem ?? ""}
        </Typography.Text>
      </div>
    </Modal>
  );
}

/** Why the page cannot be customized for an audience: it cannot be seen as theirs, or theirs cannot be changed. */
const lockedBecause = ({ lock, editLock }: AudienceOption, texts: CustomizeTexts): string | undefined =>
  lock !== undefined ? texts.overlayLocks[lock] : editLock !== undefined ? texts.editLocks[editLock] : undefined;

export interface CustomizeButtonProps {
  toolbar: PageToolbarState;
  audience: AudienceOption;
  texts: CustomizeTexts;
  ui: CustomizeUi;
}

export function CustomizeButton({ toolbar, audience, texts, ui }: CustomizeButtonProps) {
  const { labels } = texts;
  const lockId = useId();
  const arrow = useRef<HTMLButtonElement>(null);
  const [toast, toastHolder] = message.useMessage();
  const [naming, setNaming] = useState(false);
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
            onClick: () => setNaming(true),
          },
        ]),
  ];

  return (
    <span className="ww-customize-edit" data-testid="edit-target" data-audience={audience.value}>
      {toastHolder}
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
              ref={arrow}
              type="primary"
              icon={<DownOutlined />}
              data-testid="edit-audience"
              aria-label={labels.customizeOthers}
            />
          </Dropdown>
        )}
      </Space.Compact>
      {newRole === undefined ? null : (
        <AddRole
          newRole={newRole}
          open={naming}
          texts={texts}
          onClose={() => setNaming(false)}
          // The entry that opened it is gone with its menu.
          onClosed={() => arrow.current?.focus()}
          onAdded={(name) => void toast.success({ content: filled(labels.roleAdded, { name }), className: TOAST })}
        />
      )}
    </span>
  );
}
