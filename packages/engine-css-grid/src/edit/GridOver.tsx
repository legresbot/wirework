/**
 * Everything that lies OVER the grid, in its own rows and columns: the heads, the empty slots, a frame around every
 * widget and every empty area in the order one reads them, the list for a slot, the outlines of what would happen, and —
 * while a widget is placed — a surface where a press means the place. Render-only: it draws what useGridEditor says.
 */
import type { CSSProperties, PointerEvent } from "react";
import type { LayoutRendererProps } from "@wirework/react";
import { isRectangle, namedIds, spanOf, spanText } from "../areas";
import { EMPTY, type CssGridPage, type Span } from "../schema";
import { AreaBar } from "./AreaBar";
import { CellBar } from "./CellBar";
import { GridFrame, type FrameState } from "./GridFrame";
import { GridHead } from "./GridHeads";
import { GridMarks, slotsAt } from "./GridMarks";
import type { Axis } from "./redraw";
import type { GridEditorView } from "./useGridEditor";
import { WidgetList } from "./WidgetList";
import * as words from "./words";

const AXES: readonly Axis[] = ["column", "row"];

function Heads({ view }: { view: GridEditorView }) {
  const { tracks, look, stopAt } = view;
  const { opened, byKeys, open, close } = view.opening;
  return AXES.map((axis) => {
    const saved = tracks.sizesOf(axis);
    // While a line or a corner is pulled the heads show the sizes there would be.
    const pulled = view.held?.outcome.sized?.[axis];
    const sizes = pulled?.sizes ?? saved;
    return saved.map((own, index) => (
      <GridHead
        key={`${axis} ${index}`}
        axis={axis}
        index={index}
        sizes={sizes}
        measure={() => tracks.measured(axis)}
        real={look.isReal[axis]}
        pulled={sizes[index] !== own}
        pulledTo={pulled?.pixels[index]}
        narrow={look.narrow}
        open={opened?.kind === "head" && opened.axis === axis && opened.index === index}
        openedByKeys={byKeys}
        onOpen={(opens, keys) => (opens ? open({ kind: "head", axis, index }, keys) : close())}
        onSize={(size) => tracks.setSize(axis, index, size)}
        onPoint={(line) => tracks.setPointed(line === undefined ? undefined : { axis, line })}
        onAdd={(line) => tracks.add(axis, line)}
        onRemove={() => tracks.remove(axis, index)}
        onlyHere={() => tracks.onlyHere(axis, index)}
        stopAt={(stop) => stopAt(axis, stop, sizes.length)}
        onPull={tracks.canPull(axis, index) ? (event) => tracks.startLine(axis, index, event) : undefined}
      />
    ));
  });
}

function Slots({ view }: { view: GridEditorView }) {
  const { board, areas, asked } = view;
  return board.tokens.flatMap((names, row) =>
    names.map((name, column) =>
      name !== EMPTY ? null : (
        <button
          key={`${row}-${column}`}
          type="button"
          className="ww-css-grid-slot"
          data-testid="css-grid-ghost"
          data-row={row}
          data-column={column}
          data-blank={board.isBlank ? "true" : undefined}
          aria-label={words.emptySlot(row, column)}
          aria-haspopup="dialog"
          aria-expanded={asked?.r1 === row && asked.c1 === column}
          title={words.SLOT_TITLE}
          style={slotsAt({ r1: row, c1: column, r2: row, c2: column })}
          onPointerDown={(event) => areas.startDraw({ row, column }, event)}
          onClick={(event) => areas.tapSlot({ row, column }, event)}
          onKeyDown={(event) => areas.onSlotKey({ row, column }, event)}
        />
      ),
    ),
  );
}

export interface GridOverProps extends Pick<LayoutRendererProps<CssGridPage>, "cellById" | "renderChrome"> {
  view: GridEditorView;
  /** Where a widget stands: its frame stands there, too. */
  itemStyle: (id: string) => CSSProperties | undefined;
}

export function GridOver({ view, cellById, renderChrome, itemStyle }: GridOverProps) {
  const { board, areas, tracks, placing, nameOf, offered, asked } = view;
  const { opened, byKeys, open, close } = view.opening;
  const { tokens, cellIds, emptyAreas } = board;
  const { askNewInto, askNewAt } = areas;
  /** In the right half a list opens towards the left. */
  const isAtEnd = ({ c1 }: Span) => c1 >= board.width / 2;
  const actions = { onStart: areas.startMove, onTap: areas.tap, onNameKey: placing.onNameKey };
  const stateOf = (id: string, isOpen: boolean): FrameState => ({
    leaving: view.isLeaving(id),
    placing: placing.placing?.cell === id,
    framed: view.framed === id,
    open: isOpen,
  });

  const cornerOf = (id: string) =>
    tracks.canPullCorner ? (event: PointerEvent<HTMLElement>) => tracks.startCorner(id, event) : undefined;

  const widget = (id: string, span: Span) => {
    const cell = cellById(id);
    const isOpen = opened?.kind === "box" && opened.cell === id;
    const isWhole = isRectangle(tokens, id);
    return (
      <GridFrame
        key={id}
        id={id}
        kind="widget"
        slots={spanText(span)}
        style={itemStyle(id)}
        state={stateOf(id, isOpen)}
        onPull={isWhole ? (edge, event) => areas.startPull(id, edge, event) : undefined}
        onCorner={isWhole ? cornerOf(id) : undefined}
      >
        <CellBar
          {...actions}
          id={id}
          name={nameOf(id)}
          span={span}
          notShown={view.notShown.has(id)}
          chrome={cell === undefined ? null : renderChrome?.(cell)}
          open={isOpen}
          onOpen={(opens) => (opens ? open({ kind: "box", cell: id }, false) : close())}
          onPlace={(kind) => view.pickUp(id, kind)}
          onTakeOff={() => areas.takeOff(id)}
        />
      </GridFrame>
    );
  };
  const emptyArea = (id: string, span: Span) => {
    const isOpen = opened?.kind === "area" && opened.area === id && view.held === undefined;
    return (
      <GridFrame
        key={id}
        id={id}
        kind="area"
        slots={spanText(span)}
        style={slotsAt(span)}
        state={stateOf(id, isOpen)}
        onPull={(edge, event) => areas.startPull(id, edge, event)}
        onCorner={cornerOf(id)}
      >
        <AreaBar
          {...actions}
          id={id}
          open={isOpen}
          onOpen={(keys) => (isOpen ? close() : open({ kind: "area", area: id }, keys))}
          onTakeAway={() => areas.takeAway(id)}
        />
        {isOpen ? (
          <WidgetList
            title={words.PICK.into(nameOf(id))}
            {...offered}
            end={isAtEnd(span)}
            takesFocus={byKeys}
            onPick={(cell) => areas.fillArea(id, cell)}
            onNew={askNewInto && (() => askNewInto(id))}
            note={words.PICK.goOn}
          />
        ) : null}
      </GridFrame>
    );
  };

  return (
    <>
      <Heads view={view} />
      <Slots view={view} />
      {namedIds(tokens).map((id) => {
        const span = spanOf(tokens, id);
        if (span === undefined) return null;
        if (cellIds.includes(id)) return widget(id, span);
        return emptyAreas.includes(id) && isRectangle(tokens, id) ? emptyArea(id, span) : null;
      })}
      {asked === undefined ? null : (
        <div className="ww-css-grid-asked" data-opened="true" style={slotsAt(asked)}>
          <WidgetList
            title={words.PICK.here}
            {...offered}
            end={isAtEnd(asked)}
            takesFocus={byKeys}
            onPick={(cell) => areas.fillSlots(asked, cell)}
            onNew={askNewAt && (() => askNewAt(asked))}
            onKeep={() => areas.keepSlots(asked)}
          />
        </div>
      )}
      <GridMarks marks={view.marks} />
      {placing.placing === undefined ? null : (
        // A press anywhere on the grid means the place now, not what lies there; the focus stays with the widget.
        <div
          className="ww-css-grid-aim"
          data-testid="css-grid-aim"
          onMouseDown={(event) => event.preventDefault()}
          onClick={(event) => placing.pointAt({ x: event.clientX, y: event.clientY }, view.isFinger(event))}
        />
      )}
    </>
  );
}
