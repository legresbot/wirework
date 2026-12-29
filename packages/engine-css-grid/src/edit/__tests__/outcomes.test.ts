/** What a gesture says before it happens: the sentence, the marks on everybody it touches, and the picture it leaves. */
import { describe, expect, it } from "vitest";
import { tokensOf } from "../../areas";
import {
  columnLineOutcome,
  cornerOutcome,
  drawOutcome,
  heardOf,
  moveOutcome,
  resizeOutcome,
  rowLineOutcome,
  type Grid,
  type HeldSizes,
  type Outcome,
} from "../outcomes";
import { leastOf, shareOf } from "../tracks";

const NAMES: Record<string, string> = { t: "Title", s: "Status", b: "Back", r: "Run", "empty-1": "Empty area 1" };

const grid = (areas: string[], sizes: Record<string, { rows: number; columns: number }> = {}): Grid => ({
  tokens: tokensOf(areas),
  nameOf: (id) => NAMES[id] ?? id,
  isEmptyArea: (id) => id.startsWith("empty-"),
  sizeOff: (id) => sizes[id],
});
const said = ({ title, sentence, marks }: Outcome) => [
  `${title}: ${sentence}`,
  ...marks.flatMap((mark) =>
    mark.kind === "pull" || mark.kind === "box"
      ? []
      : [[mark.kind, "who" in mark ? mark.who : undefined, mark.text].filter(Boolean).join(" ")],
  ),
];
const PAGE = ["t t s", "r r r", "b . empty-1"];

describe("a move says what will happen", () => {
  it("onto a widget: they swap, and trade sizes where those differ", () => {
    const swap = moveOutcome(grid(PAGE), "s", { kind: "slot", row: 1, column: 0 });
    expect(said(swap)).toEqual([
      "Status: swaps places and sizes with Run",
      "here Status comes here",
      "there Run goes here",
    ]);
    expect(swap.next?.tokens).toEqual(tokensOf(["t t r", "s s s", "b . empty-1"]));
    expect(swap.done).toBe("Status and Run have changed places.");
    expect(moveOutcome(grid(PAGE), "s", { kind: "slot", row: 2, column: 0 }).sentence).toBe("swaps places with Back");
  });

  it("onto a line: a row of its own, the row it leaves goes along, and whoever grows is named", () => {
    const row = moveOutcome(grid(["t s", "t b", "r r"]), "r", { kind: "row-line", line: 1, column: 1 });
    expect(said(row)).toEqual([
      "Run: gets a row of its own between rows 1 and 2",
      "line New row here",
      "gone This row goes with it",
      "more Title gets taller",
    ]);
    expect(row.next?.tokens).toEqual(tokensOf(["t s", "t r", "t b"]));
  });

  it("onto an empty slot: what it loses of its size there", () => {
    expect(moveOutcome(grid(PAGE), "t", { kind: "slot", row: 2, column: 1 }).sentence).toBe(
      "goes to row 3, column 2, 1 column wide",
    );
    expect(moveOutcome(grid(PAGE), "s", { kind: "slot", row: 2, column: 1 }).sentence).toBe("goes to row 3, column 2");
  });

  it("into an empty area, off the grid, nowhere", () => {
    const into = moveOutcome(grid(PAGE), "b", { kind: "slot", row: 2, column: 2 });
    expect(into.sentence).toBe("goes into Empty area 1");
    expect(into.next?.tokens).toEqual(tokensOf(["t t s", "r r r", ". . b"]));
    const off = moveOutcome(grid(PAGE), "b", { kind: "tray" });
    expect([off.sentence, off.tray, off.done]).toEqual(["goes off the grid", true, "Back is off the grid."]);
    expect(moveOutcome(grid(PAGE), "empty-1", { kind: "tray" }).sentence).toBe("goes away");
    const nothing = moveOutcome(grid(PAGE), "b", { kind: "nowhere" });
    expect([nothing.sentence, nothing.next, nothing.marks]).toEqual(["Let go here: nothing changes", undefined, []]);
  });

  it("says that nothing changes where nothing does, so that no change is reported", () => {
    for (const target of [
      { kind: "slot", row: 1, column: 1 },
      { kind: "row-line", line: 1, column: 0 },
      { kind: "row-line", line: 2, column: 0 },
    ] as const) {
      expect(moveOutcome(grid(PAGE), "r", target)).toMatchObject({
        sentence: "stays where it is",
        next: undefined,
        marks: [],
      });
    }
  });

  it("from the tray: the place of a widget, or a slot with the size it had before", () => {
    const G = grid(["t t", ". ."], { b: { rows: 1, columns: 2 } });
    const taken = moveOutcome(G, "b", { kind: "slot", row: 0, column: 0 });
    expect(said(taken)).toEqual(["Back: takes the place of Title", "here", "out Title goes off the grid"]);
    const free = moveOutcome(G, "b", { kind: "slot", row: 1, column: 0 });
    expect([free.sentence, free.next?.tokens]).toEqual(["goes to row 2, column 1", tokensOf(["t t", "b b"])]);
    expect(moveOutcome(G, "b", { kind: "tray" }).sentence).toBe("stays off the grid");
  });
});

describe("a pulled edge says who gives way", () => {
  it("regression: names the neighbour that only gets narrower, not only the one that loses its slot", () => {
    const pulled = resizeOutcome(grid(["t s", "b .", "r r"]), "t", { r1: 0, c1: 0, r2: 2, c2: 0 });
    expect(said(pulled)).toEqual([
      "Title: 1 column wide, 3 rows tall",
      "here",
      "out Back goes off the grid",
      "less Run gets narrower",
    ]);
    // What is LEFT of it is outlined.
    expect(pulled.marks.at(-1)).toMatchObject({ span: { r1: 2, c1: 1, r2: 2, c2: 1 } });
  });

  it("regression: says it aloud, too, before and after: an outline is nothing to whoever hears the page", () => {
    const pulled = resizeOutcome(grid(["t s", "b .", "r r"]), "t", { r1: 0, c1: 0, r2: 2, c2: 0 });
    expect(heardOf(pulled)).toBe("Title 1 column wide, 3 rows tall. Back goes off the grid. Run gets narrower.");
    expect(pulled.done).toBe("Title: rows 1 to 3, column 1. Back is off the grid. Run is narrower.");
    const row = moveOutcome(grid(["t s", "t b", "r r"]), "r", { kind: "row-line", line: 1, column: 1 });
    expect(heardOf(row)).toBe("Run gets a row of its own between rows 1 and 2. Row 3 goes with it. Title gets taller.");
    expect(row.done).toBe("Run: row 2, column 2. The row it left is gone. Title is taller.");
    const taken = moveOutcome(grid(["t t", ". ."]), "b", { kind: "slot", row: 0, column: 0 });
    expect(heardOf(taken)).toBe("Back takes the place of Title. Title goes off the grid.");
    expect(taken.done).toBe("Back: row 1, columns 1 to 2. Title is off the grid.");
    // Whom the sentence names already is not named again, and an area that is filled has not gone away.
    const swap = moveOutcome(grid(PAGE), "s", { kind: "slot", row: 1, column: 0 });
    expect([heardOf(swap), swap.done]).toEqual([
      "Status swaps places and sizes with Run",
      "Status and Run have changed places.",
    ]);
    const into = moveOutcome(grid(PAGE), "b", { kind: "slot", row: 2, column: 2 });
    expect([heardOf(into), into.done]).toEqual(["Back goes into Empty area 1", "Back: row 3, column 3."]);
  });

  it("an area drawn does the same, and an empty one in its way goes", () => {
    const drawn = drawOutcome(grid(PAGE), "empty-2", { r1: 1, c1: 2, r2: 2, c2: 2 });
    expect(said(drawn)).toEqual([
      "New area: 1 column wide, 2 rows tall",
      "here New area",
      "less Run gets narrower",
      "out Empty area 1 goes away",
    ]);
    // regression: "Empty area 2", though the page does not have it yet: "empty-2" is nobody's word for it.
    expect(drawn.done).toBe("Empty area 2: rows 2 to 3, column 3. Run is narrower. Empty area 1 is gone.");
  });
});

/** A page with 672 px for its columns, which the flexible ones share, and every row 48 px high, whatever it is to be: a fixed one alone is not. */
const held = (columns: string[], rows: string[]): HeldSizes => {
  const share = (size: string) => Number(/([\d.]+)fr/.exec(size)?.[1] ?? 0);
  const fixed = (size: string) => (share(size) > 0 ? 0 : parseFloat(size) * (size.endsWith("rem") ? 16 : 1));
  const all = (sizes: readonly string[], of: (size: string) => number) =>
    sizes.reduce((sum, size) => sum + of(size), 0);
  const lay: HeldSizes["lay"] = (sizes) => ({
    columns: sizes.columns.map(
      (size) =>
        fixed(size) + (share(size) * (672 - all(sizes.columns, fixed))) / Math.max(1, all(sizes.columns, share)),
    ),
    rows: sizes.rows.map((size) => (/^\d+px$/.test(size) ? parseFloat(size) : Math.max(48, leastOf(size) ?? 0))),
  });
  return { columns, rows, lay, pixels: lay({ columns, rows }), units: { rem: 16, whole: 700 }, gap: 8 };
};

describe("a pulled line says what becomes of the sizes", () => {
  it("two flexible columns in their proportion, a fixed one as it is saved and in pixels", () => {
    const columns = held(["1fr", "1fr", "12rem"], ["auto"]);
    const pulled = columnLineOutcome(columns, 1, -80, 0);
    expect([pulled.title, pulled.sentence]).toEqual([
      "Column 1 : Column 2 = 1 : 2",
      "160 px and 320 px, both flexible",
    ]);
    expect(pulled.sized).toEqual({ column: { sizes: ["1fr", "2fr", "12rem"], pixels: [160, 320, 192] } });
    expect(pulled.marks).toEqual([{ kind: "pull", axis: "column", at: 164 }]);
    const fixed = columnLineOutcome(columns, 2, -8, 248);
    expect([fixed.title, fixed.sentence, fixed.sized?.column?.sizes]).toEqual([
      "Column 3, fixed",
      "12.5rem, 200 px",
      ["1fr", "1fr", "12.5rem"],
    ]);
  });

  it("regression: as wide as the page makes them, also beside a share the text editor wrote", () => {
    const pulled = columnLineOutcome(held(["1fr", "1fr", "minmax(0, 1fr)"], ["auto"]), 1, 75, 0);
    expect([pulled.title, pulled.sentence]).toEqual([
      "Column 1 : Column 2 = 2 : 1",
      "298 px and 150 px, both flexible",
    ]);
    expect(pulled.sized?.column?.sizes).toEqual(["1.33fr", "0.67fr", "minmax(0, 1fr)"]);
    // With a flexible one further left everything moves: the line is where it will be, not where the pointer has it.
    const moved = columnLineOutcome(held(["1fr", "240px", "12rem"], ["auto"]), 2, 40, 248);
    expect(moved.sentence).toBe("280 px");
    expect(moved.marks).toEqual([{ kind: "pull", axis: "column", at: 200 + 8 + 280 + 4 }]);
  });

  it("regression: nothing where a line is back at its start", () => {
    const sizes = held(["200px", "1fr", "12rem"], ["100px", "auto"]);
    expect(columnLineOutcome(sizes, 1, 0, 0)).toMatchObject({ sentence: "200 px", sized: undefined });
    expect(rowLineOutcome(sizes, 0, 100, 0)).toMatchObject({ sentence: "100 px", sized: undefined });
  });

  it("a row at least so tall, and nothing is reported where nothing changes", () => {
    const rows = held(["1fr"], ["auto", "auto"]);
    expect(rowLineOutcome(rows, 0, 118, 0)).toMatchObject({
      title: "Row 1",
      sentence: "at least 120 px",
      marks: [{ kind: "pull", axis: "row", at: 124 }],
      sized: { row: { sizes: ["minmax(120px, auto)", "auto"], pixels: [120, 48] } },
    });
    expect(rowLineOutcome(rows, 0, 50, 0)).toMatchObject({ sentence: "as tall as its content", sized: undefined });
  });

  it("a fixed row in pixels, and that it gets no lower than its content", () => {
    const rows = held(["1fr"], ["120px", "auto"]);
    expect(rowLineOutcome(rows, 0, 203, 0)).toMatchObject({ title: "Row 1, fixed", sentence: "200 px" });
    expect(rowLineOutcome(rows, 0, 9, 0).sentence).toBe("48 px, no lower than its content");
  });

  it("regression: why a fixed row that is lower than its content already gets no lower, at its line and at a corner", () => {
    const rows = held(["1fr"], ["20px", "auto"]);
    expect(rowLineOutcome(rows, 0, 8, 0)).toMatchObject({
      sentence: "20 px, already lower than its content",
      sized: undefined,
    });
    expect(cornerOutcome(grid(["t", "r"]), "t", rows, { x: 0, y: -12 }, { x: 32, y: 40 })).toMatchObject({
      sentence: "Row 1: 20 px tall, already lower than its content",
      sized: undefined,
    });
    // Taller there is nothing to explain, and nothing at its start.
    expect(rowLineOutcome(rows, 0, 33, 0).sentence).toBe("32 px");
    expect(rowLineOutcome(rows, 0, 20, 0).sentence).toBe("20 px");
  });

  it("a flexible row with its share and its height without the bars, and which other rows follow it", () => {
    // Two rows in step: whatever the first one's share is, one share is 60 px here and 36 to a reader.
    const shares = (rows: readonly string[]) => rows.map((size) => shareOf(size) ?? 1);
    const rows: HeldSizes = {
      ...held(["1fr"], ["1fr", "1fr", "auto"]),
      lay: ({ columns, rows: sizes }, as) => ({
        columns: columns.map(() => 240),
        rows: shares(sizes).map((share, at) => (at === 2 ? 48 : share * (as === "read" ? 36 : 60))),
      }),
    };
    expect(rowLineOutcome(rows, 0, 150, 0)).toMatchObject({
      title: "Row 1, flexible",
      sentence: "2.5 fr, 90 px without the bars",
      sized: { row: { sizes: ["2.5fr", "1fr", "auto"] } },
    });
    expect(rowLineOutcome(rows, 0, 90, 0).sentence).toBe("1.5 fr, 54 px without the bars");
  });
});

describe("a pulled corner says how wide and how tall its widget gets", () => {
  const ORIGIN = { x: 32, y: 40 };
  const COLUMNS = ["1fr", "1fr", "12rem"];
  const pull = (id: string, columns: string[], rows: string[], x: number, y: number) =>
    cornerOutcome(grid(["t s b", "r r b"]), id, held(columns, rows), { x, y }, ORIGIN);

  it("both in one: the sizes, the widget's new box and the two lines that move", () => {
    const pulled = pull("r", ["240px", "240px", "12rem"], ["auto", "auto"], 41, 70);
    expect([pulled.title, pulled.sentence]).toEqual(["Run", "Column 2: 280 px wide\nRow 2: at least 120 px tall"]);
    expect(pulled.sized).toEqual({
      column: { sizes: ["240px", "280px", "12rem"], pixels: [240, 280, 192] },
      row: { sizes: ["auto", "minmax(120px, auto)"], pixels: [48, 120] },
    });
    // Over two columns and the gap between them, from the second row on.
    expect(pulled.marks).toEqual([
      { kind: "box", cell: "r", left: 32, top: 96, width: 528, height: 120 },
      { kind: "pull", axis: "column", at: 564 },
      { kind: "pull", axis: "row", at: 220 },
    ]);
    expect(pulled.done).toBe("Run. Column 2: 280 px wide. Row 2: at least 120 px tall.");
  });

  it("only the axis that really moved: a hand that goes down strays sideways", () => {
    const down = pull("t", ["2fr", "5fr", "12rem"], ["auto", "auto"], 7, 70);
    expect(down.sentence).toBe("Row 1: at least 120 px tall");
    expect(Object.keys(down.sized ?? {})).toEqual(["row"]);
    const sideways = pull("t", COLUMNS, ["100px", "auto"], -80, -7);
    expect(sideways.sentence).toBe("Column 1: 1 fr, 160 px wide");
    expect(sideways.sized).toMatchObject({ column: { sizes: ["1fr", "2fr", "12rem"] } });
    expect(Object.keys(sideways.sized ?? {})).toEqual(["column"]);
    expect(pull("t", COLUMNS, ["100px", "auto"], 7, 7).sized).toBeUndefined();
  });

  it("whose size it is that changes beside a flexible column", () => {
    expect(pull("r", COLUMNS, ["auto", "auto"], -8, 0).sentence).toBe(
      "Column 2: 1 fr, 236 px wide; column 3: 12.5rem, 200 px",
    );
  });

  it("where the width is set, for a widget at the grid's own edge", () => {
    const last = pull("b", COLUMNS, ["auto", "auto"], -60, 70);
    expect(last.sentence).toBe("Width: pull the line on its left\nRow 2: at least 120 px tall");
    expect(Object.keys(last.sized ?? {})).toEqual(["row"]);
    expect(pull("b", COLUMNS, ["auto", "auto"], -60, 0).sized).toBeUndefined();
    expect(pull("b", ["240px", "240px", "12rem"], ["auto", "auto"], 40, 0).sentence).toBe(
      "Column 3: 14.5rem, 232 px wide",
    );
  });

  it("the height of the row beside the new width: a narrower widget needs a higher one", () => {
    const sizes = held(["240px", "240px", "12rem"], ["auto", "auto"]);
    // What is in the first row wraps: half as wide it is twice as high.
    const wrapping: HeldSizes = {
      ...sizes,
      lay: (wanted, as) => {
        const { columns, rows } = sizes.lay(wanted, as);
        return {
          columns,
          rows: rows.map((row, at) => (at === 0 ? Math.max(row, (48 * 240) / (columns[0] ?? 1)) : row)),
        };
      },
    };
    const both = cornerOutcome(grid(["t s b", "r r b"]), "t", wrapping, { x: -120, y: 40 }, ORIGIN);
    expect(both.sentence).toBe("Column 1: 120 px wide\nRow 1: as tall as its content");
    expect(both.marks[0]).toMatchObject({ kind: "box", width: 120, height: 96 });
    expect(Object.keys(both.sized ?? {})).toEqual(["column"]);
  });

  it("that the text editor's size stays, and what an only flexible row becomes", () => {
    expect(pull("t", ["1fr", "minmax(8rem, 1fr)", "12rem"], ["minmax(8rem, auto)", "auto"], 60, 60)).toMatchObject({
      sentence: "Width: stays as the text editor wrote it\nHeight: stays as the text editor wrote it",
      sized: undefined,
    });
    expect(pull("t", COLUMNS, ["1fr", "auto"], 0, 70).sentence).toBe(
      "Row 1: at least 120 px tall: no other row is flexible",
    );
  });

  it("regression: why a flexible row gets no lower, or gets a height beside other flexible ones", () => {
    const beside = (contents: number[], rows: string[], y: number) => {
      const shares = (sizes: readonly string[]) => sizes.map((size) => Number(/([\d.]+)fr/.exec(size)?.[1] ?? 0));
      const sizes = held(COLUMNS, rows);
      const lay: HeldSizes["lay"] = ({ columns, rows: asked }) => {
        const one = Math.max(...shares(asked).map((share, at) => (share > 0 ? (contents[at] ?? 0) / share : 0)));
        const tall = (size: string, at: number) =>
          leastOf(size) ?? (size.endsWith("px") ? parseFloat(size) : (contents[at] ?? 0));
        return {
          columns: sizes.lay({ columns, rows }).columns,
          rows: asked.map((size, at) =>
            (shares(asked)[at] ?? 0) > 0 ? (shares(asked)[at] ?? 0) * one : tall(size, at),
          ),
        };
      };
      const own = { ...sizes, lay, pixels: lay({ columns: COLUMNS, rows }) };
      return cornerOutcome(grid(["t s b", "r r b"]), "t", own, { x: 0, y }, ORIGIN).sentence;
    };
    expect(beside([40, 100], ["1fr", "minmax(50px, 1fr)"], -40)).toBe("Row 1: 1 fr, 100 px tall, no lower than 1 fr");
    expect(beside([100, 0], ["1fr", "1fr"], 40)).toBe(
      "Row 1: at least 144 px tall: the other flexible rows are empty; row 2 gets shorter",
    );
  });
});
