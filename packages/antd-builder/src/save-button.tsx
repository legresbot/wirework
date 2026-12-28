/**
 * SAVE, and behind its arrow the other way to keep what was changed — render-only (doc/ADR/0026-customization-ux.md):
 * "Save as a new version…", for who wants the old one and the new one. Save is the one that is pressed without a
 * thought: its word, its place and what it does are the same with the arrow as without. The arrow is there from the
 * start of the edit and locked when Save is, or has nothing to save: no button comes with the first change.
 */
import { DownOutlined } from "@ant-design/icons";
import { Button, Dropdown, Space, type MenuProps } from "antd";
import type { PageToolbarState, PageViewsState } from "@wirework/builder";
import { saveAsItem } from "./customize-menu";
import { filled, viewTitle, type CustomizeTexts } from "./customize-texts";
import type { CustomizeUi } from "./use-customize-ui";
import { saveWords } from "./use-save-guard";

export interface SaveButtonProps {
  toolbar: PageToolbarState;
  /** Without versions there is one way to save, and no arrow. */
  views: PageViewsState | undefined;
  /** The element that says why nothing can be saved now. */
  blockedBy: string | undefined;
  texts: CustomizeTexts;
  ui: CustomizeUi;
}

export function SaveButton({ toolbar, views, blockedBy, texts, ui }: SaveButtonProps) {
  const { labels } = texts;
  const { save: saveFor } = saveWords(toolbar, texts);
  const nothingYet = toolbar.pendingChanges === 0;
  const blocked = blockedBy !== undefined;
  const described = blocked ? { "aria-describedby": blockedBy } : {};
  const shown = views?.shown;
  const others: NonNullable<MenuProps["items"]> =
    views === undefined || shown === undefined
      ? []
      : [
          saveAsItem(toolbar, views, texts, ui, {
            testId: "save-as-new",
            hint: filled(views.sharedInside === "also" ? labels.saveAsHintInside : labels.saveAsHint, {
              name: viewTitle(shown, texts),
            }),
          }),
        ];
  return (
    <Space.Compact className="ww-customize-saves">
      <Button type="primary" data-testid="page-save" disabled={blocked} {...described} onClick={ui.save}>
        <span className="ww-customize-save" data-other={nothingYet ? saveFor : labels.done}>
          {nothingYet ? labels.done : saveFor}
        </span>
      </Button>
      {others.length === 0 ? null : (
        <Dropdown
          menu={{ items: others, onClick: ui.chosenFrom(ui.saveOthersId) }}
          trigger={["click"]}
          placement="bottomRight"
          autoFocus
          disabled={blocked || nothingYet}
        >
          <Button
            id={ui.saveOthersId}
            type="primary"
            icon={<DownOutlined />}
            data-testid="save-others"
            aria-label={labels.saveOthers}
            disabled={blocked || nothingYet}
            {...described}
          />
        </Dropdown>
      )}
    </Space.Compact>
  );
}
