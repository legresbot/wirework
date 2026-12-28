/**
 * A crumb that is a CHOICE: what is chosen with an arrow, and at a press the
 * list of what it may be changed to — searched where it is long, under
 * captions where the options name them. To a screen reader it is a combobox
 * named by the crumb ("Application, Billing"), and its options a listbox.
 *
 * antd's Dropdown places and closes the list; what is in it is our own, drawn
 * as the menu antd puts there (styles.css): that one is a menu of commands,
 * with no search and no word for "still loading". Render-only: logic in
 * useCrumbChoice.
 */
import { useEffect, type ComponentType, type ReactNode } from "react";
import { DownOutlined, SearchOutlined } from "@ant-design/icons";
import { Dropdown, Input, Spin } from "antd";
import type { Crumb, OfferedOption } from "@wirework/widget-contracts";
import type { EmptyBecause } from "../hooks/use-breadcrumbs";
import { useCrumbChoice, type CrumbChoiceView } from "../hooks/use-crumb-choice";
import type { MenuIcons } from "./antd-menu";

/** What the open list is given of the choice's logic: all but the button it hangs under. */
type ListView = Omit<CrumbChoiceView, "holdButton">;

/** The icon a crumb or an option names; nothing for none, or for a name nobody registered. */
export function CrumbIcon({ icons, name }: { icons: MenuIcons; name: string | undefined }) {
  const Icon: ComponentType | undefined = name !== undefined && Object.hasOwn(icons, name) ? icons[name] : undefined;
  return Icon === undefined ? null : (
    <span className="ww-crumb__icon" aria-hidden>
      <Icon />
    </span>
  );
}

function Option({ option, view, icons }: { option: OfferedOption; view: ListView; icons: MenuIcons }) {
  const chosen = option.value === view.chosen;
  const said = {
    id: view.optionId(option.value),
    role: "option",
    className: "ww-crumb-list__option",
    "aria-selected": chosen,
    "data-testid": "breadcrumb-option",
    "data-value": option.value,
    "data-active": option.value === view.active,
    onClick: (event: React.MouseEvent) => view.onOptionClick(option, event),
    // The pointer that MOVES takes the keyboard's place along; one that lies still over a scrolling list does not.
    onMouseMove: () => (option.disabled ? undefined : view.setAt(option.value)),
  };
  const inside = (
    <>
      <CrumbIcon icons={icons} name={option.icon} />
      <span className="ww-crumb-list__text">{option.text}</span>
    </>
  );
  // A real link where it leads somewhere — opened in another tab as any link is —, reached by the list's own keys.
  return option.href === undefined ? (
    <div {...said} aria-disabled={option.disabled}>
      {inside}
    </div>
  ) : (
    <a {...said} href={option.href} tabIndex={-1}>
      {inside}
    </a>
  );
}

function ChoiceList({
  crumb,
  view,
  icons,
  emptyBecause,
}: {
  crumb: Crumb;
  view: ListView;
  icons: MenuIcons;
  emptyBecause: EmptyBecause;
}) {
  const { opening, onShown, holdBox, holdList } = view;
  // At every opening, and when the options come or change while it is open.
  useEffect(() => onShown(), [opening, onShown]);
  const name = crumb.choice?.name ?? crumb.text;
  const waiting = emptyBecause === "loading";
  const keyboard = {
    "aria-activedescendant": view.active === undefined ? undefined : view.optionId(view.active),
    onKeyDown: view.onKeyDown,
  };
  const note: ReactNode = waiting ? (
    <>
      <Spin size="small" /> Loading…
    </>
  ) : view.groups.length > 0 ? null : view.query.trim() === "" ? (
    emptyBecause === "broken" ? (
      "The list cannot be shown"
    ) : (
      "Nothing to choose from"
    )
  ) : (
    `Nothing found for “${view.query.trim()}”`
  );
  return (
    <div className="ww-crumb-list" data-testid="breadcrumb-choices" data-crumb-choices={crumb.key}>
      {view.searches ? (
        <div className="ww-crumb-list__search">
          <Input
            ref={holdBox}
            prefix={<SearchOutlined aria-hidden />}
            placeholder="Search"
            role="combobox"
            aria-label={`Search ${name}`}
            aria-expanded
            aria-autocomplete="list"
            aria-controls={view.listId}
            autoComplete="off"
            value={view.query}
            onChange={(event) => view.search(event.target.value)}
            {...keyboard}
          />
        </div>
      ) : null}
      <div
        ref={holdList}
        id={view.listId}
        role="listbox"
        aria-label={name}
        aria-busy={waiting}
        tabIndex={-1}
        className="ww-crumb-list__options"
        data-moved={view.moved}
        {...keyboard}
      >
        {view.groups.map((group) => {
          const options = group.options.map((option) => (
            <Option key={option.value} option={option} view={view} icons={icons} />
          ));
          return group.name === undefined ? (
            options
          ) : (
            <div key={group.name} role="group" aria-label={group.name}>
              <div className="ww-crumb-list__group" aria-hidden>
                {group.name}
              </div>
              {options}
            </div>
          );
        })}
      </div>
      {/* Said by itself: nothing is in the list to be read. */}
      <div role="status" className="ww-crumb-list__note" data-testid="breadcrumb-note">
        {note}
      </div>
    </div>
  );
}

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
      popupRender={() => <ChoiceList crumb={crumb} view={view} icons={icons} emptyBecause={emptyBecause} />}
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
