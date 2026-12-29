/**
 * The TRAY: the names of the widgets with no slot, each to be dragged back onto the page. Empty it is one quiet line that
 * says what a drop does there; with something in it it stays at the window's bottom, in sight wherever one drops.
 * Render-only.
 */
import { GridBar, NameLabel, type BarActions } from "./GridBar";
import * as words from "./words";

export interface GridTrayProps extends BarActions {
  cells: readonly { id: string; name: string }[];
  /** Letting go now would put a widget here. */
  aimedAt: boolean;
  /** On its way onto the page: dragged, or picked up. */
  isLeaving: (id: string) => boolean;
  /** The one that is picked up. */
  placing: string | undefined;
}

export function GridTray({ cells, aimedAt, isLeaving, placing, ...actions }: GridTrayProps) {
  return (
    <div
      className="ww-css-grid-tray"
      data-testid="css-grid-tray"
      data-count={cells.length}
      data-hover={aimedAt ? "true" : undefined}
    >
      {cells.length === 0 ? (
        <p className="ww-css-grid-tray-note">{words.TRAY.empty}</p>
      ) : (
        <>
          <b className="ww-css-grid-tray-title">{words.TRAY.title}</b>
          <div className="ww-css-grid-tray-items">
            {cells.map(({ id, name }) => (
              <GridBar
                key={id}
                {...actions}
                id={id}
                label={words.barName(name, undefined)}
                className="ww-css-grid-tag"
                testId="css-grid-tag"
                isLeaving={isLeaving(id)}
                isPlacing={placing === id}
                name={<NameLabel>{name}</NameLabel>}
              />
            ))}
          </div>
          <p className="ww-css-grid-tray-note" role="status" data-testid="css-grid-unassigned">
            {cells.length === 1 ? words.TRAY.one : words.TRAY.many}
          </p>
        </>
      )}
    </div>
  );
}
