/**
 * compareTexts and the undo of one group — what the structure's editor marks as changed
 * (doc/ADR/0033-page-structure-as-text.md, "What changed"): the lines a person would point at, and the characters
 * inside them; quick on a layout of any size; and every group put back alone, until the text is the saved one.
 */
import { Chunk, getOriginalDoc } from "@codemirror/merge";
import { EditorState, Text } from "@codemirror/state";
import { describe, expect, it } from "vitest";
import { compareTexts } from "../compare-texts";
import { DEFAULT_CUSTOMIZE_TEXTS } from "../customize-texts";
import { changeMarks, COMPARISON, groupsIn, kindOf, putBack } from "../structure-marks";

interface Cell {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
}
const cellOf = (index: number): Cell => ({
  id: `cell-${index}`,
  x: (index % 4) * 3,
  y: Math.floor(index / 4),
  w: 3,
  h: 1,
});
const cells = (count: number): Cell[] => Array.from({ length: count }, (_, index) => cellOf(index));
const layout = (of: readonly Cell[]): string => JSON.stringify({ engine: "grid", cells: of }, null, 2);

const textOf = (text: string): Text => Text.of(text.split("\n"));
const groups = (saved: string, now: string) => Chunk.build(textOf(saved), textOf(now), COMPARISON);

/** Each group as a person reads it: its kind, the lines that were, the lines that are. */
const read = (saved: string, now: string) =>
  groups(saved, now).map((group) => {
    const lines = (of: string, from: number, to: number, end: number) =>
      from === to
        ? []
        : of
            .slice(from, end)
            .split("\n")
            .map((line) => line.trim());
    return {
      kind: kindOf(group),
      was: lines(saved, group.fromA, group.toA, group.endA),
      is: lines(now, group.fromB, group.toB, group.endB),
    };
  });

describe("compareTexts", () => {
  it("says nothing about a text that is the saved one", () => {
    expect(compareTexts(layout(cells(3)), layout(cells(3)))).toEqual([]);
  });

  it("points at the characters that changed, inside a line that changed", () => {
    const saved = layout(cells(3));
    const now = saved.replace('"w": 3', '"w": 12');
    expect(read(saved, now)).toEqual([{ kind: "changed", was: ['"w": 3,'], is: ['"w": 12,'] }]);
    expect(
      compareTexts(saved, now).map(({ fromA, toA, fromB, toB }) => [saved.slice(fromA, toA), now.slice(fromB, toB)]),
    ).toEqual([["3", "12"]]);
  });

  it("tells a cell that went, or came, from its first brace to its last — between others that end the same", () => {
    const all = cells(4);
    const [first, second, third, fourth] = all;
    const whole = ["{", '"id": "cell-1",', '"x": 3,', '"y": 0,', '"w": 3,', '"h": 1', "},"];
    const without = layout(all.filter((cell) => cell !== second));
    expect([first, third, fourth]).not.toContain(second);
    expect(read(layout(all), without)).toEqual([{ kind: "removed", was: whole, is: [] }]);
    expect(read(without, layout(all))).toEqual([{ kind: "added", was: [], is: whole }]);
  });

  it("tells a changed line apart from the cell taken out after it", () => {
    const saved = layout(cells(4));
    const now = layout(
      cells(4).flatMap((cell, index) => (index === 1 ? [{ ...cell, w: 9 }] : index === 2 ? [] : [cell])),
    );
    expect(read(saved, now).map(({ kind, was, is }) => [kind, was.length, is.length])).toEqual([
      ["changed", 1, 1],
      ["removed", 7, 0],
    ]);
  });

  it("marks each line of a large layout in which every cell changed, and takes no time over it", () => {
    const saved = cells(2000);
    const now = saved.map((cell) => ({ ...cell, x: (cell.x + 3) % 12, y: cell.y * 2 + 1, w: 6, h: 4 }));
    const started = performance.now();
    const found = groups(layout(saved), layout(now));
    expect(performance.now() - started).toBeLessThan(2000);
    expect(found).toHaveLength(2000);
  });

  it("gives a text that shares nothing with a long saved one as one change", () => {
    const other = Array.from({ length: 6000 }, (_, index) => `line ${index % 7}`).join("\n");
    expect(groups(layout(cells(1000)), other)).toHaveLength(1);
  });
});

/** The same row of numbers for every run: a failure is one that can be looked at. */
function numbers(seed: number): (below: number) => number {
  let state = seed;
  return (below) => {
    state = (state * 1103515245 + 12345) % 2147483648;
    return Math.floor((state / 2147483648) * below);
  };
}

/** A text changed at random: lines taken out, doubled, put in, characters typed over — half of it no JSON. */
function changed(text: string, next: (below: number) => number): string {
  const lines = text.split("\n");
  for (let edits = next(6); edits >= 0; edits--) {
    const at = next(lines.length);
    const count = 1 + next(4);
    const line = lines[at] ?? "";
    [
      () => lines.splice(at, count),
      () => lines.splice(at, 0, ...lines.slice(at, at + count)),
      () => lines.splice(at, 0, "    {", `      "id": "new-${next(9)}"`, "    },"),
      () => lines.splice(at, 1, `${line.slice(0, next(line.length + 1))}x${next(99)}`),
      () => lines.splice(at, 0, ""),
    ][next(5)]?.();
  }
  return lines.join("\n");
}

describe("putBack", () => {
  it("puts one group back and leaves the others", () => {
    const saved = layout(cells(3));
    const now = saved.replace('"x": 0', '"x": 7').replace('"x": 6', '"x": 8');
    const [first] = groups(saved, now);
    if (first === undefined) throw new Error("nothing differs");
    const state = EditorState.create({ doc: now });
    expect(state.update(putBack(state, textOf(saved), first)).state.doc.toString()).toBe(
      saved.replace('"x": 6', '"x": 8'),
    );
  });

  it("puts any group of any change back alone: one less is left, and after the last the text is the saved one", () => {
    for (let seed = 1; seed <= 400; seed++) {
      const next = numbers(seed);
      const saved = changed(layout(cells(1 + next(5))), next);
      let state = EditorState.create({ doc: changed(saved, next) });
      let left = groups(saved, state.doc.toString());
      while (left.length > 0) {
        const group = left[next(left.length)];
        if (group === undefined) throw new Error(`seed ${seed}`);
        state = state.update(putBack(state, textOf(saved), group)).state;
        const after = groups(saved, state.doc.toString());
        expect(after.length, `seed ${seed}`).toBeLessThan(left.length);
        left = after;
      }
      expect(state.doc.toString(), `seed ${seed}`).toBe(saved);
    }
  });

  it("does so in the editor too, which compares again only around what changed", () => {
    for (let seed = 1; seed <= 200; seed++) {
      const next = numbers(seed);
      const saved = layout(cells(60 + next(60)));
      let state = EditorState.create({
        doc: saved,
        extensions: changeMarks({ saved, labels: () => DEFAULT_CUSTOMIZE_TEXTS.labels, onPutBack: () => undefined }),
      });
      expect(groupsIn(state)).toEqual([]);
      // Typed here and there: characters put in, stretches taken out, a cell pasted.
      for (let edits = 0; edits < 12; edits++) {
        const from = next(state.doc.length);
        const changes = [
          { from, insert: "x\n1".slice(next(3)) },
          { from, to: Math.min(state.doc.length, from + next(200)) },
          { from: state.doc.lineAt(from).from, insert: `    {\n      "id": "new-${edits}"\n    },\n` },
        ][next(3)];
        if (changes !== undefined) state = state.update({ changes }).state;
      }
      for (let presses = 0; groupsIn(state).length > 0; presses++) {
        const all = groupsIn(state);
        const group = all[next(all.length)];
        if (group === undefined || presses > 100) throw new Error(`seed ${seed}: the groups do not come to an end`);
        state = state.update(putBack(state, getOriginalDoc(state), group)).state;
      }
      expect(state.doc.toString(), `seed ${seed}`).toBe(saved);
    }
  });
});
