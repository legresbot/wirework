/**
 * "Add a role…" — render-only (doc/ADR/0026-customization-ux.md): the name asked for in a dialog of its own, and said
 * to be in the list once it is. Loaded with the bar's other dialogs (customize-dialogs.tsx).
 */
import { useId } from "react";
import { Input, message, Modal, Typography } from "antd";
import type { PageToolbarState } from "@wirework/builder";
import { filled, type CustomizeTexts } from "./customize-texts";
import type { CustomizeUi } from "./use-customize-ui";
import type { DialogState } from "./use-lazy-dialogs";
import { TOAST } from "./widget-words";

export interface AddRoleDialogProps {
  newRole: NonNullable<PageToolbarState["newRole"]>;
  state: DialogState;
  texts: CustomizeTexts;
  ui: CustomizeUi;
}

export function AddRoleDialog({ newRole, state, texts: { labels }, ui }: AddRoleDialogProps) {
  const [toast, toastHolder] = message.useMessage();
  const problemId = useId();
  const add = () => {
    if (!newRole.canAdd) return;
    newRole.add();
    void toast.success({ content: filled(labels.roleAdded, { name: newRole.name }), className: TOAST });
    state.close();
  };
  return (
    <>
      {toastHolder}
      <Modal
        open={state.panel !== undefined}
        title={labels.addRoleTitle}
        okText={labels.addRoleButton}
        cancelText={labels.cancel}
        okButtonProps={{ disabled: !newRole.canAdd }}
        onOk={add}
        onCancel={state.close}
        // The entry that opened it is gone with its menu.
        afterClose={() => document.getElementById(ui.othersId)?.focus()}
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
    </>
  );
}
