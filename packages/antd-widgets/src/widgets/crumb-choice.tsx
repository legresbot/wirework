/**
 * A crumb that is a CHOICE: what is chosen with an arrow, and at a press the
 * list of what it may be changed to (crumb-choice-list.tsx). To a screen reader
 * it is a combobox named by the crumb ("Application, Billing").
 *
 * antd's Dropdown places and closes the list; what is in it is our own, drawn
 * as the menu antd puts there (styles.css): that one is a menu of commands,
 * with no search and no word for "still loading". Render-only: logic in
 * useCrumbChoice.
 */
import { useEffect } from "react";
import { DownOutlined } from "@ant-design/icons";
import { Dropdown } from "antd";
import { lazyComponent, loadingOf } from "@wirework/react";
import type { Crumb, OfferedOption } from "@wirework/widget-contracts";
import type { EmptyBecause } from "../hooks/use-breadcrumbs";
import { useCrumbChoice } from "../hooks/use-crumb-choice";
import type { MenuIcons } from "./antd-menu";
import { CrumbIcon } from "./crumb-icon";
import { CrumbLoading } from "./crumb-loading";

/**
 * Most lines have no choice, so the list's code is late (doc/ADR/0018-lazy-widgets.md). It is asked for as soon as a line
 * has one, not at the press, so it is there by then — and again at the next press when it did not arrive.
 */
const ChoiceList = lazyComponent(() => import("./crumb-choice-list"), {
  name: "list",
  failed: "The list could not be loaded.",
  // As tall as the list is with this one line in it.
  minHeight: "0",
  waiting: (
    <div className="ww-crumb-list__note">
      <CrumbLoading />
    </div>
  ),
});

export interface CrumbChoiceProps {
  crumb: Crumb;
  /** The crumb is where one is. */
  current: boolean;
  /** What to say while there is no option. */
  emptyBecause: EmptyBecause;
  icons: MenuIcons;
  onChoose: (option: OfferedOption) => void;
}

export function CrumbChoice({ crumb, current, emptyBecause, icons, onChoose }: CrumbChoiceProps) {
  const { holdButton, ...view } = useCrumbChoice(crumb, onChoose);
  const { choice } = crumb;
  useEffect(() => {
    if (view.opening > 0) loadingOf(ChoiceList)?.retry();
    loadingOf(ChoiceList)?.preload();
  }, [view.opening]);
  if (choice === undefined) return null;
  // With an address the crumb's name is a link of its own, and this is the arrow beside it.
  const beside = crumb.href !== undefined;
  return (
    <Dropdown
      trigger={["click"]}
      open={view.open}
      onOpenChange={view.change}
      placement="bottomLeft"
      // On a phone the list is nearly as wide as the window: it moves aside until it is whole.
      align={{ offset: [-8, 4], overflow: { shiftX: true, adjustY: true } }}
      destroyOnHidden
      popupRender={() => (
        <div className="ww-crumb-choices">
          <ChoiceList key={view.opening} crumb={crumb} opening={view} icons={icons} emptyBecause={emptyBecause} />
        </div>
      )}
    >
      <button
        ref={holdButton}
        type="button"
        className={`ww-crumb__opener ww-crumb__opener--${beside ? "beside" : "choice"}`}
        role="combobox"
        aria-label={choice.name}
        aria-haspopup="listbox"
        aria-expanded={view.open}
        aria-controls={view.open ? view.listId : undefined}
        {...(current && !beside ? { "aria-current": "page" as const } : {})}
        onKeyDown={view.onButtonKeyDown}
        onPointerDown={view.onPointerDown}
        data-testid="breadcrumb-choice"
        data-value={choice.value}
      >
        {beside ? (
          <span className="ww-crumb__hidden-value">{crumb.text}</span>
        ) : (
          <>
            <CrumbIcon icons={icons} name={crumb.icon} />
            <span className="ww-crumb__text" data-crumb-text title={crumb.text}>
              {crumb.text}
            </span>
          </>
        )}
        <DownOutlined className="ww-crumb__arrow" aria-hidden />
      </button>
    </Dropdown>
  );
}
