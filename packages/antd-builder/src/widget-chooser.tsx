/**
 * WHICH WIDGET (doc/ADR/0026-customization-ux.md "Adding a widget") — ONLY presentation (the catalog's order and the
 * search are @wirework/builder's): the few most pages are made of with a picture each, the others in groups; or a word
 * typed, and Enter takes the first that matches.
 */
import { useId } from "react";
import { SearchOutlined } from "@ant-design/icons";
import { Input } from "antd";
import type { CatalogGroup, PaletteItem } from "@wirework/builder";
import { WidgetPreview } from "@wirework/react";
import { GROUP_TITLES, widgetBrief } from "./field-words";

export interface WidgetChooserProps {
  query: string;
  onQuery: (query: string) => void;
  /** What matches the query, the likeliest first; undefined while nothing is typed. */
  found: readonly PaletteItem[] | undefined;
  often: readonly PaletteItem[];
  groups: readonly CatalogGroup[];
  onPick: (type: string) => void;
}

interface LineProps {
  item: PaletteItem;
  onPick: (type: string) => void;
  /** Enter in the search takes this one. */
  first?: boolean;
}

function Line({ item: { type, title, description }, onPick, first = false }: LineProps) {
  const brief = widgetBrief(description);
  return (
    <li>
      <button
        type="button"
        className="ww-chooser-line"
        data-testid="widget-card"
        data-widget={type}
        data-first={first}
        onClick={() => onPick(type)}
      >
        <strong>{title}</strong>
        {first ? <kbd aria-hidden="true">Enter</kbd> : null}
        {brief === undefined ? null : <span className="ww-add-quiet">{brief}</span>}
      </button>
    </li>
  );
}

export function WidgetChooser({ query, onQuery, found, often, groups, onPick }: WidgetChooserProps) {
  const oftenId = useId();
  const [best] = found ?? [];
  return (
    <div className="ww-chooser" data-testid="widget-chooser">
      <Input
        prefix={<SearchOutlined aria-hidden />}
        aria-label="Search widgets"
        placeholder="What do you need? Text, table, button…"
        allowClear
        data-testid="widget-search"
        value={query}
        onChange={(event) => onQuery(event.target.value)}
        onPressEnter={() => {
          if (best !== undefined) onPick(best.type);
        }}
      />
      {/* Always there, so that what was found is announced. */}
      <span role="status" className="ww-heard">
        {found === undefined
          ? ""
          : best === undefined
            ? "No widget matches."
            : `${found.length} found. Enter takes ${best.title}.`}
      </span>
      {found === undefined ? (
        <>
          <section aria-labelledby={oftenId}>
            <strong id={oftenId}>Often used</strong>
            <ul className="ww-chooser-tiles">
              {often.map(({ type, title, definition }) => (
                /* The picture is beside the button, which covers the tile: a button's own content may hold no other button. */
                <li key={type} className="ww-chooser-tile">
                  <WidgetPreview definition={definition} width="fill" height={44} scale={0.55} />
                  <button type="button" data-testid="widget-card" data-widget={type} onClick={() => onPick(type)}>
                    {title}
                  </button>
                </li>
              ))}
            </ul>
          </section>
          {groups.map(({ name, items }) => (
            <details key={name} className="ww-chooser-group" data-testid="widget-group" data-group={name}>
              <summary>
                {GROUP_TITLES[name]} <span className="ww-add-quiet">{items.length}</span>
              </summary>
              <ul>
                {items.map((item) => (
                  <Line key={item.type} item={item} onPick={onPick} />
                ))}
              </ul>
            </details>
          ))}
        </>
      ) : best === undefined ? (
        <p className="ww-add-quiet" data-testid="widget-palette-empty">
          No widget matches “{query}”.
        </p>
      ) : (
        <ul>
          {found.map((item) => (
            <Line key={item.type} item={item} onPick={onPick} first={item === best} />
          ))}
        </ul>
      )}
    </div>
  );
}
