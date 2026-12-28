/** What a gesture says before it happens: the sentence, the marks on everybody it touches, and the picture it leaves. */
import { describe, expect, it } from "vitest";
import { tokensOf } from "../../areas";
import {
  columnLineOutcome,
  drawOutcome,
  heardOf,
  moveOutcome,
  resizeOutcome,
  rowLineOutcome,
  type Grid,
  type Outcome,
} from "../outcomes";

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
    mark.kind === "pull"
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

describe("a pulled line says what becomes of the sizes", () => {
  const held = { units: { rem: 16, whole: 700 }, gap: 8 };

  it("two flexible columns in their proportion, a fixed one in pixels", () => {
    const columns = { ...held, sizes: ["1fr", "1fr", "12rem"], pixels: [240, 240, 192] };
    const pulled = columnLineOutcome(columns, 1, -80, 0);
    expect([pulled.title, pulled.sentence]).toEqual([
      "Column 1 : Column 2 = 1 : 2",
      "160 px and 320 px, both flexible",
    ]);
    expect(pulled.sized).toEqual({ axis: "column", sizes: ["1fr", "2fr", "12rem"] });
    expect(pulled.marks).toEqual([{ kind: "pull", axis: "column", at: 164 }]);
    const fixed = columnLineOutcome(columns, 2, -8, 248);
    expect([fixed.title, fixed.sentence, fixed.sized?.sizes]).toEqual([
      "Column 3, fixed",
      "200 px",
      ["1fr", "1fr", "12.5rem"],
    ]);
  });

  it("a row at least so tall, and nothing is reported where nothing changes", () => {
    const rows = { ...held, sizes: ["auto", "auto"], pixels: [48, 60] };
    expect(rowLineOutcome(rows, 0, 118, 48, 0)).toMatchObject({
      title: "Row 1",
      sentence: "at least 120 px",
      sized: { axis: "row", sizes: ["minmax(120px, auto)", "auto"] },
    });
    expect(rowLineOutcome(rows, 0, 50, 48, 0)).toMatchObject({ sentence: "as tall as its content", sized: undefined });
  });
});
