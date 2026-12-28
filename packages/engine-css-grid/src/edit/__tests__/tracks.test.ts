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
  pulledSide,
  shareAmong,
  shareLike,
  trackParts,
  type RowsLaid,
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
    const three = pulledColumns(["1fr", "1fr", "1fr"], [300, 300, 300], 1, -100, UNITS);
    expect(three?.sizes).toEqual(["2fr", "4fr", "3fr"]);
  });

  it("changes a fixed one alone, in its own unit and in steps", () => {
    const pull = (sizes: string[], line: number, by: number) =>
      pulledColumns(sizes, [300, 192], line, by, UNITS)?.sizes;
    expect(pull(["1fr", "12rem"], 1, -9)).toEqual(["1fr", "12.5rem"]);
    expect(pull(["1fr", "192px"], 1, -9)).toEqual(["1fr", "200px"]);
    expect(pull(["300px", "192px"], 1, 17)).toEqual(["320px", "192px"]);
    expect(pull(["auto", "1fr"], 1, 3)).toEqual(["304px", "1fr"]);
  });

  it("regression: leaves the share of a third as it is, with decimals where it may not be written anew", () => {
    const pull = (third: string) => pulledColumns(["1fr", "1fr", third], [300, 300, 300], 1, -100, UNITS);
    expect(pull("minmax(0, 1fr)")).toMatchObject({ sizes: ["0.67fr", "1.33fr", "minmax(0, 1fr)"], shares: [1, 2] });
    expect(pull("minmax(8rem, 0.5fr)")?.sizes).toEqual(["0.67fr", "1.33fr", "minmax(8rem, 0.5fr)"]);
    // There are no small whole numbers for these three.
    expect(pull("1.37fr")?.sizes).toEqual(["0.67fr", "1.33fr", "1.37fr"]);
    expect(pull("fit-content(200px)")?.sizes).toEqual(["1fr", "2fr", "fit-content(200px)"]);
  });

  it("regression: keeps shares below 1 in all: larger ones would take the room they leave free", () => {
    expect(pulledColumns(["0.25fr", "0.25fr"], [200, 200], 1, -70, UNITS)?.sizes).toEqual(["0.17fr", "0.33fr"]);
    expect(pulledColumns(["0.5fr", "0.5fr"], [300, 300], 1, -100, UNITS)?.sizes).toEqual(["1fr", "2fr"]);
  });

  it("regression: writes nothing where nothing changes: back at its start, or less than half a step away", () => {
    const pull = (sizes: string[], by: number) => pulledColumns(sizes, [210, 210], 1, by, UNITS)?.sizes;
    for (const sizes of [
      ["0.5fr", "0.5fr"],
      ["4fr", "4fr"],
      ["210px", "1fr"],
      ["1fr", "210px"],
      ["auto", "1fr"],
      ["210px", "210px"],
    ]) {
      for (const by of [0, 1, -1]) expect(pull(sizes, by), `${sizes.join(" ")} by ${by}`).toEqual(sizes);
    }
    expect(pulledColumns(["0.5fr", "0.5fr"], [300, 300], 1, 20, UNITS)?.sizes).toEqual(["0.5fr", "0.5fr"]);
  });

  it("regression: leaves two that are too narrow already", () => {
    expect(pulledColumns(["1fr", "1fr", "900px"], [10, 10, 900], 1, 90, UNITS)?.sizes).toEqual(["1fr", "1fr", "900px"]);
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

describe("the right side of a widget, pulled", () => {
  const pull = (columns: string[], first: number, last: number, by: number) =>
    pulledSide(columns, [300, 300, 192], { first, last }, by, UNITS);

  it("is the line at the right of its last column", () => {
    expect(pull(["1fr", "1fr", "12rem"], 0, 0, -100)).toMatchObject({ sizes: ["1fr", "2fr", "12rem"] });
    expect(pull(["1fr", "1fr", "12rem"], 0, 1, -9)).toMatchObject({ sizes: ["1fr", "1fr", "12.5rem"], changed: 2 });
  });

  it("at the grid's own edge changes the last column's size where the grid is no wider than its columns", () => {
    expect(pull(["300px", "300px", "12rem"], 2, 2, 40)).toMatchObject({ sizes: ["300px", "300px", "14.5rem"] });
    expect(pull(["300px", "300px", "192px"], 0, 2, -40)).toMatchObject({ sizes: ["300px", "300px", "152px"] });
    expect(pull(["30%", "30%", "20%"], 2, 2, 60)).toMatchObject({ sizes: ["30%", "30%", "25%"] });
    expect(pull(["300px", "300px", "auto"], 2, 2, -40)).toMatchObject({ sizes: ["300px", "300px", "152px"] });
    expect(pull(["300px", "300px", "192px"], 2, 2, -900)).toMatchObject({ sizes: ["300px", "300px", "24px"] });
  });

  it("stays where the grid is as wide as its place, and says where the width is set", () => {
    expect(pull(["1fr", "1fr", "12rem"], 2, 2, 40)).toBe("left");
    expect(pull(["auto", "300px", "12rem"], 2, 2, 40)).toBe("left");
    expect(pull(["300px", "minmax(8rem, 1fr)", "12rem"], 2, 2, 40)).toBe("left");
    expect(pull(["1fr", "1fr", "12rem"], 0, 2, 40)).toBe("whole");
    // As wide as its content at most: that one takes no room.
    expect(pull(["max-content", "minmax(auto, 200px)", "12rem"], 2, 2, 40)).toMatchObject({ changed: 2 });
  });

  it("leaves what the text editor wrote", () => {
    expect(pull(["1fr", "minmax(8rem, 1fr)", "12rem"], 0, 0, 40)).toBe("written");
    expect(pull(["1fr", "minmax(8rem, 1fr)", "12rem"], 0, 1, 40)).toBe("written");
    expect(pull(["1fr", "1fr", "minmax(8rem, 1fr)"], 2, 2, 40)).toBe("written");
    expect(pull(["300px", "minmax(8rem, 1fr)", "1fr"], 2, 2, 40)).toBe("written");
  });
});

/** A share, also one with a height it has at least: `minmax(50px, 1fr)`. */
const flexOf = (size: string): { share: number; base: number } | undefined => {
  const [, base = "0", number] = /^(?:minmax\((\d+)(?:px)?, )?([\d.]+)fr\)?$/.exec(size) ?? [];
  return number === undefined ? undefined : { share: Number(number), base: Number(base) };
};
/** What a browser makes of rows with so much in them: the flexible ones in step with the fullest, every other one for itself. */
const laidWith =
  (contents: readonly number[], bar = 0): RowsLaid =>
  (rows) => {
    const own = (at: number) => (contents[at] ?? 0) + bar;
    const one = Math.max(
      ...rows.map((size, at) => {
        const { share = 1, base = 0 } = flexOf(size) ?? {};
        return flexOf(size) === undefined ? 0 : Math.max(own(at), base) / Math.max(1, share);
      }),
    );
    return rows.map((size, at) => {
      const flex = flexOf(size);
      if (flex !== undefined) return Math.max(flex.base, flex.share * one);
      const [, number, unit] = /^([\d.]+)(px|rem)$/.exec(size) ?? [];
      if (number !== undefined) return Number(number) * (unit === "rem" ? UNITS.rem : 1);
      return Math.max(leastOf(size) ?? 0, own(at));
    });
  };

describe("the line below a row, pulled", () => {
  const pull = (rows: string[], index: number, height: number, contents: number[]) =>
    pulledRow(rows, index, height, { laid: laidWith(contents, 24), read: laidWith(contents), units: UNITS });

  it("says at least so tall where the content decided, never less than its content", () => {
    expect(pull(["auto", "auto"], 0, 123, [24, 24])).toMatchObject({ sizes: ["minmax(120px, auto)", "auto"] });
    expect(pull(["minmax(120px, auto)", "auto"], 0, 30, [24, 24])).toMatchObject({ sizes: ["auto", "auto"] });
  });

  it("keeps a fixed one fixed, in its own unit and in steps", () => {
    expect(pull(["120px", "auto"], 0, 203, [40, 40])?.sizes).toEqual(["200px", "auto"]);
    expect(pull(["6rem", "1fr"], 0, 203, [40, 40])?.sizes).toEqual(["12.5rem", "1fr"]);
    // A percentage of a height that follows from the rows themselves gets pixels.
    expect(pull(["40%", "auto"], 0, 203, [40, 40])?.sizes).toEqual(["200px", "auto"]);
  });

  it("makes a fixed one no lower than its content is to a reader: that would run over the row below", () => {
    expect(pull(["200px", "auto"], 0, 30, [90, 40])).toMatchObject({ sizes: ["96px", "auto"], isLeast: true });
    expect(pull(["200px", "auto"], 0, 97, [90, 40])).toMatchObject({ sizes: ["96px", "auto"], isLeast: false });
    // Typed lower, it can be pulled taller from where it is, but no lower still.
    expect(pull(["40px", "auto"], 0, 58, [90, 40])?.sizes).toEqual(["56px", "auto"]);
    expect(pull(["40px", "auto"], 0, 9, [90, 40])).toMatchObject({ sizes: ["40px", "auto"], isLeast: false });
  });

  it("keeps a flexible one flexible: its share is what makes it so tall beside the others", () => {
    // 40 px in each, and 24 for its bar: one share is 64 px.
    expect(pull(["1fr", "1fr"], 0, 160, [40, 40])?.sizes).toEqual(["2.5fr", "1fr"]);
    expect(pull(["1fr", "auto", "2fr"], 0, 160, [16, 40, 176])?.sizes).toEqual(["1.6fr", "auto", "2fr"]);
    expect(pull(["10fr", "10fr"], 0, 128, [40, 40])?.sizes).toEqual(["2fr", "1fr"]);
  });

  it("writes no share below 1 — lower than its content, one day —, but larger ones for the others", () => {
    expect(pull(["1fr", "1fr"], 0, 100, [16, 176])?.sizes).toEqual(["1fr", "2fr"]);
    // 7 and 120 would be the whole numbers: nobody reads those.
    expect(pull(["1fr", "auto", "12fr"], 0, 72, [0, 40, 1176])?.sizes).toEqual(["1fr", "auto", "17.14fr"]);
  });

  it("makes a flexible one no lower than its content, and the others no taller for it", () => {
    expect(pull(["1fr", "1fr"], 0, 10, [16, 176])).toMatchObject({ sizes: ["1fr", "5fr"], isLeast: true });
    expect(pull(["1fr", "1fr"], 1, 10, [16, 176])).toMatchObject({ sizes: ["1fr", "1fr"], isLeast: true });
    // The fullest gets taller only once the others follow it no longer.
    expect(pull(["1fr", "1fr"], 1, 240, [16, 176])?.sizes).toEqual(["1fr", "6fr"]);
  });

  it("gives the only flexible one a height it has at least: there is none to be in step with", () => {
    expect(pull(["1fr", "auto"], 0, 160, [40, 40])).toMatchObject({
      sizes: ["minmax(160px, auto)", "auto"],
      wasAlone: true,
    });
    expect(pull(["1fr", "auto"], 0, 30, [40, 40])).toMatchObject({ sizes: ["1fr", "auto"], wasAlone: false });
    expect(pull(["1fr", "0fr"], 0, 160, [40, 40])?.wasAlone).toBe(true);
  });

  it("regression: the same beside others with nothing in them: what the bars give those is no reader's", () => {
    expect(pull(["1fr", "1fr"], 0, 160, [40, 0])).toMatchObject({
      sizes: ["minmax(160px, auto)", "1fr"],
      wasAlone: false,
      areEmpty: true,
    });
    expect(pull(["2fr", "minmax(0, 1fr)"], 0, 160, [40, 0])?.areEmpty).toBe(true);
    expect(pull(["1fr", "1fr"], 0, 30, [40, 0])).toMatchObject({ sizes: ["1fr", "1fr"], isLeast: true });
    // 50 px high without anything in it: that is one to be in step with.
    expect(pull(["1fr", "minmax(50px, 1fr)"], 0, 160, [40, 0])?.sizes).toEqual(["3.2fr", "minmax(50px, 1fr)"]);
  });

  it("regression: leaves the others' shares alone where the text editor wrote one, or one is below 1", () => {
    // The fullest is 200 px a share; 100 px would be half of one.
    expect(pull(["1fr", "minmax(50px, 1fr)", "2fr"], 0, 100, [16, 176, 40])).toMatchObject({
      sizes: ["1fr", "minmax(50px, 1fr)", "2fr"],
      isLeast: false,
      isOneShare: true,
    });
    expect(pull(["3fr", "minmax(50px, 1fr)", "2fr"], 0, 100, [16, 176, 40])).toMatchObject({
      sizes: ["1fr", "minmax(50px, 1fr)", "2fr"],
      isOneShare: true,
    });
    expect(pull(["2fr", "0.5fr", "2fr"], 0, 100, [16, 176, 40])?.sizes).toEqual(["1fr", "0.5fr", "2fr"]);
    expect(pull(["1fr", "minmax(50px, 1fr)", "2fr"], 0, 320, [16, 176, 40])?.sizes).toEqual([
      "1.6fr",
      "minmax(50px, 1fr)",
      "2fr",
    ]);
  });

  it("regression: writes nothing where nothing changes: back at its start, or less than half a step away", () => {
    for (const [size, height] of [
      ["100px", 100],
      ["6.3rem", 100.8],
      ["minmax(100px, auto)", 100],
      ["auto", 64],
      ["1fr", 64],
    ] as const) {
      for (const by of [0, 1, -1]) {
        expect(pull([size, "1fr"], 0, height + by, [40, 40])?.sizes, `${size} by ${by}`).toEqual([size, "1fr"]);
      }
    }
    // A row that is higher by its content than it has to be stays as it is written.
    expect(pull(["minmax(20px, auto)", "auto"], 0, 9, [40, 40])).toMatchObject({
      sizes: ["minmax(20px, auto)", "auto"],
      isLeast: true,
    });
  });

  it("regression: stays where a height it has at least would make it another: a widget reaches over it and the next", () => {
    const laid: RowsLaid = (rows) => rows.map((size) => (leastOf(size) ?? 0) + 24);
    const pulled = (height: number) =>
      pulledRow(["minmax(160px, auto)", "auto"], 0, height, { laid, read: laid, units: UNITS })?.sizes[0];
    // It is 184 px high: 192 px at least would be 216.
    expect(pulled(190)).toBe("minmax(160px, auto)");
    expect(pulled(208)).toBe("minmax(208px, auto)");
  });

  it("regression: makes no row taller that is pulled shorter: its content is just below it, and no step between them", () => {
    expect(pull(["140px", "auto"], 0, 120, [139, 40])?.sizes).toEqual(["140px", "auto"]);
    expect(pull(["70px", "auto"], 0, 60, [90, 40])?.sizes).toEqual(["70px", "auto"]);
    expect(pull(["70px", "auto"], 0, 80, [90, 40])?.sizes).toEqual(["80px", "auto"]);
    // Lower than its content, for half a share of it.
    expect(pull(["0.5fr", "1fr"], 0, 20, [40, 40])?.sizes).toEqual(["0.5fr", "1fr"]);
  });

  it("leaves what the text editor wrote", () => {
    expect(pull(["minmax(8rem, auto)", "auto"], 0, 300, [40, 40])).toBeUndefined();
  });
});
