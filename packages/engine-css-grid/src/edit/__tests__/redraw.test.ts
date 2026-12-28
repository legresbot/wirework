/** What a gesture makes of the picture: a drop on a slot and on a line, an edge pulled, an area drawn, a row or a column that comes or goes with its size. */
import { describe, expect, it } from "vitest";
import { claimed, columnCount, isRectangle, namedIds, tokensOf, unplaced, type Tokens } from "../../areas";
import {
  dropped,
  filled,
  isRowLine,
  nextEmptyArea,
  onlyIn,
  ontoRowLine,
  pulledSlot,
  pulledTo,
  redrawn,
  resizedBy,
  resizedSpan,
  sizesAfter,
  spanBetween,
  squared,
  withColumnAt,
  withRowAt,
  withSlot,
  withoutColumn,
  withoutRow,
  withoutTrack,
} from "../redraw";

const T = tokensOf(["a a b", "c d e", "f f f"]);

describe("a drop on a slot", () => {
  it("onto another widget swaps the two places, whatever their sizes", () => {
    expect(dropped(T, "b", { row: 0, column: 0 })).toEqual(tokensOf(["b b a", "c d e", "f f f"]));
    expect(dropped(T, "c", { row: 2, column: 1 })).toEqual(tokensOf(["a a b", "f d e", "c c c"]));
  });

  it("onto a free slot keeps the cell's size where it fits, and takes the one slot where it does not", () => {
    const G = tokensOf(["a a .", ". . .", "b . ."]);
    // Grabbed by its second slot and let go over row 2 column 3: the rectangle stays under the pointer.
    expect(dropped(G, "a", { row: 1, column: 2 }, { dr: 0, dc: 1 })).toEqual(tokensOf([". . .", ". a a", "b . ."]));
    // Never past the edge unless the pointer is: grabbed by its first slot at the last column, it is pushed back in.
    expect(dropped(G, "a", { row: 1, column: 2 })).toEqual(tokensOf([". . .", ". a a", "b . ."]));
    // b is in the way of both the grabbed place and the corner: one slot it is.
    expect(dropped(tokensOf(["a a .", ". b ."]), "a", { row: 1, column: 0 })).toEqual(tokensOf([". . .", "a b ."]));
    // On its own slots nothing moves.
    expect(dropped(G, "a", { row: 0, column: 1 }, { dr: 0, dc: 1 })).toEqual(G);
    // Past the edge the grid grows.
    expect(dropped(tokensOf(["a", "b"]), "b", { row: 0, column: 1 })).toEqual(tokensOf(["a b", ". ."]));
  });

  it("regression: a wide cell let go one column past the edge adds one column, not as many as it is wide", () => {
    const wide = dropped(tokensOf(["a a a", ". . ."]), "a", { row: 1, column: 3 });
    expect(columnCount(wide)).toBe(4);
    expect(wide).toEqual(tokensOf([". . . .", ". a a a"]));
    const high = dropped(tokensOf(["a .", "a .", "a ."]), "a", { row: 3, column: 1 });
    expect(high).toHaveLength(4);
  });

  it("from the tray takes one free slot, or the place of the widget it lands on — which goes to the tray", () => {
    const G = tokensOf(["a a .", "b . ."]);
    expect(dropped(G, "x", { row: 1, column: 1 })).toEqual(tokensOf(["a a .", "b x ."]));
    const taken = dropped(G, "x", { row: 0, column: 1 });
    expect(taken).toEqual(tokensOf(["x x .", "b . ."]));
    expect(unplaced(taken, ["a", "b", "x"])).toEqual(["a"]);
  });

  it("from the tray has the size it had before, where there is room for it", () => {
    const G = tokensOf(["a . .", "b . ."]);
    const grab = { dr: 0, dc: 0 };
    expect(dropped(G, "x", { row: 0, column: 1 }, grab, { rows: 2, columns: 2 })).toEqual(tokensOf(["a x x", "b x x"]));
    expect(dropped(G, "x", { row: 0, column: 1 }, grab, { rows: 1, columns: 3 })).toEqual(tokensOf(["a x .", "b . ."]));
    // It was higher than the grid is now: the drop does not make the grid higher.
    expect(dropped(tokensOf([". ."]), "x", { row: 0, column: 0 }, grab, { rows: 3, columns: 1 })).toEqual([["x", "."]]);
  });
});

describe("a drop on the line between two rows", () => {
  const G = tokensOf(["a b c", "d d d", "e e e"]);

  it("makes a row there, and takes the row it leaves empty along with its size", () => {
    const next = ontoRowLine(G, "e", 1, 0);
    expect(next.tokens).toEqual(tokensOf(["a b c", "e e e", "d d d"]));
    expect(sizesAfter(["1px", "2px", "3px"], next.rows, "auto")).toEqual(["1px", "3px", "2px"]);
    expect(sizesAfter(["1fr", "2fr", "3fr"], next.columns, "1fr")).toEqual(["1fr", "2fr", "3fr"]);
  });

  it("leaves a row that others are in, or that was empty before, where it is", () => {
    const next = ontoRowLine(tokensOf(["a b", ". .", "c c"]), "b", 2, 1);
    expect(next.tokens).toEqual(tokensOf(["a .", ". .", ". b", "c c"]));
    expect(sizesAfter(["1px", "2px", "3px"], next.rows, "auto")).toEqual(["1px", "2px", "auto", "3px"]);
  });

  it("is one row high, as wide as it was, and under the column it was taken by", () => {
    const tall = tokensOf(["a a . .", "a a . .", "b b b b"]);
    expect(ontoRowLine(tall, "a", 3, 3).tokens).toEqual(tokensOf(["b b b b", ". . a a"]));
    expect(ontoRowLine(tall, "a", 3, 2, 1).tokens).toEqual(tokensOf(["b b b b", ". a a ."]));
  });

  it("narrows beside a cell that reaches over the line, and that one grows", () => {
    const next = ontoRowLine(tokensOf(["a b b", "a c d", "e e e"]), "e", 1, 1);
    expect(next.tokens).toEqual(tokensOf(["a b b", "a e e", "a c d"]));
    expect(resizedBy(tokensOf(["a b b", "a c d", "e e e"]), next.tokens, "e").map(({ id }) => id)).toEqual(["a"]);
  });

  it("a cell from the tray gets the whole width", () => {
    expect(ontoRowLine(tokensOf(["a b"]), "x", 0, 1).tokens).toEqual(tokensOf(["x x", "a b"]));
  });

  it("right beside its own row changes nothing", () => {
    expect(ontoRowLine(G, "d", 1, 0).tokens).toEqual(G);
    expect(ontoRowLine(G, "d", 2, 0).tokens).toEqual(G);
  });

  it("can be aimed at only where two different areas meet: never inside a tall cell, always between empty slots", () => {
    const H = tokensOf(["a .", "a ."]);
    expect(isRowLine(H, 1, 0)).toBe(false);
    expect(isRowLine(H, 1, 1)).toBe(true);
    expect([isRowLine(H, 0, 0), isRowLine(H, 2, 0)]).toEqual([true, true]);
    expect(ontoRowLine(tokensOf(["a b", "a c"]), "c", 1, 0).tokens).toEqual(tokensOf(["a b", "a c"]));
  });
});

describe("an edge pulled", () => {
  it("pulls one edge to a slot, never to less than one slot", () => {
    const span = { r1: 1, c1: 1, r2: 2, c2: 2 };
    expect(resizedSpan(span, "e", { row: 0, column: 4 })).toEqual({ ...span, c2: 4 });
    expect(resizedSpan(span, "w", { row: 0, column: 0 })).toEqual({ ...span, c1: 0 });
    expect(resizedSpan(span, "n", { row: 0, column: 9 })).toEqual({ ...span, r1: 0 });
    expect(resizedSpan(span, "s", { row: 1, column: 9 })).toEqual({ ...span, r2: 1 });
    expect(resizedSpan(span, "se", { row: 3, column: 3 })).toEqual({ ...span, r2: 3, c2: 3 });
    expect(resizedSpan(span, "e", { row: 0, column: 0 })).toEqual({ ...span, c2: 1 });
    expect(resizedSpan(span, "w", { row: 0, column: 5 })).toEqual({ ...span, c1: 2 });
  });

  /** Three tracks of 100 px with 8 px between them. */
  const TRACKS = [
    { start: 0, end: 100 },
    { start: 108, end: 208 },
    { start: 216, end: 316 },
  ];

  it("regression: a slip of a few pixels takes nothing — a slot is taken once the edge is half way into it", () => {
    const right = { from: 0, anchor: 0 };
    expect(pulledTo(TRACKS, "end", right, 105)).toBe(0);
    expect(pulledTo(TRACKS, "end", right, 157)).toBe(0);
    expect(pulledTo(TRACKS, "end", right, 159)).toBe(1);
  });

  it("regression: a slot is let go by the same measure on the way back", () => {
    const right = { from: 1, anchor: 0 };
    expect(pulledTo(TRACKS, "end", right, 159)).toBe(1);
    expect(pulledTo(TRACKS, "end", right, 157)).toBe(0);
    const left = { from: 1, anchor: 2 };
    expect(pulledTo(TRACKS, "start", left, 157)).toBe(1);
    expect(pulledTo(TRACKS, "start", left, 159)).toBe(2);
    expect(pulledTo(TRACKS, "start", left, 49)).toBe(0);
  });

  it("takes a track as high as the window after 64 px, not after half of it", () => {
    const high = [
      { start: 0, end: 40 },
      { start: 48, end: 1048 },
    ];
    expect(pulledTo(high, "end", { from: 0, anchor: 0 }, 111)).toBe(0);
    expect(pulledTo(high, "end", { from: 0, anchor: 0 }, 113)).toBe(1);
    expect(pulledTo(high, "end", { from: 1, anchor: 0 }, 985)).toBe(1);
    expect(pulledTo(high, "end", { from: 1, anchor: 0 }, 983)).toBe(0);
  });

  it("regression: beyond the last track is the last track — pulling adds no row and no column", () => {
    const grid = { rows: TRACKS, columns: TRACKS };
    const span = { r1: 0, c1: 0, r2: 2, c2: 2 };
    expect(pulledSlot(grid, span, "se", { x: 900, y: 900 })).toEqual({ row: 2, column: 2 });
    expect(pulledSlot(grid, span, "n", { x: 0, y: -900 }).row).toBe(0);
    expect(pulledSlot(grid, span, "w", { x: 170, y: 0 }).column).toBe(2);
  });

  it("names everybody it makes smaller or takes off the grid, and nobody else", () => {
    // Rows as in the run page: t is pulled over the row of r and the first column of n.
    const before = tokensOf(["t s", "r x", "n n"]);
    const after = claimed(before, "t", { r1: 0, c1: 0, r2: 2, c2: 0 });
    expect(resizedBy(before, after, "t")).toEqual([
      { id: "r", was: { r1: 1, c1: 0, r2: 1, c2: 0 }, now: undefined },
      { id: "n", was: { r1: 2, c1: 0, r2: 2, c2: 1 }, now: { r1: 2, c1: 1, r2: 2, c2: 1 } },
    ]);
  });
});

describe("an area drawn", () => {
  it("is the rectangle between two slots, whichever way it was drawn", () => {
    const span = { r1: 0, c1: 1, r2: 2, c2: 3 };
    expect(spanBetween({ row: 0, column: 1 }, { row: 2, column: 3 })).toEqual(span);
    expect(spanBetween({ row: 2, column: 1 }, { row: 0, column: 3 })).toEqual(span);
  });

  it("gets the lowest free number, never a cell's id", () => {
    expect(nextEmptyArea(tokensOf(["a ."]), ["a"])).toBe("empty-1");
    expect(nextEmptyArea(tokensOf(["empty-1 empty-3"]), ["a", "empty-2"])).toBe("empty-4");
  });

  it("filled with a widget has the widget in all its slots, and the widget's old ones are empty", () => {
    expect(filled(tokensOf(["empty-1 empty-1 a", "b b b"]), "a", "empty-1")).toEqual(tokensOf(["a a .", "b b b"]));
  });

  it("one slot is filled or emptied alone, growing the grid for one past its edge", () => {
    expect(withSlot(T, 1, 2, "b")).toEqual(tokensOf(["a a b", "c d b", "f f f"]));
    expect(withSlot(T, 0, 2, undefined)).toEqual(tokensOf(["a a .", "c d e", "f f f"]));
    expect(withSlot(tokensOf(["a"]), 0, 1, "b")).toEqual(tokensOf(["a b"]));
  });
});

describe("an area that is no rectangle, put right", () => {
  it("takes the free slots between its own, and nobody else's", () => {
    expect(squared(tokensOf(["a a b", "a . b"]), "a")).toEqual(tokensOf(["a a b", "a a b"]));
    // c is in between: a keeps what it has as one rectangle from its first slot on.
    expect(squared(tokensOf(["a a b", "a c b", "a a b"]), "a")).toEqual(tokensOf(["a a b", ". c b", ". . b"]));
    expect(squared(tokensOf(["a b", "a a"]), "a")).toEqual(tokensOf(["a b", "a ."]));
    expect(squared(tokensOf(["a b"]), "nobody")).toEqual(tokensOf(["a b"]));
  });
});

describe("rows and columns that come and go", () => {
  const SIZES = ["1fr", "2fr", "12rem"];

  it("come empty at any line with a size of their own, and every other one keeps its size", () => {
    const G = tokensOf(["a a b", "c d e"]);
    const row = withRowAt(G, 1);
    expect(row.tokens).toEqual(tokensOf(["a a b", ". . .", "c d e"]));
    expect(sizesAfter(["1px", "2px"], row.rows, "auto")).toEqual(["1px", "auto", "2px"]);
    const column = withColumnAt(G, 1);
    expect(column.tokens).toEqual(tokensOf(["a a a b", "c . d e"]));
    expect(sizesAfter(SIZES, column.columns, "1fr")).toEqual(["1fr", "1fr", "2fr", "12rem"]);
    expect(sizesAfter(["1px", "2px"], column.rows, "auto")).toEqual(["1px", "2px"]);
  });

  it("come to a page that has none", () => {
    expect(withRowAt([], 0)).toEqual({ tokens: [["."]], rows: [undefined], columns: [undefined] });
    expect(withColumnAt([], 0)).toEqual({ tokens: [["."]], rows: [undefined], columns: [undefined] });
  });

  it("regression: a removed row or column takes its OWN size away, not the last one's", () => {
    const column = withoutTrack(tokensOf(["a . b", "c . d"]), "column", 1);
    expect(column?.tokens).toEqual(tokensOf(["a b", "c d"]));
    expect(sizesAfter(["1fr", "1fr", "12rem"], column?.columns ?? [], "1fr")).toEqual(["1fr", "12rem"]);
    const row = withoutTrack(tokensOf(["a a", ". .", "b b"]), "row", 1);
    expect(sizesAfter(["min-content", "auto", "max-content"], row?.rows ?? [], "auto")).toEqual([
      "min-content",
      "max-content",
    ]);
  });

  it("go only where no cell loses its only slots, and say whose they are", () => {
    expect(withoutRow(T, 2)).toBeUndefined();
    expect(withoutRow(tokensOf(["a a", "a a", "b ."]), 0)).toEqual(tokensOf(["a a", "b ."]));
    expect(withoutRow(tokensOf(["a a", ". ."]), 1)).toEqual(tokensOf(["a a"]));
    expect(withoutColumn(T, 2)).toBeUndefined();
    expect(withoutColumn(T, 0)).toBeUndefined();
    expect(withoutColumn(tokensOf(["a a b", "c c ."]), 0)).toEqual(tokensOf(["a b", "c ."]));
    expect(onlyIn(T, "column", 2)).toEqual(["b", "e"]);
    expect(onlyIn(T, "row", 0)).toEqual(["a", "b"]);
  });

  it("the last one stays, and an empty area that lies in it alone goes with it", () => {
    expect(withoutTrack([["."]], "row", 0)).toBeUndefined();
    expect(withoutTrack([["."]], "column", 0)).toBeUndefined();
    const G = tokensOf(["a a", "empty-1 ."]);
    expect(withoutTrack(G, "row", 1)).toBeUndefined();
    expect(withoutTrack(G, "row", 1, ["empty-1"])?.tokens).toEqual(tokensOf(["a a"]));
  });

  it("a picture that grew past its end has new tracks there", () => {
    expect(redrawn(tokensOf(["a b ."]), tokensOf(["a b"])).columns).toEqual([0, 1, undefined]);
  });
});

describe("the promise of every gesture", () => {
  /** Every picture up to three by three made of a few cells, from a fixed row of numbers: the same ones in each run. */
  function* pictures(): Generator<Tokens> {
    let seed = 7;
    const next = (below: number) => {
      seed = (seed * 1103515245 + 12345) % 2147483648;
      return Math.floor((seed / 2147483648) * below);
    };
    for (let count = 0; count < 300; count += 1) {
      let tokens: Tokens = Array.from({ length: 1 + next(4) }, () => Array<string>(3).fill("."));
      for (const id of ["a", "b", "c", "empty-1"]) {
        const span = spanBetween(
          { row: next(tokens.length), column: next(3) },
          { row: next(tokens.length), column: next(3) },
        );
        tokens = claimed(tokens, id, span);
      }
      yield tokens;
    }
  }

  it("leaves a picture CSS can draw, and loses nobody but the one it names", () => {
    for (const tokens of pictures()) {
      const ids = namedIds(tokens);
      for (const id of ids) {
        const after = [
          ...Array.from({ length: tokens.length + 1 }, (_, line) => ontoRowLine(tokens, id, line, 1).tokens),
          ...tokens.map((_, row) => dropped(tokens, id, { row, column: 1 })),
          ...tokens.flatMap((_, row) => {
            const next = withoutTrack(tokens, "row", row, ["empty-1"]);
            return next === undefined ? [] : [next.tokens];
          }),
          withColumnAt(tokens, 1).tokens,
        ];
        for (const next of after) {
          const picture = JSON.stringify({ tokens, next });
          expect(
            next.every((row) => row.length === columnCount(next)),
            picture,
          ).toBe(true);
          expect(
            namedIds(next).filter((one) => !isRectangle(next, one)),
            picture,
          ).toEqual([]);
          const gone = unplaced(next, ids).filter((one) => one !== "empty-1");
          expect(gone, picture).toEqual([]);
        }
      }
    }
  });
});
