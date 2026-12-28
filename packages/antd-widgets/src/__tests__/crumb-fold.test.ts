import { describe, expect, it } from "vitest";
import { foldedLine, type CrumbSize } from "../crumb-fold";

const crumb = (width: number, more: Partial<CrumbSize> = {}): CrumbSize => ({
  width,
  stays: false,
  least: width,
  ...more,
});
/** Home / Applications / Billing (a choice) / Runs / Run 123456 — each 100 wide, 10 between two of them: 540 in all. */
const line = [crumb(100), crumb(100), crumb(100, { stays: true }), crumb(100), crumb(100, { stays: true, least: 50 })];
const at = (room: number, crumbs = line) => foldedLine(crumbs, { room, separator: 10, fold: 20 });

describe("foldedLine", () => {
  it("folds nothing while everything fits, to the pixel", () => {
    expect(at(540)).toEqual({ folded: [], tight: false });
    expect(at(539).folded).toEqual([0]);
  });

  it("folds the outermost first, and only as many as it takes", () => {
    // One folded: its button of 20 instead of its 100.
    expect(at(460).folded).toEqual([0]);
    expect(at(459).folded).toEqual([0, 1]);
  });

  it("counts one button for crumbs folded side by side, and one more for those behind a choice", () => {
    // Home and Applications are one button, with one separator less.
    expect(at(350).folded).toEqual([0, 1]);
    expect(at(349).folded).toEqual([0, 1, 3]);
  });

  it("never folds a choice nor where one is, and says when even the last one cut to its least is too long", () => {
    expect(at(1).folded).toEqual([0, 1, 3]);
    // Button, choice, button, 50 of the last one, and three separators.
    expect(at(220).tight).toBe(false);
    expect(at(219).tight).toBe(true);
  });

  it("has nothing to say of an empty line", () => {
    expect(at(0, [])).toEqual({ folded: [], tight: false });
  });
});
