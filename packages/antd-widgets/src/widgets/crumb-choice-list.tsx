/**
 * The OPEN LIST of a crumb that is a choice: searched where it is long, under captions where the options name them. To
 * a screen reader its options are a listbox. It is a module of its own, loaded only where a line has a choice
 * (crumb-choice.tsx). Render-only: logic in useChoiceList.
 */
import type { ReactNode } from "react";
import { SearchOutlined } from "@ant-design/icons";
import { Input } from "antd";
import type { Crumb, OfferedOption } from "@wirework/widget-contracts";
import type { EmptyBecause } from "../hooks/use-breadcrumbs";
import { useChoiceList, type ChoiceListView, type ChoiceOpening } from "../hooks/use-choice-list";
import type { MenuIcons } from "./antd-menu";
import { CrumbIcon } from "./crumb-icon";
import { CrumbLoading } from "./crumb-loading";

/** What an option is given of the list's logic. */
type OptionsView = Omit<ChoiceListView, "holdBox" | "holdList">;

function Option({ option, view, icons }: { option: OfferedOption; view: OptionsView; icons: MenuIcons }) {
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

export interface ChoiceListProps {
  crumb: Crumb;
  opening: ChoiceOpening;
  icons: MenuIcons;
  /** What to say while there is no option. */
  emptyBecause: EmptyBecause;
}

export default function ChoiceList({ crumb, opening, icons, emptyBecause }: ChoiceListProps) {
  const { holdBox, holdList, ...view } = useChoiceList(crumb, opening);
  const name = crumb.choice?.name ?? crumb.text;
  const waiting = emptyBecause === "loading";
  const keyboard = {
    "aria-activedescendant": view.active === undefined ? undefined : view.optionId(view.active),
    onKeyDown: view.onKeyDown,
  };
  const note: ReactNode = waiting ? (
    <CrumbLoading />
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
