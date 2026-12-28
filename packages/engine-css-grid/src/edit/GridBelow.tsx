/**
 * What stands BELOW the grid: the panel while a widget is placed without dragging it, the empty page's one sentence, the
 * tray — and what is on the page without a place of its own, the sentence at the pointer and the words for whoever hears
 * the page. Render-only.
 */
import type { LayoutRendererProps } from "@wirework/react";
import type { CssGridPage } from "../schema";
import { GridTray } from "./GridTray";
import { heardOf } from "./outcomes";
import { PlacingPanel } from "./PlacingPanel";
import type { GridEditorView } from "./useGridEditor";
import * as words from "./words";

export interface GridBelowProps extends Pick<LayoutRendererProps<CssGridPage>, "cellById" | "renderChrome"> {
  view: GridEditorView;
}

export function GridBelow({ view, cellById, renderChrome }: GridBelowProps) {
  const { board, areas, held, holdTag, placing, said } = view;
  const { placing: placed, outcome } = placing;
  const inTray = placed !== undefined && placed.span === undefined ? cellById(placed.cell) : undefined;
  return (
    <>
      {placed === undefined || outcome === undefined ? null : (
        <PlacingPanel
          kind={placed.kind}
          outcome={outcome}
          onGrid={placed.span !== undefined}
          onStep={placing.step}
          onKey={placing.onPanelKey}
          onFinish={placing.finish}
          onCancel={placing.cancel}
          onKind={(kind) => placing.start(placed.cell, kind)}
          onTakeOff={placing.takeOff}
          onMore={
            board.cellIds.includes(placed.cell) && placed.span !== undefined
              ? () => view.openBox(placed.cell)
              : undefined
          }
          chrome={inTray === undefined ? null : renderChrome?.(inTray)}
        />
      )}
      {board.isBlank ? <p className="ww-css-grid-blank">{words.EMPTY_PAGE}</p> : null}
      <GridTray
        cells={board.offGrid.map((id) => ({ id, name: view.nameOf(id) }))}
        aimedAt={held?.outcome.tray === true}
        isLeaving={view.isLeaving}
        placing={placed?.cell}
        onStart={areas.startMove}
        onTap={areas.tap}
        onNameKey={placing.onNameKey}
      />
      {held === undefined ? null : (
        <div ref={holdTag} className="ww-css-grid-says" data-testid="css-grid-says">
          <b>{held.outcome.title}</b>
          <span>{held.outcome.sentence}</span>
        </div>
      )}
      <div className="ww-css-grid-said" aria-live="polite" data-testid="css-grid-said">
        {/* A new element for each: the same words twice are read out twice. */}
        {outcome === undefined ? <span key={said.nth}>{said.text}</span> : heardOf(outcome)}
      </div>
    </>
  );
}
