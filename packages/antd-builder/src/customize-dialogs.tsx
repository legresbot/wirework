/**
 * The DIALOGS of the customize bar — render-only (doc/ADR/0026-customization-ux.md): one module, asked for when the
 * first of them opens (doc/ADR/0018-lazy-widgets.md). Most people who see a page never open one, and antd's upload
 * comes with them.
 */
import type {
  PageExportState,
  PageImportState,
  PageInstructionsState,
  PageToolbarState,
  PageViewsState,
} from "@wirework/builder";
import { AddRoleDialog } from "./add-role-dialog";
import type { CustomizeTexts } from "./customize-texts";
import { ExportDialog, ImportDialog, InstructionsDialog } from "./page-file-dialogs";
import type { CustomizeUi } from "./use-customize-ui";
import type { DialogState } from "./use-lazy-dialogs";
import { ViewDialog } from "./view-dialog";

export interface CustomizeDialogsProps {
  newRole: PageToolbarState["newRole"];
  addingRole: DialogState;
  views: PageViewsState | undefined;
  exporting: PageExportState | undefined;
  importing: PageImportState | undefined;
  instructing: PageInstructionsState | undefined;
  /** Who a new view is for, in words: "Only me", "Role: admin". */
  audience: string;
  texts: CustomizeTexts;
  ui: CustomizeUi;
}

export default function CustomizeDialogs({
  newRole,
  addingRole,
  views,
  exporting,
  importing,
  instructing,
  audience,
  texts,
  ui,
}: CustomizeDialogsProps) {
  return (
    <>
      {newRole === undefined ? null : <AddRoleDialog newRole={newRole} state={addingRole} texts={texts} ui={ui} />}
      {views === undefined ? null : <ViewDialog views={views} audience={audience} texts={texts} ui={ui} />}
      {exporting === undefined ? null : <ExportDialog state={exporting} texts={texts} ui={ui} />}
      {importing === undefined ? null : <ImportDialog state={importing} texts={texts} ui={ui} />}
      {instructing === undefined ? null : <InstructionsDialog state={instructing} texts={texts} ui={ui} />}
    </>
  );
}
