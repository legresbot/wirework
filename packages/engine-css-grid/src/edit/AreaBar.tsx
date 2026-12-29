/**
 * An EMPTY AREA: drawn, and not filled yet. It is moved, pulled and swapped like a widget, and all of it is its bar; a
 * press opens the list of what can go in. Whoever reads the page sees an empty space here. Render-only.
 */
import { BarTools, GridBar, barTitle, type BarActions } from "./GridBar";
import * as words from "./words";

export interface AreaBarProps extends BarActions {
  id: string;
  open: boolean;
  /** `byKeys`: opened with the keyboard, so the list takes the focus. */
  onOpen: (byKeys: boolean) => void;
  onTakeAway: () => void;
}

/** Both, the long and the short words: the stylesheet shows the ones there is room for. */
const Words = ({ long, brief }: { long: string; brief: string }) => (
  <>
    <span className="ww-css-grid-long">{long}</span>
    <span className="ww-css-grid-brief">{brief}</span>
  </>
);

export function AreaBar({ id, open, onOpen, onTakeAway, onStart, onTap, onNameKey }: AreaBarProps) {
  const name = words.emptyArea(id);
  return (
    <GridBar
      id={id}
      label={name}
      title={barTitle(name)}
      testId="css-grid-area-handle"
      name={
        <span className="ww-css-grid-handle-label">
          <Words long={name} brief={words.emptyBrief(id)} />
        </span>
      }
      onStart={onStart}
      onTap={onTap}
      onNameKey={onNameKey}
    >
      <BarTools className="ww-css-grid-choosing">
        <button
          type="button"
          className="ww-cell-action"
          data-testid="css-grid-choose"
          aria-haspopup="dialog"
          aria-expanded={open}
          aria-label={`${words.CHOOSE} ${name}`}
          onClick={(event) => onOpen(event.detail === 0)}
        >
          <Words long={words.CHOOSE} brief={words.CHOOSE_BRIEF} />
        </button>
      </BarTools>
      <BarTools className="ww-css-grid-away">
        <button
          type="button"
          className="ww-cell-action"
          data-testid="css-grid-take-away"
          aria-label={words.takeAway(name)}
          title={words.takeAway(name)}
          onClick={onTakeAway}
        >
          ×
        </button>
      </BarTools>
    </GridBar>
  );
}
