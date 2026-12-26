/**
 * WHAT THE TEXT IS ABOUT, in words — render-only (doc/ADR/0033-page-structure-as-text.md): the page's widgets by the
 * names a person knows them by, beside the structure as text. A name shows its place in the text; Hide takes the
 * widget off the page and Show again brings it back, so the commonest wish — "I do not need this one" — is done right
 * here, by somebody who reads no JSON. Logic in use-structure-list.
 */
import { useId } from "react";
import { DeleteOutlined, EyeInvisibleOutlined, EyeOutlined } from "@ant-design/icons";
import { Button, Typography } from "antd";
import type { CustomizeTexts } from "./customize-texts";
import { useStructureList, type StructureListInput } from "./use-structure-list";

export interface StructureListProps extends StructureListInput {
  texts: CustomizeTexts;
}

export function StructureList({ texts: { labels }, ...input }: StructureListProps) {
  const titleId = useId();
  const { rows, listRef, takeOff, showAgain, waits, hides, inside } = useStructureList(input);
  const off = hides ? labels.hide : labels.remove;
  const hint = rows.length === 0 ? labels.listEmpty : hides ? labels.listHint : labels.listHintShared;
  return (
    <aside
      ref={listRef}
      tabIndex={-1}
      className="ww-structure-list"
      aria-labelledby={titleId}
      data-testid="page-structure-list"
    >
      <Typography.Text strong id={titleId}>
        {inside ? labels.insideWidget : labels.onThisPage}
      </Typography.Text>
      {/* What the list is for — or why it waits, and what to press: beside the buttons that are locked by it. */}
      <span className="ww-customize-quiet" role="status" data-testid="page-structure-list-hint">
        {waits === undefined ? hint : waits === "broken" ? labels.listWaitsBroken : labels.listWaits}
      </span>
      {rows.length === 0 ? null : (
        <ul>
          {rows.map(({ id, name, hidden }, index) => (
            <li key={id} data-testid="list-row" data-cell={id} data-hidden={hidden}>
              <button
                type="button"
                className="ww-structure-name"
                data-testid="list-find"
                title={name}
                disabled={hidden}
                onClick={() => input.onFind(id)}
              >
                {name}
              </button>
              <Button
                size="small"
                icon={hidden ? <EyeOutlined /> : hides ? <EyeInvisibleOutlined /> : <DeleteOutlined />}
                data-testid={hidden ? "list-show" : "list-hide"}
                data-cell={id}
                disabled={waits !== undefined}
                aria-label={`${hidden ? labels.showAgain : off}: ${name}`}
                onClick={() => (hidden ? showAgain(id) : takeOff(id, index))}
              >
                {hidden ? labels.showAgain : off}
              </Button>
            </li>
          ))}
        </ul>
      )}
    </aside>
  );
}
