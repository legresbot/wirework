/**
 * The FRAME around a widget or an empty area in edit mode: its bar, its edges and its corner to pull. It lies over the
 * widget, in the same slots of the same grid, and lets every press through that is not on one of them — the widget
 * itself is not touched by an edit. Render-only.
 */
import type { CSSProperties, PointerEvent, ReactNode } from "react";
import { RESIZE_EDGES, type ResizeEdge } from "./redraw";
import * as words from "./words";

/** What is happening to it right now. */
export interface FrameState {
  /** On its way somewhere else. */
  leaving: boolean;
  /** Picked up without a pointer. */
  placing: boolean;
  /** Just dropped. */
  framed: boolean;
  /** Its box or its list is open. */
  open: boolean;
}

export interface GridFrameProps {
  id: string;
  kind: "widget" | "area";
  /** The slots it has, as the test ids of the page count them; undefined for one that is no rectangle. */
  slots: string | undefined;
  style: CSSProperties | undefined;
  state: FrameState;
  /** Pulls one of its edges; undefined where it has none to pull. */
  onPull: ((edge: ResizeEdge, event: PointerEvent<HTMLElement>) => void) | undefined;
  /** Pulls its corner, for its width and its height; undefined where no real sizes are shown. */
  onCorner: ((event: PointerEvent<HTMLElement>) => void) | undefined;
  children: ReactNode;
}

const flag = (on: boolean) => (on ? "true" : undefined);

export function GridFrame({ id, kind, slots, style, state, onPull, onCorner, children }: GridFrameProps) {
  return (
    <div
      className="ww-css-grid-frame"
      data-testid={kind === "area" ? "css-grid-area" : "css-grid-frame"}
      data-kind={kind}
      data-cell={id}
      data-area={slots}
      data-leaving={flag(state.leaving)}
      data-placing={flag(state.placing)}
      data-framed={flag(state.framed)}
      data-open={flag(state.open)}
      // A press in an area's own list is not one beside it.
      data-opened={flag(state.open && kind === "area")}
      style={style}
    >
      {children}
      {onPull === undefined
        ? null
        : RESIZE_EDGES.map((edge) => (
            <div
              key={edge}
              className="ww-css-grid-resize"
              data-testid="css-grid-resize"
              data-cell={id}
              data-edge={edge}
              role="presentation"
              title={words.EDGE_TITLE}
              onPointerDown={(event) => onPull(edge, event)}
            />
          ))}
      {onCorner === undefined ? null : (
        <div
          className="ww-css-grid-resize"
          data-testid="css-grid-resize"
          data-cell={id}
          data-edge="se"
          role="presentation"
          title={words.CORNER_TITLE}
          onPointerDown={onCorner}
        />
      )}
    </div>
  );
}
