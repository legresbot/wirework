/**
 * How a dialog is resized (doc/ADR/0033-page-structure-as-text.md, "Side by side"): the edge that is pulled follows,
 * the opposite one stays, and whatever is pulled how far, the dialog is inside the window and of a size to use.
 */
import { describe, expect, it } from "vitest";
import { EDGES, pulled, within, type Box } from "../use-resizable";

const room = { left: 0, top: 0, width: 1500, height: 1000 };
const box: Box = { left: 100, top: 80, width: 900, height: 700 };
const right = ({ left, width }: Box) => left + width;
const bottom = ({ top, height }: Box) => top + height;

describe("pulled — one edge or corner of a dialog", () => {
  it("pulls the corner both ways, and leaves the opposite one where it is", () => {
    expect(pulled(box, "se", { x: 120, y: -90 }, room)).toEqual({ left: 100, top: 80, width: 1020, height: 610 });
    expect(pulled(box, "nw", { x: 120, y: -40 }, room)).toEqual({ left: 220, top: 40, width: 780, height: 740 });
  });

  it("pulls an edge in its own direction only", () => {
    expect(pulled(box, "e", { x: 50, y: 50 }, room)).toEqual({ ...box, width: 950 });
    expect(pulled(box, "n", { x: 50, y: 50 }, room)).toEqual({ ...box, top: 130, height: 650 });
  });

  it("stays inside the window, however far it is pulled", () => {
    for (const edge of EDGES)
      for (const x of [-5000, 5000])
        for (const y of [-5000, 5000]) {
          const next = pulled(box, edge, { x, y }, room);
          expect(next.left).toBeGreaterThanOrEqual(0);
          expect(next.top).toBeGreaterThanOrEqual(0);
          expect(right(next)).toBeLessThanOrEqual(room.width);
          expect(bottom(next)).toBeLessThanOrEqual(room.height);
          expect(next.width).toBeGreaterThanOrEqual(480);
          expect(next.height).toBeGreaterThanOrEqual(320);
        }
  });

  it("stops at the smallest size without moving the other edge", () => {
    const next = pulled(box, "nw", { x: 5000, y: 5000 }, room);
    expect(next).toEqual({ left: right(box) - 480, top: bottom(box) - 320, width: 480, height: 320 });
  });

  it("gets smaller than that only in a window that has not the room", () => {
    const narrow = { ...room, width: 400, height: 300 };
    const next = pulled({ left: 8, top: 8, width: 384, height: 284 }, "se", { x: -200, y: -200 }, narrow);
    expect(next).toEqual({ left: 8, top: 8, width: 384, height: 284 });
  });
});

describe("within — the window has become smaller", () => {
  it("moves the dialog before it makes it smaller", () => {
    expect(within(box, { ...room, width: 950 })).toEqual({ ...box, left: 42 });
    expect(within(box, { ...room, width: 700, height: 500 })).toEqual({ left: 8, top: 8, width: 684, height: 484 });
  });

  it("keeps it in the part of the window that is seen", () => {
    expect(within(box, { left: 76, top: 20, width: 390, height: 844 })).toEqual({
      left: 84,
      top: 80,
      width: 374,
      height: 700,
    });
  });

  it("leaves a dialog alone that has the room", () => {
    expect(within(box, room)).toEqual(box);
  });
});
