/**
 * The PANEL while a widget is placed without dragging it (usePlacing): what would happen, four arrows as real buttons,
 * "Put it here" and "Cancel". It stands under the grid, or at the window's bottom where that is out of sight; on a phone
 * it is a sheet. Render-only.
 */
import type { KeyboardEvent, ReactNode } from "react";
import type { Outcome } from "./outcomes";
import { ARROWS, type Arrow } from "./steps";
import type { PlacingKind } from "./usePlacing";
import * as words from "./words";

export interface PlacingPanelProps {
  kind: PlacingKind;
  outcome: Outcome;
  onGrid: boolean;
  onStep: (arrow: Arrow) => void;
  /** The arrow keys and Tab mean the same in here as on the widget. */
  onKey: (event: KeyboardEvent<HTMLElement>) => void;
  onFinish: () => void;
  onCancel: () => void;
  onKind: (kind: PlacingKind) => void;
  onTakeOff: () => void;
  /** Opens the widget's box; undefined for one that has none. */
  onMore: (() => void) | undefined;
  /** The core's buttons for a widget in the tray, which has no box. */
  chrome?: ReactNode;
}

export function PlacingPanel(props: PlacingPanelProps) {
  const { kind, outcome, onGrid, onStep, onKey, onFinish, onCancel, onKind, onTakeOff, onMore, chrome } = props;
  const other: PlacingKind = kind === "move" ? "size" : "move";
  return (
    <div
      className="ww-css-grid-panel"
      data-testid="css-grid-panel"
      data-placing="true"
      data-kind={kind}
      role="group"
      // A press on its words keeps the focus in here: leaving it would cancel.
      tabIndex={-1}
      aria-label={words.PLACING.title(outcome.title)}
      onKeyDown={onKey}
    >
      <p className="ww-css-grid-panel-says">
        <b>{outcome.title}</b> <span>{outcome.sentence}</span>
      </p>
      <div className="ww-css-grid-panel-steps">
        {ARROWS.map((arrow) => (
          <button
            key={arrow}
            type="button"
            className="ww-cell-action"
            data-testid={`css-grid-step-${arrow}`}
            aria-label={kind === "move" ? words.PLACING.step[arrow] : undefined}
            onClick={() => onStep(arrow)}
          >
            {kind === "move" ? words.PLACING.arrow[arrow] : words.PLACING.size[arrow]}
          </button>
        ))}
      </div>
      <div className="ww-css-grid-panel-ends">
        <button
          type="button"
          className="ww-cell-action ww-css-grid-put"
          data-testid="css-grid-put"
          disabled={outcome.next === undefined}
          onClick={onFinish}
        >
          {words.PLACING.put[kind]}
        </button>
        <button type="button" className="ww-cell-action" data-testid="css-grid-cancel" onClick={onCancel}>
          {words.PLACING.cancel}
        </button>
        <span className="ww-css-grid-panel-keys">{words.PLACING.keys}</span>
      </div>
      <div className="ww-css-grid-panel-more">
        {onGrid ? (
          <button type="button" className="ww-cell-action" data-testid="css-grid-kind" onClick={() => onKind(other)}>
            {words.PLACING.kind[other]}
          </button>
        ) : null}
        {onGrid ? (
          <button type="button" className="ww-cell-action" onClick={onTakeOff}>
            {words.TRAY.title}
          </button>
        ) : null}
        {onMore === undefined ? null : (
          <button type="button" className="ww-cell-action" data-testid="css-grid-panel-more" onClick={onMore}>
            {words.PLACING.more}
          </button>
        )}
        {chrome}
      </div>
    </div>
  );
}
