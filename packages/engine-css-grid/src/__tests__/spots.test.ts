/** Where a new widget goes: where it was asked for, for as long as that is a place, and what a person is told about it. */
import { describe, expect, it } from "vitest";
import type { NewCellPlace } from "@wirework/schema";
import { cssGridEngine } from "../engine";
import { areaPlace, slotsPlace } from "../spots";
import { tokensOf } from "../areas";
import type { CssGridPage } from "../schema";

const cell = (id: string) => ({ id, widget: "w", model: `widgets.${id}`, template: "default" });
const page = (areas: string[], ids: string[], emptyAreas?: string[]): CssGridPage => ({
  engine: "css-grid",
  areas,
  cells: ids.map(cell),
  ...(emptyAreas === undefined ? {} : { emptyAreas }),
});
const added = (to: CssGridPage, place?: NewCellPlace, size?: "tall") =>
  cssGridEngine.appendCell(to, cell("new"), size, place);
/** Slots as somebody pointed at them on this page. */
const slots = (of: CssGridPage, r1: number, c1: number, r2 = r1, c2 = c1) =>
  slotsPlace(tokensOf(of.areas), { r1, c1, r2, c2 });

describe("a new widget asked for in an empty area", () => {
  const drawn = () => page(["a a a", "empty-1 empty-2 empty-3"], ["a"], ["empty-1", "empty-2", "empty-3"]);

  it("regression: goes into that one, not into the one drawn last", () => {
    const next = added(drawn(), areaPlace("empty-1"));
    expect(next.areas).toEqual(["a a a", "new empty-2 empty-3"]);
    expect(next.emptyAreas).toEqual(["empty-2", "empty-3"]);
    expect(cssGridEngine.spotFor?.(drawn(), areaPlace("empty-1"))).toBe("Empty area 1");
  });

  it("asked for nowhere, it goes into the one drawn last, and that is what is said", () => {
    expect(added(drawn()).areas).toEqual(["a a a", "empty-1 empty-2 new"]);
    expect(cssGridEngine.spotFor?.(drawn())).toBe("Empty area 3");
  });

  it("goes as if asked for nowhere once somebody else has filled the area, or taken it away", () => {
    const filled = page(["a a a", "b b empty-2"], ["a", "b"], ["empty-2"]);
    expect(added(filled, areaPlace("empty-1")).areas).toEqual(["a a a", "b b new"]);
    expect(cssGridEngine.spotFor?.(filled, areaPlace("empty-1"))).toBe("Empty area 2");
    const none = page(["a a a"], ["a"]);
    expect(added(none, areaPlace("empty-1")).areas).toEqual(["a a a", "new new new"]);
    expect(cssGridEngine.spotFor?.(none, areaPlace("empty-1"))).toBe("a new row at the end");
  });
});

describe("a new widget asked for in slots", () => {
  it("regression: fills the one slot that was pressed, and no row is added", () => {
    const before = page(["a a .", "b . ."], ["a", "b"]);
    const place = slots(before, 1, 1);
    expect(added(before, place).areas).toEqual(["a a .", "b new ."]);
    expect(cssGridEngine.spotFor?.(before, place)).toBe("row 2, column 2");
  });

  it("fills all that were asked for, whatever its size would be elsewhere", () => {
    const before = page(["a . .", ". . ."], ["a"]);
    const place = slots(before, 0, 1, 1, 2);
    expect(added(before, place, "tall").areas).toEqual(["a new new", ". new new"]);
    expect(cssGridEngine.spotFor?.(before, place)).toBe("rows 1 to 2, columns 2 to 3");
  });

  it("goes before an area drawn elsewhere, which stays", () => {
    const before = page(["a . empty-1"], ["a"], ["empty-1"]);
    const next = added(before, slots(before, 0, 1));
    expect(next.areas).toEqual(["a new empty-1"]);
    expect(next.emptyAreas).toEqual(["empty-1"]);
  });

  it("makes room only of those it was asked for over: nobody who came since gives way", () => {
    const before = page(["a . .", "a . ."], ["a"]);
    const place = slots(before, 0, 0, 0, 1);
    expect(added(before, place).areas).toEqual(["new new .", "a . ."]);
    const since = page(["a b .", "a b ."], ["a", "b"]);
    expect(added(since, place).areas).toEqual(["a b .", "a b .", "new new new"]);
    expect(cssGridEngine.spotFor?.(since, place)).toBe("a new row at the end");
  });

  it("is no place any more on a page that has become smaller", () => {
    const place = slots(page(["a . .", ". . ."], ["a"]), 1, 2);
    expect(added(page(["a ."], ["a"]), place).areas).toEqual(["a .", "new new"]);
  });
});

describe("regression: slots somebody asked for, on a page that has got or lost rows and columns since", () => {
  const before = page(["a b", ". c", "d ."], ["a", "b", "c", "d"]);
  /** The slot left of c. */
  const place = slots(before, 1, 0);
  it.each<[string, string[], string]>([
    ["a row above them", [". .", "a b", ". c", "d ."], "row 3, column 1"],
    ["a row below them", ["a b", ". c", ". .", "d ."], "row 2, column 1"],
    ["a column before them", [". a b", ". . c", ". d ."], "row 2, column 2"],
    ["a column after them", ["a b .", ". c .", "d . ."], "row 2, column 1"],
    ["a row above and a column before", [". . .", ". a b", ". . c", ". d ."], "row 3, column 2"],
    ["one row fewer above", [". c", "d ."], "row 1, column 1"],
    ["one row fewer below", ["a b", ". c"], "row 2, column 1"],
  ])("goes where they are now: %s", (_, areas, said) => {
    const since = page(
      areas,
      ["a", "b", "c", "d"].filter((id) => areas.join(" ").includes(id)),
    );
    expect(cssGridEngine.spotFor?.(since, place)).toBe(said);
    // Beside c, wherever that is.
    expect(added(since, place).areas.join("|")).toContain("new c");
  });

  it("stay where they are when the widget beside them is moved to another row: it takes no row along", () => {
    const place = slots(page(["a .", "b .", ". .", ". ."], ["a", "b"]), 1, 1);
    const since = page(["a .", ". .", ". .", "b ."], ["a", "b"]);
    expect(cssGridEngine.spotFor?.(since, place)).toBe("row 2, column 2");
    expect(added(since, place).areas).toEqual(["a .", ". new", ". .", "b ."]);
  });

  it("they are no place any more once their own row is gone, or nobody can say which it is", () => {
    for (const areas of [
      ["a b", "d ."],
      [". .", "b a", "d .", ". c"],
    ]) {
      const since = page(
        areas,
        ["a", "b", "c", "d"].filter((id) => areas.join(" ").includes(id)),
      );
      expect(cssGridEngine.spotFor?.(since, place)).toBe("a new row at the end");
    }
  });
});

describe("a place nobody of this engine has said", () => {
  it.each<[string, NewCellPlace]>([
    ["another engine's", { x: 1, y: 2 }],
    ["a widget's own area", { area: "a" }],
    ["slots counted wrongly", { slots: { r1: 0, c1: 1, r2: -1, c2: 1 }, areas: ["a ."] }],
    ["slots the wrong way round", { slots: { r1: 0, c1: 1, r2: 0, c2: 0 }, areas: ["a ."] }],
    ["slots of no picture", { slots: { r1: 0, c1: 1, r2: 0, c2: 1 } }],
    ["more than a place", { area: "empty-1", areas: ["x"] }],
  ])("is none: %s", (_, place) => {
    const before = page(["a ."], ["a"]);
    expect(added(before, place).areas).toEqual(["a .", "new new"]);
    expect(cssGridEngine.spotFor?.(before, place)).toBe("a new row at the end");
  });
});
