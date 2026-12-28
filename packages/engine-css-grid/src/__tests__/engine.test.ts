/** The css-grid plugin: the shared engine promises, its picture, and what edit mode's changes do to it. */
import { describe, expect, it } from "vitest";
import { layoutEngineProblems } from "@wirework/engine";
import { cssGridEngine } from "../engine";
import { placeCssGridCell } from "../operations";
import { cssGridChangeSchema, cssGridPageSchema, type CssGridPage } from "../schema";

const cell = (id: string) => ({ id, widget: "w", model: `widgets.${id}`, template: "default" });

/** The run page's skeleton in small: a over two columns with b beside it, then c d e. */
const page = (): CssGridPage => ({
  engine: "css-grid",
  columns: ["1fr", "1fr", "12rem"],
  areas: ["a a b", "c d e"],
  cells: ["a", "b", "c", "d", "e"].map(cell),
});

describe("cssGridEngine", () => {
  it("keeps every layout-engine promise", () => {
    expect(layoutEngineProblems(cssGridEngine)).toEqual([]);
  });

  it("appends a row per cell across every column, two rows for a tall one", () => {
    const one = cssGridEngine.appendCell(cssGridEngine.empty(), cell("a"));
    expect(one.areas).toEqual(["a"]);
    const two = cssGridEngine.appendCell(page(), cell("f"));
    expect(two.areas).toEqual(["a a b", "c d e", "f f f"]);
    expect(cssGridEngine.appendCell(page(), cell("card"), "tall").areas).toEqual([
      "a a b",
      "c d e",
      "card card card",
      "card card card",
    ]);
    const sized = cssGridEngine.appendCell({ ...page(), rows: ["auto", "8rem"] }, cell("f"));
    expect(sized.rows).toEqual(["auto", "8rem", "auto"]);
  });

  it("removes a cell with its slots emptied, a row left all empty gone with its size", () => {
    const withoutB = cssGridEngine.removeCell(page(), "b");
    expect(withoutB.areas).toEqual(["a a .", "c d e"]);
    expect(withoutB.cells.map((c) => c.id)).toEqual(["a", "c", "d", "e"]);
    const tall = cssGridEngine.appendCell({ ...page(), rows: ["auto", "auto"] }, cell("f"));
    const withoutF = cssGridEngine.removeCell(tall, "f");
    expect(withoutF.areas).toEqual(["a a b", "c d e"]);
    expect(withoutF.rows).toEqual(["auto", "auto"]);
    const same = page();
    expect(cssGridEngine.removeCell(same, "ghost")).toBe(same);
  });

  it("regression: a cell removed takes only the rows it leaves empty, not one that somebody has just added", () => {
    const added = { ...page(), areas: ["a a b", "c d e", ". . .", "f f f"], rows: ["1px", "2px", "3px", "4px"] };
    const withF = { ...added, cells: [...added.cells, cell("f")] };
    const withoutB = cssGridEngine.removeCell(withF, "b");
    expect(withoutB.areas).toEqual(["a a .", "c d e", ". . .", "f f f"]);
    const withoutF = cssGridEngine.removeCell(withF, "f");
    expect(withoutF.areas).toEqual(["a a b", "c d e", ". . ."]);
    expect(withoutF.rows).toEqual(["1px", "2px", "3px"]);
  });

  it("applies the whole picture with the tracks that follow it, and the tracks alone", () => {
    const grown = cssGridEngine.applyChange(page(), {
      kind: "areas",
      areas: ["a a b .", "c d e ."],
      columns: ["1fr", "1fr", "12rem", "1fr"],
    });
    expect(grown.areas).toEqual(["a a b .", "c d e ."]);
    expect(grown.columns).toEqual(["1fr", "1fr", "12rem", "1fr"]);
    const sized = cssGridEngine.applyChange(page(), { kind: "tracks", columns: ["2fr", "1fr", "12rem"], gap: "1rem" });
    expect(sized.columns).toEqual(["2fr", "1fr", "12rem"]);
    expect(sized.gap).toBe("1rem");
    expect(sized.areas).toEqual(page().areas);
  });

  it("validates the picture: a non-rectangle, a token that is no cell, a cell with no slot, tracks off the grid, a size that is not CSS", () => {
    expect(cssGridEngine.validate?.(page())).toEqual([]);
    const l = { ...page(), areas: ["a a b", "a d e"] };
    expect(cssGridEngine.validate?.(l)).toEqual([
      'area "a" is not a rectangle — the browser drops the picture',
      'cell "c" has no slot and is placed after the grid',
    ]);
    expect(cssGridEngine.validate?.({ ...page(), areas: ["a a b", "c d ghost"] })).toEqual([
      'slot row 2 column 3 names "ghost", which is not a cell',
      'cell "e" has no slot and is placed after the grid',
    ]);
    expect(cssGridEngine.validate?.({ ...page(), areas: ["a a b", "c d"] })).toContain(
      "row 2 has 2 slots, the widest row 3",
    );
    expect(cssGridEngine.validate?.({ ...page(), columns: ["1fr", "wide"] })).toEqual([
      "columns has 2 sizes for 3 columns",
      'columns[1] "wide" is not a track size',
    ]);
    expect(cssGridEngine.validate?.({ ...page(), rows: ["auto", "minmax(8rem, 1fr)"], gap: "big" })).toEqual([
      'gap "big" is not a length',
    ]);
  });

  it("rejects a change it does not know", () => {
    expect(() => cssGridEngine.change.parse({ kind: "move", id: "a" })).toThrow();
  });
});

describe("placeCell — a cell that was taken out comes back", () => {
  const run = (): CssGridPage => ({
    engine: "css-grid",
    areas: ["a a b", "c c c", "d e e"],
    rows: ["1px", "2px", "3px"],
    cells: ["a", "b", "c", "d", "e"].map(cell),
  });

  it("exactly where it was, its row and that one's size with it", () => {
    for (const { id } of run().cells) {
      expect(placeCssGridCell(cssGridEngine.removeCell(run(), id), id, run()), id).toEqual(run());
    }
  });

  it("regression: in its own row also when something else was changed meanwhile, not in a new last one", () => {
    const without = cssGridEngine.removeCell(run(), "c");
    const changed = cssGridEngine.applyChange(without, { kind: "areas", areas: ["b b a", "d e e"] });
    const back = placeCssGridCell(changed, "c", run());
    expect(back.areas).toEqual(["b b a", "c c c", "d e e"]);
    expect(back.rows).toEqual(["1px", "2px", "3px"]);
    expect(back.cells.map(({ id }) => id)).toEqual(["a", "b", "c", "d", "e"]);
    expect(cssGridEngine.placeCell).toBe(placeCssGridCell);
  });

  it("and whoever has grown into its place gives it back", () => {
    const changed = { ...cssGridEngine.removeCell(run(), "b"), areas: ["a a a", "c c c", "d e e"] };
    expect(placeCssGridCell(changed, "b", run()).areas).toEqual(["a a b", "c c c", "d e e"]);
  });

  it("in a new row where another cell would lose its only slot, or the page has other columns now", () => {
    const taken = { ...cssGridEngine.removeCell(run(), "b"), areas: ["a a d", "c c c", ". e e"] };
    expect(placeCssGridCell(taken, "b", run()).areas).toEqual(["a a d", "c c c", ". e e", "b b b"]);
    const wider = { ...cssGridEngine.removeCell(run(), "b"), areas: ["a a . .", "c c c .", "d e e ."] };
    expect(placeCssGridCell(wider, "b", run()).areas).toEqual(["a a . .", "c c c .", "d e e .", "b b b b"]);
  });

  it("to a page with nothing else on it, with the columns it had", () => {
    const none = run().cells.reduce<CssGridPage>((left, { id }) => cssGridEngine.removeCell(left, id), {
      ...run(),
      columns: ["1fr", "1fr", "12rem"],
    });
    expect(none).toMatchObject({ areas: [], columns: ["1fr", "1fr", "12rem"], rows: [] });
    expect(placeCssGridCell(none, "c", run()).areas).toEqual(["c c c"]);
    const back = cssGridEngine.appendCell(none, cell("x"));
    expect([none, back].map((template) => cssGridEngine.validate?.(template))).toEqual([[], []]);
    expect(back.areas).toEqual(["x x x"]);
    // regression: also where the page says several of them at once.
    const several = { ...none, columns: ["repeat(2, 1fr)", "12rem"] };
    expect(cssGridEngine.appendCell(several, cell("x")).areas).toEqual(["x x x"]);
  });

  it("does nothing for a cell the page still has, or that the other layout does not know", () => {
    const template = run();
    expect(placeCssGridCell(template, "a", run())).toBe(template);
    expect(placeCssGridCell(template, "ghost", run())).toBe(template);
  });

  it("regression: takes away the size of the row that goes, also where a page says several at once", () => {
    const sized: CssGridPage = {
      engine: "css-grid",
      areas: ["a", "b", "c"],
      rows: ["auto", "repeat(2, 5rem)"],
      cells: ["a", "b", "c"].map(cell),
    };
    expect(cssGridEngine.removeCell(sized, "b").rows).toEqual(["auto", "5rem"]);
    expect(cssGridEngine.removeCell(sized, "a").rows).toEqual(["5rem", "5rem"]);
    // No row goes: they stay as they are written.
    const beside = { ...sized, areas: ["a a", "b c", "b c"] };
    expect(cssGridEngine.removeCell(beside, "b").rows).toEqual(["auto", "repeat(2, 5rem)"]);
  });

  it("regression: gives the row that comes back its own size, also where a page says several at once", () => {
    const sized: CssGridPage = {
      engine: "css-grid",
      areas: ["a", "b", "c", "d"],
      rows: ["repeat(2, 5rem)", "auto", "9rem"],
      cells: ["a", "b", "c", "d"].map(cell),
    };
    for (const id of ["a", "b", "c", "d"]) {
      const back = placeCssGridCell(cssGridEngine.removeCell(sized, id), id, sized);
      expect([back.areas, back.rows], id).toEqual([sized.areas, ["5rem", "5rem", "auto", "9rem"]]);
    }
    // Between two rows that have one size for both by now.
    const now: CssGridPage = { ...sized, areas: ["a", "c"], rows: ["repeat(2, 7rem)"], cells: ["a", "c"].map(cell) };
    const three = placeCssGridCell(now, "b", { ...sized, rows: ["1px", "2px"] });
    expect(three).toMatchObject({ areas: ["a", "b", "c"], rows: ["7rem", "2px", "7rem"] });
    // No row comes: they stay as they are written.
    const beside = { ...sized, areas: ["a b", "c b", "d d", "d d"] };
    expect(placeCssGridCell(cssGridEngine.removeCell(beside, "b"), "b", beside)).toEqual(beside);
  });
});

describe("empty areas", () => {
  const drawn = (): CssGridPage => ({
    ...page(),
    areas: ["a a b", "c d e", "empty-1 empty-2 empty-2"],
    emptyAreas: ["empty-2", "empty-1"],
  });

  it("are no problem of the page, and their names are nothing but names", () => {
    expect(cssGridPageSchema.safeParse(drawn()).success).toBe(true);
    expect(cssGridEngine.validate?.(drawn())).toEqual([]);
    for (const name of ["header", "empty-0", "empty-12345", "<b>empty-1</b>", "a", ""]) {
      expect(cssGridPageSchema.safeParse({ ...drawn(), emptyAreas: [name] }).success, name).toBe(false);
      expect(cssGridChangeSchema.safeParse({ kind: "areas", areas: [], emptyAreas: [name] }).success, name).toBe(false);
    }
  });

  it("are a problem where the picture has none of that name, where a cell has it, and where the list lost it", () => {
    const named = { ...drawn(), emptyAreas: ["empty-1", "empty-2", "empty-3"] };
    expect(cssGridEngine.validate?.(named)).toEqual(['emptyAreas names "empty-3", which has no slot']);
    const both = { ...drawn(), cells: [...page().cells, cell("empty-1")] };
    expect(cssGridEngine.validate?.(both)).toEqual(['emptyAreas names "empty-1", which is a cell']);
    expect(cssGridEngine.validate?.({ ...drawn(), emptyAreas: ["empty-2"] })).toEqual([
      'slot row 3 column 1 names "empty-1", an empty area that emptyAreas does not list',
    ]);
  });

  it("the one drawn last takes the next cell that is appended, then the one before it, then there is a row", () => {
    const first = cssGridEngine.appendCell(drawn(), cell("f"), "tall");
    expect(first.areas).toEqual(["a a b", "c d e", "f empty-2 empty-2"]);
    expect(first.emptyAreas).toEqual(["empty-2"]);
    const second = cssGridEngine.appendCell(first, cell("g"));
    expect(second.areas).toEqual(["a a b", "c d e", "f g g"]);
    expect("emptyAreas" in second).toBe(false);
    expect(cssGridEngine.appendCell(second, cell("h")).areas.at(-1)).toBe("h h h");
  });

  it("regression: one of a cell's own name is that cell's, and stays a rectangle", () => {
    const appended = cssGridEngine.appendCell(drawn(), cell("empty-2"));
    expect(appended.areas).toEqual(drawn().areas);
    expect(appended.emptyAreas).toEqual(["empty-1"]);
    expect(cssGridEngine.validate?.(appended)).toEqual([]);
  });

  it("stay when a cell beside them goes, and the row with them", () => {
    const beside = { ...drawn(), areas: ["a a b", "c d e", "empty-1 f f"], emptyAreas: ["empty-1"] };
    const without = cssGridEngine.removeCell({ ...beside, cells: [...beside.cells, cell("f")] }, "f");
    expect(without.areas).toEqual(["a a b", "c d e", "empty-1 . ."]);
    expect(without.emptyAreas).toEqual(["empty-1"]);
  });

  it("change with a gesture, and the key goes with the last of them", () => {
    const areas = ["a a b", "c d e", "empty-1 empty-1 empty-1"];
    const one = cssGridEngine.applyChange(drawn(), { kind: "areas", areas, emptyAreas: ["empty-1"] });
    expect(one.emptyAreas).toEqual(["empty-1"]);
    const none = cssGridEngine.applyChange(one, { kind: "areas", areas: ["a a b", "c d e"], emptyAreas: [] });
    expect("emptyAreas" in none).toBe(false);
    expect(cssGridEngine.applyChange(one, { kind: "tracks", gap: "1rem" }).emptyAreas).toEqual(["empty-1"]);
  });

  it("regression: a list of none, written by hand, goes with the next change", () => {
    const byHand: CssGridPage = { ...page(), emptyAreas: [] };
    expect("emptyAreas" in cssGridEngine.applyChange(byHand, { kind: "areas", areas: byHand.areas })).toBe(false);
    expect("emptyAreas" in cssGridEngine.applyChange(byHand, { kind: "tracks", gap: "1rem" })).toBe(false);
  });

  it("a page that has none gets no key from any operation", () => {
    const appended = cssGridEngine.appendCell(page(), cell("f"));
    const results = [
      cssGridEngine.empty(),
      appended,
      cssGridEngine.removeCell(appended, "f"),
      placeCssGridCell(cssGridEngine.removeCell(page(), "a"), "a", page()),
      cssGridEngine.applyChange(page(), { kind: "areas", areas: ["a a b", "c d e", ". . ."] }),
      cssGridEngine.applyChange(page(), { kind: "tracks", gap: "1rem" }),
      cssGridEngine.template.parse(page()),
    ];
    expect(results.filter((template) => "emptyAreas" in template)).toEqual([]);
  });
});
