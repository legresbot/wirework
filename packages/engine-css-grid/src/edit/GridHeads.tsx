/**
 * The HEADS of edit mode: over every column and beside every row a button with its number and its size, in the first row
 * and column of the grid itself, so the browser keeps them in line with what they stand for. A press opens its menu
 * (HeadMenu). On the line between two of them a grip to pull the sizes by, and, on the outer side, a "+" that puts a row
 * or a column exactly there. Render-only.
 */
import { useRef, type PointerEvent } from "react";
import { HeadMenu } from "./HeadMenu";
import type { Axis } from "./redraw";
import { kindOf } from "./tracks";
import type { HeadMenuInput } from "./useHeadMenu";
import { headStop, lineStop, type HeadStop } from "./useHeadStops";
import { useLength } from "./useLength";
import * as words from "./words";

interface PlusProps {
  axis: Axis;
  line: number;
  /** How many rows or columns there are. */
  tracks: number;
  /** Which end of its head the line is at. */
  side: "before" | "after";
  onPoint: (line: number | undefined) => void;
  onAdd: (line: number) => void;
  stopAt: (stop: number) => HeadStop;
}

function Plus({ axis, line, tracks, side, onPoint, onAdd, stopAt }: PlusProps) {
  const stop = stopAt(lineStop(line));
  return (
    <button
      {...stop}
      type="button"
      className="ww-css-grid-plus"
      data-testid={`css-grid-add-${axis}`}
      data-line={line}
      data-side={side}
      aria-label={words.addTrack(axis, line, tracks)}
      onPointerEnter={() => onPoint(line)}
      onPointerLeave={() => onPoint(undefined)}
      onFocus={(event) => {
        stop.onFocus(event);
        if (event.currentTarget.matches(":focus-visible")) onPoint(line);
      }}
      onBlur={() => onPoint(undefined)}
      onClick={() => onAdd(line)}
    >
      <span className="ww-css-grid-plus-sign" aria-hidden="true">
        +
      </span>
    </button>
  );
}

export interface GridHeadProps extends Omit<HeadMenuInput, "sheet"> {
  /** Whether the page shows its real size, or all of them the same. */
  real: boolean;
  /** Another size than it has, for as long as a line or a corner is pulled; and how large it would be, with any of them pulled. */
  pulled: boolean;
  pulledTo: number | undefined;
  narrow: boolean;
  open: boolean;
  onOpen: (open: boolean, byKeys: boolean) => void;
  onPoint: (line: number | undefined) => void;
  onAdd: (line: number) => void;
  onRemove: () => void;
  onlyHere: () => readonly string[] | undefined;
  /** What makes a button one of this axis' stops: the arrow keys go from one to the next. */
  stopAt: (stop: number) => HeadStop;
  /** Pulls the line at its end; undefined where there is nothing to pull. */
  onPull: ((event: PointerEvent<HTMLElement>) => void) | undefined;
}

export function GridHead(props: GridHeadProps) {
  const { axis, index, sizes, measure, real, narrow, open, onOpen, onPoint, onAdd, onRemove, onPull, onSize } = props;
  const head = useRef<HTMLDivElement | null>(null);
  const length = useLength(head, axis === "column" ? "width" : "height");
  const size = sizes[index] ?? "";
  // A row that follows its content is higher here than on the page: it carries the widgets' bars.
  const shown = props.pulledTo === undefined ? length : Math.round(props.pulledTo);
  const pixels = real && (axis === "column" || kindOf(size) === "fixed") ? shown : undefined;
  const name = words.headName(axis, index, size, pixels);
  const plus = { axis, tracks: sizes.length, onPoint, onAdd, stopAt: props.stopAt };
  return (
    <div
      ref={head}
      className="ww-css-grid-head"
      data-head={axis}
      data-index={index}
      data-open={open ? "true" : undefined}
      data-pulled={props.pulled ? "true" : undefined}
      data-opened={open ? "true" : undefined}
      style={axis === "column" ? { gridColumn: index + 2, gridRow: "1 / -1" } : { gridRow: index + 2, gridColumn: 1 }}
    >
      <button
        {...props.stopAt(headStop(index))}
        type="button"
        className="ww-css-grid-head-label"
        data-testid={`css-grid-head-${axis}`}
        data-index={index}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={name}
        title={name}
        onClick={(event) => onOpen(!open, event.detail === 0)}
      >
        <span className="ww-css-grid-head-text" data-long={words.sizeWord(size).length > 9 ? "true" : undefined}>
          <b>{index + 1}</b>
          {axis === "column" ? (
            <>
              <span className="ww-css-grid-head-word">{words.sizeWord(size)}</span>
              {/* The size as it is written: beside the word where that leaves it open, instead of it where there is no room. */}
              <span
                className="ww-css-grid-head-size"
                data-instead={words.needsBrief(size, pixels) ? undefined : "true"}
              >
                {words.sizeBrief(size)}
              </span>
              {pixels === undefined ? null : <span className="ww-css-grid-head-pixels">{pixels} px</span>}
            </>
          ) : null}
          <span className="ww-css-grid-head-more" aria-hidden="true" />
        </span>
      </button>
      {onPull === undefined ? null : (
        <span
          className="ww-css-grid-pull"
          data-testid={`css-grid-pull-${axis}`}
          data-line={index + 1}
          role="presentation"
          title={words.PULL_TITLE[axis]}
          onPointerDown={onPull}
        />
      )}
      <Plus {...plus} line={index} side="before" />
      {index === sizes.length - 1 ? <Plus {...plus} line={index + 1} side="after" /> : null}
      {open ? (
        <HeadMenu
          axis={axis}
          index={index}
          sizes={sizes}
          measure={measure}
          sheet={narrow}
          openedByKeys={props.openedByKeys}
          pixels={pixels}
          onSize={onSize}
          onlyHere={props.onlyHere()}
          onAdd={onAdd}
          onRemove={onRemove}
        />
      ) : null}
    </div>
  );
}
