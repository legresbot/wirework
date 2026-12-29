/** The same choices without a pointer: where an arrow takes a widget, and what it makes of its size. */
import { describe, expect, it } from "vitest";
import { tokensOf } from "../../areas";
import type { Target } from "../aim";
import { drawnBy, sizedBy, stepped, toEnd, type Arrow } from "../steps";

const TOKENS = tokensOf(["a a b", "c d d", "c . ."]);

const walk = (from: Target, arrow: Arrow, times: number): string[] => {
  const seen: string[] = [];
  let target = from;
  for (let step = 0; step < times; step += 1) {
    target = stepped(TOKENS, target, arrow);
    seen.push(
      target.kind === "slot"
        ? `slot ${target.row} ${target.column}`
        : target.kind === "row-line"
          ? `line ${target.line} ${target.column}`
          : target.kind,
    );
  }
  return seen;
};

describe("an arrow", () => {
  it("down and up goes through the rows and the lines between them, and stops at the end", () => {
    expect(walk({ kind: "slot", row: 0, column: 1 }, "down", 7)).toEqual([
      "line 1 1",
      "slot 1 1",
      "line 2 1",
      "slot 2 1",
      "line 3 1",
      "line 3 1",
      "line 3 1",
    ]);
    expect(walk({ kind: "slot", row: 1, column: 2 }, "up", 4)).toEqual([
      "line 1 2",
      "slot 0 2",
      "line 0 2",
      "line 0 2",
    ]);
  });

  it("counts a tall widget once, and there is no line in it", () => {
    expect(walk({ kind: "slot", row: 0, column: 0 }, "down", 3)).toEqual(["line 1 0", "slot 1 0", "line 3 0"]);
    expect(walk({ kind: "slot", row: 2, column: 0 }, "up", 2)).toEqual(["line 1 0", "slot 0 0"]);
  });

  it("left and right goes to the next area, an empty slot being one of its own", () => {
    expect(walk({ kind: "slot", row: 0, column: 0 }, "right", 2)).toEqual(["slot 0 2", "slot 0 2"]);
    expect(walk({ kind: "slot", row: 2, column: 0 }, "right", 2)).toEqual(["slot 2 1", "slot 2 2"]);
    expect(walk({ kind: "slot", row: 1, column: 1 }, "left", 2)).toEqual(["slot 1 0", "slot 1 0"]);
    // Along a line past a widget that reaches over it.
    expect(walk({ kind: "row-line", line: 2, column: 1 }, "left", 1)).toEqual(["line 2 1"]);
  });

  it("begins at the page's start for a widget that is off the grid", () => {
    expect(stepped(TOKENS, { kind: "nowhere" }, "down")).toEqual({ kind: "row-line", line: 1, column: 0 });
    expect(toEnd(TOKENS, { kind: "nowhere" }, "last")).toEqual({ kind: "slot", row: 2, column: 0 });
    expect(toEnd(TOKENS, { kind: "row-line", line: 2, column: 2 }, "first")).toEqual({
      kind: "slot",
      row: 0,
      column: 2,
    });
  });
});

describe("a size", () => {
  it("grows and shrinks by one column or row, never below one", () => {
    const one = { r1: 0, c1: 0, r2: 0, c2: 0 };
    expect(sizedBy(TOKENS, one, "right")).toEqual({ ...one, c2: 1 });
    expect(sizedBy(TOKENS, one, "down")).toEqual({ ...one, r2: 1 });
    expect(sizedBy(TOKENS, one, "left")).toEqual(one);
    expect(sizedBy(TOKENS, one, "up")).toEqual(one);
  });

  it("grows the other way at the grid's end", () => {
    const last = { r1: 2, c1: 2, r2: 2, c2: 2 };
    expect(sizedBy(TOKENS, last, "right")).toEqual({ ...last, c1: 1 });
    expect(sizedBy(TOKENS, last, "down")).toEqual({ ...last, r1: 1 });
    const all = { r1: 0, c1: 0, r2: 2, c2: 2 };
    expect(sizedBy(TOKENS, all, "right")).toEqual(all);
  });
});

describe("an area that is drawn from a slot on", () => {
  it("regression: ends at the grid's end, and takes nothing behind the slot it began at", () => {
    const first = { r1: 1, c1: 1, r2: 1, c2: 1 };
    const wide = drawnBy(TOKENS, first, "right");
    expect(wide).toEqual({ ...first, c2: 2 });
    expect(drawnBy(TOKENS, { ...first, c2: 2 }, "right")).toBeUndefined();
    expect(drawnBy(TOKENS, { ...first, r2: 2 }, "down")).toBeUndefined();
    expect(drawnBy(TOKENS, { ...first, r2: 2 }, "up")).toEqual(first);
    expect([drawnBy(TOKENS, first, "left"), drawnBy(TOKENS, first, "up")]).toEqual([undefined, undefined]);
  });
});
