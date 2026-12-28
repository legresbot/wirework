/**
 * ALL CssGridView logic: the picture as tokens, the inline style the
 * template says (and nothing more), where each item stands in it — and, in
 * edit mode, the two places the tools are put into and the shape they give
 * the grid. The tools themselves are edit/GridEditor.tsx's.
 */
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { loadingOf } from "@wirework/react";
import { columnCount, isDrawable, isRectangle, spanOf, tokensOf } from "./areas";
import type { CssGridPage } from "./schema";

/** "Whole page", or "Only names": the widgets' content out of sight, so that all of it fits into the window. */
export type Look = "page" | "names";

/** What edit mode makes of the grid to have its tools in it; a page that is read has none. */
export interface Shape {
  look: Look;
  /** Too narrow for the real widths. */
  narrow: boolean;
  /** The sizes shown now, those of the heads first. */
  style: CSSProperties;
}

/** The heads are the grid's first row and column: everything else stands one further, counted from CSS's 1. */
const linesOf = (first: number, last: number): string => `${first + 2} / ${last + 3}`;

/** The page's own sizes, as CSS has them. */
const sizesOf = ({ columns, rows }: CssGridPage, tokens: readonly (readonly string[])[]) => ({
  columns: (columns ?? Array<string>(columnCount(tokens)).fill("1fr")).join(" "),
  rows: (rows ?? tokens.map(() => "auto")).join(" "),
});

/** The style the template says: a picture CSS would drop (an area that is no rectangle) is not set at all, the warning says why. */
function readStyle(
  { columns, rows }: ReturnType<typeof sizesOf>,
  gap: string | undefined,
  tokens: readonly (readonly string[])[],
): CSSProperties {
  return {
    gridTemplateColumns: columns,
    gridTemplateRows: rows,
    ...(isDrawable(tokens) ? { gridTemplateAreas: tokens.map((row) => `"${row.join(" ")}"`).join(" ") } : {}),
    ...(gap === undefined ? {} : { gap }),
  };
}

export function useCssGridView(template: CssGridPage, editable: boolean, /** The lazy tools. */ tools: unknown) {
  const tokens = useMemo(() => tokensOf(template.areas), [template.areas]);
  /** Elements rather than refs: the tools are drawn INTO them, so whoever draws them has to hear when they are there. */
  const [over, setOver] = useState<HTMLElement | null>(null);
  const [below, setBelow] = useState<HTMLElement | null>(null);
  const [shape, setShape] = useState<Shape | undefined>(undefined);
  const edited = editable ? shape : undefined;

  const sizes = useMemo(() => sizesOf(template, tokens), [template, tokens]);
  const style = useMemo(
    () => edited?.style ?? readStyle(sizes, template.gap, tokens),
    [edited, sizes, template.gap, tokens],
  );

  /** Cells CSS cannot place where the picture has them: each gets a row of its own after the grid. */
  const astray = useMemo(
    () => template.cells.filter(({ id }) => !isRectangle(tokens, id)).map(({ id }) => id),
    [template.cells, tokens],
  );
  const itemStyle = (id: string): CSSProperties | undefined => {
    const span = spanOf(tokens, id);
    const isPlaced = span !== undefined && isRectangle(tokens, id);
    if (edited === undefined) return isPlaced ? { gridArea: id } : undefined;
    if (!isPlaced)
      return {
        gridRow: linesOf(tokens.length + astray.indexOf(id), tokens.length + astray.indexOf(id)),
        gridColumn: "2 / -1",
      };
    return { gridRow: linesOf(span.r1, span.r2), gridColumn: linesOf(span.c1, span.c2) };
  };

  const bench = useRef<HTMLDivElement | null>(null);
  // An edit that begins asks again for tools that did not arrive the last time.
  useEffect(() => {
    if (editable) loadingOf(tools)?.retry();
  }, [editable, tools]);
  /** "Load again" is gone once it is pressed: the keyboard stays where the tools will be. */
  const keepFocus = useCallback(() => {
    if (loadingOf(tools)?.snapshot().status === "failed") bench.current?.focus({ preventScroll: true });
  }, [tools]);

  return { tokens, sizes, over, setOver, below, setBelow, bench, edited, setShape, style, itemStyle, keepFocus };
}
