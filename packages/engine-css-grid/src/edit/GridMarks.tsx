/**
 * The OUTLINES over the grid: where something goes, who gives way, which row disappears, the line a new row or column
 * comes on, and how large a widget gets whose corner is pulled. They are absolutely placed children of the grid, so the
 * browser puts them on its real tracks and they take no room: the page keeps its size until the drop. Render-only; what
 * they say is outcomes.ts's.
 */
import type { CSSProperties } from "react";
import { spanText } from "../areas";
import type { Span } from "../schema";
import type { Mark } from "./outcomes";
import type { Axis } from "./redraw";

/** A rectangle of slots as lines of edit mode's grid, whose first row and column are the heads. */
export const slotsAt = ({ r1, c1, r2, c2 }: Span): CSSProperties => ({
  gridRow: `${r1 + 2} / ${r2 + 3}`,
  gridColumn: `${c1 + 2} / ${c2 + 3}`,
});

/** A box that ENDS at the line, from the heads on: the stylesheet draws the line into the gap behind it. */
const upToLine = (axis: Axis, line: number, from: string): CSSProperties =>
  axis === "row" ? { gridRow: `1 / ${line + 2}`, gridColumn: from } : { gridColumn: `1 / ${line + 2}`, gridRow: from };

export function GridMarks({ marks }: { marks: readonly Mark[] }) {
  return marks.map((mark, index) =>
    mark.kind === "line" ? (
      // Positional keys: a mark has no identity of its own, and there are few.
      <div
        key={index}
        className="ww-css-grid-line-mark"
        data-testid="css-grid-line"
        data-axis={mark.axis}
        data-line={mark.line}
      >
        <div className="ww-css-grid-line" data-axis={mark.axis} style={upToLine(mark.axis, mark.line, "2 / -1")} />
        <div
          className="ww-css-grid-line"
          data-axis={mark.axis}
          data-strong="true"
          style={upToLine(mark.axis, mark.line, `${mark.from + 2} / ${mark.to + 3}`)}
        >
          <span className="ww-css-grid-label" data-kind="line">
            {mark.text}
          </span>
        </div>
      </div>
    ) : mark.kind === "pull" ? (
      <div
        key={index}
        className="ww-css-grid-pulled"
        data-testid="css-grid-pulled"
        data-axis={mark.axis}
        style={mark.axis === "row" ? { top: mark.at } : { left: mark.at }}
      />
    ) : mark.kind === "box" ? (
      <div
        key={index}
        className="ww-css-grid-mark"
        data-testid="css-grid-sized"
        data-kind="here"
        data-cell={mark.cell}
        style={{ inset: "auto", left: mark.left, top: mark.top, width: mark.width, height: mark.height }}
      />
    ) : (
      <div
        key={index}
        className="ww-css-grid-mark"
        data-testid={mark.kind === "here" ? "css-grid-drop" : "css-grid-mark"}
        data-kind={mark.kind}
        data-cell={mark.cell}
        data-area={spanText(mark.span)}
        style={slotsAt(mark.span)}
      >
        {mark.text === undefined ? null : (
          <span className="ww-css-grid-label" data-kind={mark.kind}>
            {mark.who === undefined ? null : (
              <>
                <span className="ww-css-grid-who">{mark.who}</span>{" "}
              </>
            )}
            <span>{mark.text}</span>
          </span>
        )}
      </div>
    ),
  );
}
