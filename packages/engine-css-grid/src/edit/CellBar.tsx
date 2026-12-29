/**
 * A widget's bar, one line whatever its width: the grip, the name, two of the core's buttons — Edit and Hide — and "⋯",
 * whose box holds all of them and what the grid adds. The core's buttons are drawn ONCE: closed, the stylesheet shows
 * the first and the last of them in the bar; opened, all are in the box. Render-only.
 */
import type { ReactNode } from "react";
import type { Span } from "../schema";
import { BarTools, GridBar, NameLabel, barTitle, type BarActions } from "./GridBar";
import type { PlacingKind } from "./usePlacing";
import * as words from "./words";

export interface CellBarProps extends BarActions {
  id: string;
  name: string;
  span: Span | undefined;
  /** Its condition does not hold right now, and nothing else on the page says so. */
  notShown: boolean;
  /** The core's buttons for this cell. */
  chrome: ReactNode;
  open: boolean;
  onOpen: (open: boolean) => void;
  onPlace: (kind: PlacingKind) => void;
  onTakeOff: () => void;
}

export function CellBar(props: CellBarProps) {
  const { id, name, span, notShown, chrome, open, onOpen, onPlace, onTakeOff, onStart, onTap, onNameKey } = props;
  return (
    <GridBar
      id={id}
      label={words.barName(name, span)}
      title={barTitle(name)}
      testId="css-grid-handle"
      isOpen={open}
      name={
        <>
          <NameLabel>{name}</NameLabel>
          {notShown ? <span className="ww-css-grid-not-shown">{words.NOT_SHOWN}</span> : null}
        </>
      }
      onStart={onStart}
      onTap={onTap}
      onNameKey={onNameKey}
    >
      <BarTools opened={open}>
        <span className="ww-css-grid-box" data-testid="css-grid-box" data-open={open ? "true" : undefined}>
          {/* The core's buttons keep their click to themselves: the box is closed on its way in. They stay, so they hear it. */}
          <span className="ww-css-grid-core" onClickCapture={() => onOpen(false)}>
            {chrome}
          </span>
          {open ? (
            <>
              <button
                type="button"
                className="ww-cell-action"
                data-testid="css-grid-place-move"
                onClick={() => onPlace("move")}
              >
                {words.MOVE}
              </button>
              <button
                type="button"
                className="ww-cell-action"
                data-testid="css-grid-place-size"
                onClick={() => onPlace("size")}
              >
                {words.CHANGE_SIZE}
              </button>
              <button type="button" className="ww-cell-action" data-testid="css-grid-take-off" onClick={onTakeOff}>
                {words.TAKE_OFF}
              </button>
            </>
          ) : null}
        </span>
        <button
          type="button"
          className="ww-cell-action ww-css-grid-more"
          data-testid="css-grid-more"
          data-cell={id}
          aria-label={`${words.MORE}: ${name}`}
          aria-expanded={open}
          onClick={() => onOpen(!open)}
        >
          ⋯
        </button>
      </BarTools>
    </GridBar>
  );
}
