/** What the pointer means: the slot under it, the line between two rows, the tray, nothing — and how fast the page scrolls by itself. */
import { describe, expect, it } from "vitest";
import { tokensOf } from "../../areas";
import { nearest, scrollSpeed, slotAt, targetAt, type Measured, type Target } from "../aim";

const TOKENS = tokensOf(["a a b", "c d d", "e e e"]);

/** Three rows of 100 px and three columns of 200 px, 8 px between them; `down` is how far the page has scrolled. */
const screen = (
  down = 0,
  rows: readonly [number, number][] = [
    [100, 200],
    [208, 308],
    [316, 416],
  ],
): Measured => ({
  columns: [
    { start: 50, end: 250 },
    { start: 258, end: 458 },
    { start: 466, end: 666 },
  ],
  rows: rows.map(([start, end]) => ({ start: start - down, end: end - down })),
  grid: { left: 24, top: 76 - down, right: 666, bottom: 416 - down },
  tray: { left: 24, top: 600, right: 666, bottom: 640 },
  window: { left: 0, top: 0, right: 700, bottom: 700 },
});

const at = (y: number, options: { x?: number; aimed?: Target; finger?: boolean; measured?: Measured } = {}): Target =>
  targetAt(
    options.measured ?? screen(),
    { x: options.x ?? 100, y },
    {
      tokens: TOKENS,
      finger: options.finger ?? false,
      aimed: options.aimed,
    },
  );
const LINE_1: Target = { kind: "row-line", line: 1, column: 0 };

describe("what the pointer means", () => {
  it("is the slot under it, also in a gap between two columns", () => {
    expect(at(150)).toEqual({ kind: "slot", row: 0, column: 0 });
    expect(at(260, { x: 600 })).toEqual({ kind: "slot", row: 1, column: 2 });
    expect(at(260, { x: 253 })).toEqual({ kind: "slot", row: 1, column: 0 });
    expect(slotAt(screen(), { x: 463, y: 260 })).toEqual({ row: 1, column: 2 });
    expect(nearest([], 12)).toBe(0);
  });

  it("regression: is what is there now, not what was there when the drag began", () => {
    expect(at(150, { measured: screen(108) })).toEqual({ kind: "slot", row: 1, column: 0 });
    // Content came and made the first row 90 px higher.
    const grown = screen(0, [
      [100, 290],
      [298, 398],
      [406, 506],
    ]);
    expect(at(260, { measured: grown })).toEqual({ kind: "slot", row: 0, column: 0 });
  });

  it("is the line between two rows in the gap and 8 px above it, but only 3 px below: there is the next widget's bar", () => {
    expect([at(191), at(192), at(204), at(210), at(212)].map(({ kind }) => kind)).toEqual([
      "slot",
      "row-line",
      "row-line",
      "row-line",
      "slot",
    ]);
  });

  it("holds a line a little longer than it catches it", () => {
    expect(at(189, { aimed: LINE_1 }).kind).toBe("row-line");
    expect(at(187, { aimed: LINE_1 }).kind).toBe("slot");
    expect(at(212, { aimed: LINE_1 }).kind).toBe("row-line");
    expect(at(213, { aimed: LINE_1 }).kind).toBe("slot");
  });

  it("gives a finger 12 px on both sides", () => {
    expect([at(189, { finger: true }), at(219, { finger: true })].map(({ kind }) => kind)).toEqual([
      "row-line",
      "row-line",
    ]);
    expect([at(187, { finger: true }), at(221, { finger: true })].map(({ kind }) => kind)).toEqual(["slot", "slot"]);
  });

  it("leaves a low row three quarters of its height", () => {
    const low = screen(0, [
      [100, 200],
      [208, 220],
      [228, 328],
    ]);
    expect(at(212, { measured: low, finger: true }).kind).toBe("slot");
    expect(at(210, { measured: low, finger: true }).kind).toBe("row-line");
  });

  it("is no line inside a cell that reaches over it", () => {
    const measured = screen();
    const tokens = tokensOf(["a b b", "a c d", "e e e"]);
    const aim = (x: number) => targetAt(measured, { x, y: 204 }, { tokens, finger: false, aimed: undefined }).kind;
    expect([aim(100), aim(300)]).toEqual(["slot", "row-line"]);
  });

  it("is never a line between two columns: it lies beside every grip", () => {
    for (let x = 240; x < 270; x += 1) expect(at(150, { x }).kind).toBe("slot");
  });

  it("is the tray over the tray, and nothing further out than 24 px or outside the window", () => {
    expect(at(620)).toEqual({ kind: "tray" });
    expect(at(430)).toEqual({ kind: "row-line", line: 3, column: 0 });
    expect(at(450)).toEqual({ kind: "nowhere" });
    expect(at(150, { x: 24 })).toEqual({ kind: "nowhere" });
    expect(at(-5, { measured: screen(200) })).toEqual({ kind: "nowhere" });
  });
});

describe("the page that scrolls by itself", () => {
  const shown = { start: 0, end: 700 };

  it("moves only in a strip at the top and the bottom, faster further out", () => {
    expect(scrollSpeed(shown, 350)).toBe(0);
    expect(scrollSpeed(shown, 48)).toBe(0);
    expect(scrollSpeed(shown, 651)).toBe(0);
    expect(scrollSpeed(shown, 47)).toBeLessThan(0);
    expect(scrollSpeed(shown, 652)).toBeGreaterThan(0);
    expect(scrollSpeed(shown, 690)).toBeGreaterThan(scrollSpeed(shown, 660));
    expect(scrollSpeed(shown, 5000)).toBe(scrollSpeed(shown, 700));
  });
});
