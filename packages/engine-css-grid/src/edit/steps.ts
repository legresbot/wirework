/**
 * The same choices WITHOUT a pointer, pure: where an arrow takes a widget that was picked up, and what it makes of its
 * size. Up and down go through the rows and the lines between them, left and right to the next area or slot: every target
 * a pointer has between rows, one after the other.
 */
import type { Target } from "./aim";
import { columnCount, type Tokens } from "../areas";
import { EMPTY, type Span } from "../schema";
import { isRowLine } from "./redraw";

export const ARROWS = ["left", "up", "down", "right"] as const;
export type Arrow = (typeof ARROWS)[number];

/** The arrow a key is, by its name in the browser: "ArrowLeft". */
export const arrowOf = (key: string): Arrow | undefined =>
  ARROWS.find((arrow) => key.toLowerCase() === `arrow${arrow}`);

const tokenAt = (tokens: Tokens, row: number, column: number): string => tokens[row]?.[column] ?? EMPTY;

/** Whether two slots are one area: an empty slot is one of its own. */
const isSame = (a: string, b: string): boolean => a !== EMPTY && a === b;

/** What one column offers from top to bottom: each area once, and each line where a row can come. */
function stopsIn(tokens: Tokens, column: number): Target[] {
  const stops: Target[] = [];
  for (let row = 0; row <= tokens.length; row += 1) {
    if (isRowLine(tokens, row, column)) stops.push({ kind: "row-line", line: row, column });
    if (row === tokens.length) break;
    if (row === 0 || !isSame(tokenAt(tokens, row, column), tokenAt(tokens, row - 1, column))) {
      stops.push({ kind: "slot", row, column });
    }
  }
  return stops;
}

/** A target as a place in its column's list. */
function placeOf(target: Target): { row: number; column: number; line: boolean } {
  switch (target.kind) {
    case "slot":
      return { ...target, line: false };
    case "row-line":
      return { row: target.line, column: target.column, line: true };
    default:
      return { row: 0, column: 0, line: false };
  }
}

/** One step from a target; the same target where there is nothing further that way. */
export function stepped(tokens: Tokens, target: Target, arrow: Arrow): Target {
  const { row, column, line } = placeOf(target);
  if (arrow === "up" || arrow === "down") {
    const stops = stopsIn(tokens, column);
    // Where the target is itself no stop — a slot in the middle of a tall area — its area is.
    const at = stops.reduce((found, stop, index) => {
      const place = placeOf(stop);
      return place.line === line && place.row <= row ? index : found;
    }, 0);
    return stops[at + (arrow === "down" ? 1 : -1)] ?? stops[at] ?? target;
  }
  const by = arrow === "right" ? 1 : -1;
  for (let next = column + by; next >= 0 && next < columnCount(tokens); next += by) {
    if (line) {
      if (isRowLine(tokens, row, next)) return { kind: "row-line", line: row, column: next };
    } else if (!isSame(tokenAt(tokens, row, next), tokenAt(tokens, row, column))) {
      return { kind: "slot", row, column: next };
    }
  }
  return target;
}

/** The first or the last row, in the same column. */
export const toEnd = (tokens: Tokens, target: Target, end: "first" | "last"): Target => ({
  kind: "slot",
  row: end === "first" ? 0 : Math.max(0, tokens.length - 1),
  column: placeOf(target).column,
});

/**
 * An area that is drawn from a slot on, one column or row larger or smaller; undefined where there is nothing further that
 * way. Unlike a widget's size it stays where it began: behind that slot stands somebody else.
 */
export function drawnBy(tokens: Tokens, span: Span, arrow: Arrow): Span | undefined {
  const next = sizedBy(tokens, span, arrow);
  const isFurther = next.r2 !== span.r2 || next.c2 !== span.c2;
  return isFurther ? next : undefined;
}

/**
 * A size one column or row larger or smaller: the right and the lower edge move — or the other one where they are at the
 * grid's end already, so that a widget there can be made larger, too.
 */
export function sizedBy(tokens: Tokens, span: Span, arrow: Arrow): Span {
  const { r1, c1, r2, c2 } = span;
  switch (arrow) {
    case "right":
      return c2 < columnCount(tokens) - 1 ? { ...span, c2: c2 + 1 } : { ...span, c1: Math.max(0, c1 - 1) };
    case "left":
      return { ...span, c2: Math.max(c1, c2 - 1) };
    case "down":
      return r2 < tokens.length - 1 ? { ...span, r2: r2 + 1 } : { ...span, r1: Math.max(0, r1 - 1) };
    case "up":
      return { ...span, r2: Math.max(r1, r2 - 1) };
  }
}
