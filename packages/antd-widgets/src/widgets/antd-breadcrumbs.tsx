/**
 * Breadcrumbs — the antd implementation of the `breadcrumbs` contract: antd's
 * Breadcrumb (its navigation, its ordered list, its colours and separators)
 * with crumbs of our own in it: links that emit, choices (crumb-choice.tsx)
 * and one line that folds instead of wrapping. antd's own menu on a crumb is
 * not used: it opens under a pointer that merely passes, no key reaches it,
 * and it is a menu of commands, not a choice. Render-only: logic in
 * useBreadcrumbs.
 *
 * A factory, like the menu: `createAntdBreadcrumbs({ icons })` for a host's
 * own icons by name — the same ones its menu has.
 */
import { useRef } from "react";
import { EllipsisOutlined } from "@ant-design/icons";
import { Breadcrumb, Dropdown } from "antd";
import type { ContractProps } from "@wirework/schema";
import { implementContract } from "@wirework/react";
import { breadcrumbsContract, type Crumb } from "@wirework/widget-contracts";
import { forTheBrowser, useBreadcrumbs, type LinePlace } from "../hooks/use-breadcrumbs";
import { STANDARD_MENU_ICONS, type AntdMenuOptions } from "./antd-menu";
import { CrumbChoice } from "./crumb-choice";
import { CrumbIcon } from "./crumb-icon";

/** Exported so the hook can type its `emit` without a runtime cycle. */
export type BreadcrumbsEvents = (typeof breadcrumbsContract)["events"];

/** The crumbs folded for want of room, behind one button in their place. */
function FoldedCrumbs({ crumbs, follow }: { crumbs: readonly Crumb[]; follow: (crumb: Crumb) => void }) {
  const button = useRef<HTMLButtonElement>(null);
  return (
    <Dropdown
      trigger={["click"]}
      placement="bottomLeft"
      // The keyboard goes into the menu it opened: there is nothing else to do at a button that only opens one.
      autoFocus
      menu={{
        items: crumbs.map((crumb) => ({
          key: crumb.key,
          disabled: crumb.href === undefined,
          label: crumb.href === undefined ? crumb.text : <a href={crumb.href}>{crumb.text}</a>,
        })),
        onClick: ({ key, domEvent }) => {
          const crumb = crumbs.find((candidate) => candidate.key === key);
          if (crumb === undefined || forTheBrowser(domEvent)) return;
          domEvent.preventDefault();
          button.current?.focus({ preventScroll: true });
          follow(crumb);
        },
      }}
    >
      <button
        ref={button}
        type="button"
        className="ww-crumb__opener ww-crumb__opener--fold"
        aria-label={`Show ${crumbs.map((crumb) => crumb.text).join(", ")}`}
        aria-haspopup="menu"
        data-testid="breadcrumb-fold"
      >
        <EllipsisOutlined aria-hidden />
      </button>
    </Dropdown>
  );
}

export function createAntdBreadcrumbs({ icons: own }: AntdMenuOptions = {}) {
  const icons = own === undefined ? STANDARD_MENU_ICONS : { ...STANDARD_MENU_ICONS, ...own };

  function AntdBreadcrumbs({ viewModel, store, emit }: ContractProps<typeof breadcrumbsContract>) {
    const { holdLine, ...view } = useBreadcrumbs(store, emit, viewModel.inputs, viewModel);

    /**
     * A crumb's own words: a link where it has an address, else text. Where one is stays a link too: a link pressed
     * with the keyboard often BECOMES the last crumb, and the keyboard is on it.
     */
    const words = (crumb: Crumb, current: boolean) => {
      const said = {
        className: "ww-crumb__text",
        "data-crumb-text": true,
        title: crumb.text,
        ...(current ? { "aria-current": "page" as const } : {}),
      };
      const inside = (
        <>
          <CrumbIcon icons={icons} name={crumb.icon} />
          {crumb.text}
        </>
      );
      return crumb.href === undefined ? (
        <span {...said}>{inside}</span>
      ) : (
        <a {...said} href={crumb.href} onClick={(event) => view.follow(crumb, event)}>
          {inside}
        </a>
      );
    };

    const titleOf = (place: LinePlace) =>
      place.kind === "fold" ? (
        <FoldedCrumbs crumbs={place.crumbs} follow={view.followFolded} />
      ) : (
        <span
          className="ww-crumb"
          data-testid="breadcrumb"
          data-key={place.crumb.key}
          data-crumb={place.crumb.key}
          data-choice={place.crumb.choice !== undefined}
          data-current={place.current}
          data-folded={place.folded}
        >
          {place.crumb.choice === undefined || place.crumb.href !== undefined
            ? words(place.crumb, place.current)
            : null}
          {place.crumb.choice === undefined ? null : (
            <CrumbChoice
              crumb={place.crumb}
              current={place.current}
              emptyBecause={view.emptyBecause(place.crumb)}
              icons={icons}
              onChoose={(option) => view.choose(place.crumb, option)}
            />
          )}
        </span>
      );

    return (
      <Breadcrumb
        ref={holdLine}
        className="ww-breadcrumbs"
        data-testid="antd-breadcrumbs"
        data-tight={view.tight}
        aria-label={viewModel.label}
        items={view.places.map((place) => ({
          key: place.kind === "fold" ? place.key : place.crumb.key,
          title: titleOf(place),
        }))}
      />
    );
  }

  return implementContract(breadcrumbsContract, { type: "antd-breadcrumbs", component: AntdBreadcrumbs });
}

export const antdBreadcrumbs = createAntdBreadcrumbs();
