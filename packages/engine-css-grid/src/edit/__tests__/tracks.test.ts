/** A track's size: what kind it is, the same length in another unit, a share among others, and what pulling a line makes of it. */
import { describe, expect, it } from "vitest";
import {
  atLeast,
  canPullColumns,
  inUnit,
  kindOf,
  leastOf,
  pulledColumns,
  pulledRow,
  shareAmong,
  shareLike,
  trackParts,
} from "../tracks";

const UNITS = { rem: 16, whole: 1000 };

describe("a size", () => {
  it("splits into what a menu edits, and leaves what it does not", () => {
    expect(trackParts("12rem")).toEqual({ number: "12", unit: "rem" });
    expect(trackParts("auto")).toEqual({ keyword: "auto" });
    expect(trackParts("minmax(8rem, 1fr)")).toBeUndefined();
  });

  it("is flexible, fixed, as its content, at least so tall, or as it was written", () => {
    expect(
      ["1.5fr", "12rem", "40%", "auto", "max-content", "minmax(120px, auto)", "minmax(8rem, 1fr)", "20em"].map(kindOf),
    ).toEqual(["flexible", "fixed", "fixed", "content", "content", "least", "written", "written"]);
    expect(leastOf(atLeast(120))).toBe(120);
    expect(leastOf("minmax(8rem, auto)")).toBeUndefined();
  });

  it("regression: is the same length in another unit, never one pixel", () => {
    expect(inUnit(356.4, "px", UNITS)).toBe("356px");
    expect(inUnit(356, "rem", UNITS)).toBe("22.25rem");
    expect(inUnit(356, "%", UNITS)).toBe("35.6%");
    expect(inUnit(356, "%", { rem: 16, whole: 0 })).toBe("0%");
  });
});

describe("a share", () => {
  it("keeps a column about as wide as it is beside the flexible ones", () => {
    expect(shareLike(["200px", "1fr", "12rem"], [200, 400, 192], 0)).toBe("0.5fr");
    expect(shareLike(["200px", "2fr"], [200, 400], 0)).toBe("1fr");
    expect(shareLike(["auto", "12rem"], [300, 192], 0)).toBe("1fr");
    expect(shareLike(["auto", "1fr"], [20, 400], 0)).toBe("0.25fr");
    // A row's share below 1 would be lower than its content.
    expect(shareLike(["auto", "1fr"], [20, 400], 0, 1)).toBe("1fr");
  });

  it("says of how many parts it is one, and how it compares where the others are all alike", () => {
    expect(shareAmong(["2fr", "1fr", "12rem"], 0)).toEqual({ own: 2, sum: 3, others: [1], times: 2 });
    expect(shareAmong(["2fr", "1fr", "3fr"], 0)).toEqual({ own: 2, sum: 6, others: [1, 2], times: undefined });
    expect(shareAmong(["12rem", "1fr"], 0)).toBeUndefined();
  });
});

describe("the line between two columns, pulled", () => {
  it("shares two flexible columns anew in the smallest numbers, and touches no other's room", () => {
    const pulled = pulledColumns(["1fr", "1fr", "12rem"], [300, 300, 192], 1, -100, UNITS);
    expect(pulled?.sizes).toEqual(["1fr", "2fr", "12rem"]);
    expect(pulled?.pixels).toEqual([200, 400]);
    const three = pulledColumns(["1fr", "1fr", "1fr"], [300, 300, 300], 1, -100, UNITS);
    expect(three?.sizes).toEqual(["2fr", "4fr", "3fr"]);
  });

  it("changes a fixed one alone, in its own unit and in steps", () => {
    const pull = (sizes: string[], line: number, by: number) =>
      pulledColumns(sizes, [300, 192], line, by, UNITS)?.sizes;
    expect(pull(["1fr", "12rem"], 1, -9)).toEqual(["1fr", "12.5rem"]);
    expect(pull(["1fr", "192px"], 1, -9)).toEqual(["1fr", "200px"]);
    expect(pull(["300px", "192px"], 1, 17)).toEqual(["320px", "192px"]);
    expect(pull(["auto", "1fr"], 1, 0)).toEqual(["304px", "1fr"]);
  });

  it("makes no column narrower than 24 px", () => {
    expect(pulledColumns(["1fr", "12rem"], [300, 192], 1, 900, UNITS)?.sizes).toEqual(["1fr", "1.5rem"]);
    expect(pulledColumns(["1fr", "192px"], [300, 192], 1, -900, UNITS)?.sizes).toEqual(["1fr", "464px"]);
  });

  it("leaves what the text editor wrote", () => {
    expect(canPullColumns(["minmax(8rem, 1fr)", "1fr"], 1)).toBe(false);
    expect(pulledColumns(["minmax(8rem, 1fr)", "1fr"], [300, 300], 1, 50, UNITS)).toBeUndefined();
    expect(canPullColumns(["minmax(8rem, 1fr)", "12rem"], 1)).toBe(true);
    expect(pulledColumns(["minmax(8rem, 1fr)", "12rem"], [300, 192], 1, -8, UNITS)?.sizes).toEqual([
      "minmax(8rem, 1fr)",
      "12.5rem",
    ]);
  });
});

describe("the line below a row, pulled", () => {
  it("says at least so tall, never less than its content", () => {
    expect(pulledRow(123, 48)).toEqual({ size: "minmax(120px, auto)", pixels: 120 });
    expect(pulledRow(30, 48)).toEqual({ size: "auto", pixels: 48 });
  });
});
