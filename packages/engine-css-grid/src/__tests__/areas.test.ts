/** The picture: spans, the rectangle rule on the shapes that bite, a rectangle placed or claimed, a row opened, the empty areas, track sizes. */
import { describe, expect, it } from "vitest";
import {
  claimed,
  cleared,
  emptyAreasOf,
  grownTo,
  holderIn,
  isDrawable,
  isRectangle,
  isTrackSize,
  openedAt,
  placed,
  rowsOnlyOf,
  spanOf,
  spanText,
  spelledOut,
  swapped,
  tokensOf,
  unplaced,
} from "../areas";

const T = tokensOf(["a a b", "c d e", "f f f"]);

describe("spans", () => {
  it("reads a cell's rectangle, counted from 1 for a scenario, and none for a cell named nowhere", () => {
    expect(spanOf(T, "a")).toEqual({ r1: 0, c1: 0, r2: 0, c2: 1 });
    expect(spanText({ r1: 0, c1: 0, r2: 0, c2: 1 })).toBe("1-1/1-2");
    expect(spanOf(T, "f")).toEqual({ r1: 2, c1: 0, r2: 2, c2: 2 });
    expect(spanOf(T, "ghost")).toBeUndefined();
  });

  it("knows a rectangle from an L, a T, two islands and a hole", () => {
    expect(isRectangle(T, "a")).toBe(true);
    expect(isRectangle(tokensOf(["a a", "a ."]), "a")).toBe(false);
    expect(isRectangle(tokensOf(["a a a", ". a ."]), "a")).toBe(false);
    expect(isRectangle(tokensOf(["a . a"]), "a")).toBe(false);
    expect(isRectangle(tokensOf(["a a a", "a . a", "a a a"]), "a")).toBe(false);
    expect(isRectangle(tokensOf(["a a", "a a"]), "a")).toBe(true);
    expect(isDrawable(tokensOf(["a a", "a ."]))).toBe(false);
    expect(isDrawable(tokensOf(["a a", "b"]))).toBe(false);
    expect(isDrawable(T)).toBe(true);
    expect(isDrawable([])).toBe(false);
  });
});

describe("a rectangle placed", () => {
  it("places the rectangle, empties the cell's old slots and grows the grid to hold it", () => {
    expect(placed(T, "b", { r1: 1, c1: 2, r2: 1, c2: 2 })).toEqual(tokensOf(["a a .", "c d b", "f f f"]));
    expect(placed(T, "e", { r1: 0, c1: 3, r2: 0, c2: 3 })).toEqual(tokensOf(["a a b e", "c d . .", "f f f ."]));
    expect(placed(T, "c", { r1: 3, c1: 0, r2: 4, c2: 1 })).toEqual(
      tokensOf(["a a b", ". d e", "f f f", "c c .", "c c ."]),
    );
  });

  it("knows the slot another cell holds in a rectangle, never one the cell itself does", () => {
    expect(holderIn(T, "b", { r1: 0, c1: 1, r2: 0, c2: 2 })).toEqual({ row: 0, column: 1, id: "a" });
    expect(holderIn(T, "a", { r1: 0, c1: 0, r2: 0, c2: 1 })).toBeUndefined();
    expect(holderIn(T, "a", { r1: 0, c1: 3, r2: 0, c2: 4 })).toBeUndefined();
  });

  it("exchanges two rectangles, whatever their sizes, and clears one", () => {
    expect(swapped(T, "a", "f")).toEqual(tokensOf(["f f b", "c d e", "a a a"]));
    expect(cleared(tokensOf(["a a .", "b . ."]), "a")).toEqual(tokensOf([". . .", "b . ."]));
  });
});

describe("a rectangle claimed — a resize", () => {
  const ROW = tokensOf(["a a b"]);

  it("over a neighbour's only slot leaves the neighbour with none — off the grid", () => {
    const next = claimed(ROW, "a", { r1: 0, c1: 0, r2: 0, c2: 2 });
    expect(next).toEqual(tokensOf(["a a a"]));
    expect(unplaced(next, ["a", "b"])).toEqual(["b"]);
  });

  it("shrinks a neighbour that still has a rectangle left, and frees the slots the cell lets go", () => {
    expect(claimed(tokensOf(["a b b"]), "a", { r1: 0, c1: 0, r2: 0, c2: 1 })).toEqual(tokensOf(["a a b"]));
    expect(claimed(ROW, "a", { r1: 0, c1: 0, r2: 0, c2: 0 })).toEqual(tokensOf(["a . b"]));
    expect(claimed(tokensOf(["a b", ". b"]), "a", { r1: 0, c1: 0, r2: 0, c2: 1 })).toEqual(tokensOf(["a a", ". b"]));
  });

  it("takes a neighbour off the grid when what it has left is no rectangle, and touches nobody else", () => {
    // b is a 2×2 block; a's corner bites one slot of it: an L is left, so b goes. c, an L already, is not this resize's business.
    const before = tokensOf(["a b b c", ". b b c", ". . c c"]);
    expect(claimed(before, "a", { r1: 0, c1: 0, r2: 0, c2: 1 })).toEqual(tokensOf(["a a . c", ". . . c", ". . c c"]));
  });
});

describe("rows", () => {
  it("grows by whole rows and columns, every row the same length", () => {
    expect(grownTo(tokensOf(["a", "b b"]), 3, 3)).toEqual(tokensOf(["a . .", "b b .", ". . ."]));
    expect(grownTo([], 1, 1)).toEqual([["."]]);
  });

  it("opens an empty row at a line, and a cell that reaches over the line grows with it", () => {
    const G = tokensOf(["a b", "a c"]);
    expect(openedAt(G, 1)).toEqual(tokensOf(["a b", "a .", "a c"]));
    expect(openedAt(G, 0)).toEqual(tokensOf([". .", "a b", "a c"]));
    expect(openedAt(G, 2)).toEqual(tokensOf(["a b", "a c", ". ."]));
    // Two empty slots above one another are no cell that reaches over the line.
    expect(openedAt(tokensOf([". b", ". b"]), 1)).toEqual(tokensOf([". b", ". b", ". b"]));
    expect(openedAt([], 0)).toEqual([["."]]);
  });

  it("knows the rows a cell has to itself: not one it shares, not one that is empty", () => {
    expect(rowsOnlyOf(tokensOf(["a . .", "a b .", ". . .", "a a ."]), "a")).toEqual([0, 3]);
    expect(rowsOnlyOf(T, "ghost")).toEqual([]);
  });
});

describe("empty areas", () => {
  const G = tokensOf(["empty-2 a", "empty-10 empty-1"]);

  it("are what the page lists and the picture has, the last one drawn last", () => {
    expect(emptyAreasOf(G, ["a"], ["empty-1", "empty-10", "empty-2"])).toEqual(["empty-1", "empty-10", "empty-2"]);
    expect(emptyAreasOf(G, ["a"], ["empty-7", "empty-2", "empty-2", "empty-10", "empty-1"])).toEqual([
      "empty-2",
      "empty-10",
      "empty-1",
    ]);
    // A cell of that name is a cell.
    expect(emptyAreasOf(tokensOf(["empty-1 a"]), ["a", "empty-1"], ["empty-1"])).toEqual([]);
  });

  it("are still there where an older version of the package has dropped the list, the higher number drawn later", () => {
    expect(emptyAreasOf(G, ["a"])).toEqual(["empty-1", "empty-2", "empty-10"]);
    expect(emptyAreasOf(G, ["a"], ["empty-1"])).toEqual(["empty-2", "empty-10", "empty-1"]);
    expect(emptyAreasOf(tokensOf(["empty a", "empty-0 ghost"]), ["a"])).toEqual([]);
  });
});

describe("track sizes", () => {
  it("reads what the browser reads", () => {
    for (const size of [
      "1fr",
      "2.5fr",
      "12rem",
      "200px",
      "33%",
      "auto",
      "min-content",
      "minmax(8rem, 1fr)",
      "repeat(2, 1fr)",
    ]) {
      expect(isTrackSize(size)).toBe(true);
    }
    for (const size of ["wide", "12", "fr", "1 fr", "minmax("]) expect(isTrackSize(size)).toBe(false);
  });
});

describe("sizes", () => {
  it("are one for each track, also where CSS's own word for several is written", () => {
    expect(spelledOut(["repeat(2, 1fr 8rem)", "auto"])).toEqual(["1fr", "8rem", "1fr", "8rem", "auto"]);
    // How many these are, the browser alone knows.
    expect(spelledOut(["repeat(auto-fill, 8rem)", "repeat(9999, 1fr)"])).toEqual([
      "repeat(auto-fill, 8rem)",
      "repeat(9999, 1fr)",
    ]);
  });

  it("regression: are one for each track also where a function stands in what is repeated", () => {
    expect(spelledOut(["repeat(2, minmax(0, 1fr))", "12rem"])).toEqual(["minmax(0, 1fr)", "minmax(0, 1fr)", "12rem"]);
    expect(spelledOut([" repeat( 2 ,auto  minmax(calc(1rem + 2px), 1fr) ) "])).toEqual([
      "auto",
      "minmax(calc(1rem + 2px), 1fr)",
      "auto",
      "minmax(calc(1rem + 2px), 1fr)",
    ]);
  });

  it("stay as they are written where they are no sizes", () => {
    const odd = [
      "repeat(2, minmax(0, 1fr)",
      "repeat(2, 1fr) repeat(2, 1fr)",
      "repeat(2, )",
      "repeat(2 1fr)",
      "minmax(0, 1fr)",
    ];
    expect(spelledOut(odd)).toEqual(odd);
  });

  it("regression: are read in one pass, whatever is written there", () => {
    // A pattern that tries every way to share the spaces out needs longer for these than a test may take.
    const long = ["repeat(2,", "repeat(", "repeat(2, 1fr"].map((begun) => `${begun}${" ".repeat(5000)}(`);
    expect(spelledOut(long)).toEqual(long);
  });
});
