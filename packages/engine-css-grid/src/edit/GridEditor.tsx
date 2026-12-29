/**
 * The TOOLS of edit mode, a chunk of their own that is fetched with the first edit. The grid and the widgets in it are the
 * reader's part (CssGridView) and stay as they are: the tools are drawn beside them — the bar above the grid here, the
 * rest into the two places that part has for them, over the grid and below it. Render-only: logic in useGridEditor.
 */
import type { CSSProperties } from "react";
import { createPortal } from "react-dom";
import type { LayoutRendererProps } from "@wirework/react";
import type { CssGridChange, CssGridPage } from "../schema";
import type { Shape } from "../useCssGridView";
import { GridBelow } from "./GridBelow";
import { GridOver } from "./GridOver";
import { GridToolbar } from "./GridToolbar";
import { useGridEditor } from "./useGridEditor";
import * as words from "./words";

export interface GridEditorProps extends LayoutRendererProps<CssGridPage, CssGridChange> {
  /** The element in the grid the tools over it are drawn into, and the one below the grid. */
  over: HTMLElement;
  below: HTMLElement;
  /** Where a widget stands on the grid. */
  itemStyle: (id: string) => CSSProperties | undefined;
  /** Whether the grid has the shape already that `onShape` asked for. */
  isShaped: boolean;
  /** What edit mode makes of the grid; undefined once it is over. */
  onShape: (shape: Shape | undefined) => void;
}

export default function GridEditor(props: GridEditorProps) {
  const { template, over, below, itemStyle, cellById, renderChrome } = props;
  const view = useGridEditor(props);
  const { look, tracks } = view;
  return (
    <>
      <GridToolbar
        look={look.look}
        onLook={look.setLook}
        gap={template.gap}
        onGap={tracks.setGap}
        onGapUnit={tracks.setGapUnit}
        hint={look.narrow ? undefined : view.hasEmptySlot ? words.HINT.some : words.HINT.none}
        faults={view.faults}
        onRepair={view.repair}
      />
      {createPortal(
        <GridOver view={view} cellById={cellById} renderChrome={renderChrome} itemStyle={itemStyle} />,
        over,
      )}
      {createPortal(<GridBelow view={view} cellById={cellById} renderChrome={renderChrome} />, below)}
    </>
  );
}
