/**
 * The LIST of what can go into an area or a slot: a new widget, where the host adds any, then the widgets off the grid,
 * then those on it, in reading order.
 * It opens under what was drawn and takes no focus from the mouse, so the next area can be drawn at once; opened with the
 * keyboard its first line has the focus, and the arrows go from line to line. Render-only.
 */
import { useLayoutEffect, useRef, type KeyboardEvent } from "react";
import { showOpened } from "./measure";
import * as words from "./words";

/** So many of the placed widgets are seen at once; the others are one press away. */
const SEEN = 3;

interface Named {
  id: string;
  name: string;
}

/** Its lines from top to bottom: those behind "7 more" only once they are shown, and then not that one. */
const linesOf = (list: HTMLElement): HTMLElement[] =>
  [...list.querySelectorAll<HTMLElement>(".ww-css-grid-menu-item")].filter(
    (line) => line.closest("details")?.open !== (line.localName === "summary"),
  );

/** Up and down go to the next line, from the last to the first; Home and End to the ends. The page does not scroll then. */
function onListKey(event: KeyboardEvent<HTMLElement>): void {
  const lines = linesOf(event.currentTarget);
  const at = lines.findIndex((line) => line === document.activeElement);
  const steps = new Map([
    ["ArrowDown", (at + 1) % lines.length],
    ["ArrowUp", at < 1 ? -1 : at - 1],
    ["Home", 0],
    ["End", -1],
  ]);
  const next = steps.get(event.key);
  if (next === undefined) return;
  event.preventDefault();
  lines.at(next)?.focus();
}

export interface WidgetListProps {
  title: string;
  offGrid: readonly Named[];
  placed: readonly Named[];
  /** At the right it opens towards the left. */
  end: boolean;
  takesFocus: boolean;
  onPick: (id: string) => void;
  /** Asks the host for a new widget here: absent where it adds none. */
  onNew?: (() => void) | undefined;
  /** An empty slot can become an area without anything in it. */
  onKeep?: (() => void) | undefined;
  /** What one can do instead of choosing. */
  note?: string | undefined;
}

export function WidgetList({ title, offGrid, placed, end, takesFocus, onPick, onNew, onKeep, note }: WidgetListProps) {
  const list = useRef<HTMLDivElement | null>(null);
  useLayoutEffect(() => {
    const { current } = list;
    showOpened(current);
    if (takesFocus) current?.querySelector("button")?.focus({ preventScroll: true });
  }, [takesFocus]);
  const line = ({ id, name }: Named) => (
    <button
      key={id}
      type="button"
      className="ww-css-grid-menu-item"
      data-testid="css-grid-pick"
      data-cell={id}
      onClick={() => onPick(id)}
    >
      {name}
    </button>
  );
  const rest = placed.slice(SEEN);
  return (
    <div
      ref={list}
      className="ww-css-grid-menu ww-css-grid-list"
      data-testid="css-grid-list"
      data-end={end ? "true" : undefined}
      role="dialog"
      tabIndex={-1}
      aria-label={title}
      onKeyDown={onListKey}
    >
      <b className="ww-css-grid-menu-title">{title}</b>
      {onNew === undefined ? null : (
        <button
          type="button"
          className="ww-css-grid-menu-item ww-css-grid-list-new"
          data-testid="css-grid-new"
          aria-haspopup="dialog"
          onClick={onNew}
        >
          {words.PICK.fresh}
        </button>
      )}
      {offGrid.length === 0 ? null : (
        <div role="group" aria-label={words.PICK.offGrid}>
          <p className="ww-css-grid-menu-note">{words.PICK.offGrid}</p>
          {offGrid.map(line)}
        </div>
      )}
      {placed.length === 0 ? null : (
        <div role="group" aria-label={words.PICK.placed}>
          <p className="ww-css-grid-menu-note">{words.PICK.placed}</p>
          {placed.slice(0, SEEN).map(line)}
          {rest.length === 0 ? null : (
            // The line that was pressed is gone then: the first of those it stood for has the focus.
            <details onToggle={({ currentTarget }) => currentTarget.querySelector("button")?.focus()}>
              <summary className="ww-css-grid-menu-item" data-testid="css-grid-list-more">
                {words.PICK.more(rest.length)}
              </summary>
              {rest.map(line)}
            </details>
          )}
        </div>
      )}
      {offGrid.length + placed.length === 0 && onNew === undefined ? (
        <p className="ww-css-grid-menu-note">{words.PICK.none}</p>
      ) : null}
      {onKeep === undefined ? null : (
        <button
          type="button"
          className="ww-css-grid-menu-item ww-css-grid-list-last"
          data-testid="css-grid-keep"
          onClick={onKeep}
        >
          {words.PICK.keep}
        </button>
      )}
      {note === undefined ? null : <p className="ww-css-grid-menu-note ww-css-grid-list-last">{note}</p>}
    </div>
  );
}
