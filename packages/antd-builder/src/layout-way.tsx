/**
 * Where one is INSIDE a widget, and the way back — render-only (doc/ADR/0009-containers.md): a line above the strip that
 * stays at the top of the window however far the page is scrolled. It has a button to the layout above, the names on the
 * way down as antd's own Breadcrumb, and, while the strip under it is out of sight, how many changes wait. A long name
 * is cut, and is whole in its title.
 *
 * A host with a bar of its own at the top of the window says how tall that is with `--ww-way-top`.
 */
import { ArrowLeftOutlined, EllipsisOutlined } from "@ant-design/icons";
import { Breadcrumb, Button, type BreadcrumbProps } from "antd";
import type { LayoutCrumb, PageStructureState, PageToolbarState } from "@wirework/builder";
import { filled, type CustomizeTexts } from "./customize-texts";
import { changesText } from "./edit-strip";
import type { CustomizeUi } from "./use-customize-ui";
import { useLayoutWay } from "./use-layout-way";

export interface LayoutWayProps {
  toolbar: PageToolbarState;
  structure: PageStructureState | undefined;
  texts: CustomizeTexts;
  ui: CustomizeUi;
}

export function LayoutWay({ toolbar, structure, texts, ui }: LayoutWayProps) {
  const { labels } = texts;
  const { above, back, first, folded, rest, here, go, follow, stripAway } = useLayoutWay(toolbar, ui);
  const crumb = ({ at, label }: LayoutCrumb) => ({
    key: at ?? "page",
    title:
      at === here?.at ? (
        <span className="ww-way-name" title={label} data-testid="layout-crumb" aria-current="page">
          {label}
        </span>
      ) : (
        <a href="" title={label} data-testid="layout-crumb" onClick={follow(at)}>
          <span className="ww-way-name">{label}</span>
        </a>
      ),
  });
  const items: NonNullable<BreadcrumbProps["items"]> = [
    ...first.map(crumb),
    ...(folded.length === 0
      ? []
      : [
          {
            key: "between",
            title: (
              <a
                href=""
                role="button"
                aria-haspopup="menu"
                aria-label={labels.levelsBetween}
                data-testid="layout-crumbs-between"
                onClick={(event) => event.preventDefault()}
              >
                <EllipsisOutlined aria-hidden />
              </a>
            ),
            menu: {
              items: folded.map(({ at, label }) => ({
                key: at ?? "page",
                label: <span data-testid="layout-crumb-between">{label}</span>,
                onClick: () => go(at),
              })),
            },
            dropdownProps: { trigger: ["click" as const], autoFocus: true },
          },
        ]),
    ...rest.map(crumb),
  ];
  const backTo = filled(labels.backTo, { name: above?.label ?? "" });
  return (
    <>
      {/* Where the line stands while nothing is scrolled: what is scrolled to when one goes in, for the line itself is always in sight. */}
      <div id={ui.wayStartId} className="ww-way-start" />
      <div
        id={ui.wayId}
        tabIndex={-1}
        role="group"
        aria-label={filled(labels.inside, { name: here?.label ?? "" })}
        className="ww-way"
        data-testid="layout-way"
        data-audience={toolbar.audience.value === "me" ? "me" : "others"}
        data-editing={toolbar.editing}
      >
        <Button
          color="primary"
          variant="outlined"
          icon={<ArrowLeftOutlined aria-hidden />}
          className="ww-way-back"
          title={backTo}
          data-testid="layout-back"
          onClick={back}
        >
          <span className="ww-way-back-text">{backTo}</span>
        </Button>
        <Breadcrumb className="ww-way-crumbs" data-testid="layout-crumbs" aria-label={labels.levels} items={items} />
        {stripAway ? (
          <span className="ww-way-changes" data-testid="layout-way-changes">
            {changesText(toolbar.pendingChanges, structure, texts)}
          </span>
        ) : null}
      </div>
    </>
  );
}
