/**
 * What a caller knows of a JSON text's places, in the editor: names at their lines that are no part of the text, what is
 * folded at first and what stands for it, where the text opens, a problem said at its place, and which place the caret
 * is in. The text here is about nothing; what a page makes of it is @wirework/antd-builder's.
 */
import { useState } from "react";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { json } from "@codemirror/lang-json";
import { foldable, foldedRanges, foldEffect } from "@codemirror/language";
import { EditorState } from "@codemirror/state";
import { EditorView } from "@codemirror/view";
import { describe, expect, it, vi } from "vitest";
import { pathAt, placeAt, type PlaceName, type TextPath, type TextPlaces } from "../places";
import { TextEditor, type TextEditorProps } from "../text-editor";

const TEXT = `{
  "first": {
    "cells": [
      { "id": "a", "x": 0 },
      {
        "id": "b",
        "x": 3,
        "on": { "click": [{ "call": "go" }] }
      }
    ]
  },
  "second": {
    "id": "b"
  },
  "third": { "id": "b" }
}`;
const A = ["first", "cells", 0];
const B = ["first", "cells", 1];
const NAMES: PlaceName[] = [
  { at: A, name: "Apple", note: "a fruit" },
  { at: B, name: "Berry" },
  { at: ["second"], name: "Berry", note: "above", quiet: true },
];

const stateOf = (doc: string) => EditorState.create({ doc, extensions: json() });

describe("a place of a JSON text", () => {
  const said = (path: TextPath) => {
    const state = stateOf(TEXT);
    const place = placeAt(state, path);
    return place === undefined ? undefined : state.sliceDoc(place.start, place.to);
  };

  it("is found by its path, with its key", () => {
    expect(said(["third"])).toBe('"third": { "id": "b" }');
    expect(said([...B, "x"])).toBe('"x": 3');
    expect(said(A)).toBe('{ "id": "a", "x": 0 }');
    expect(said([...B, "on", "click", 0, "call"])).toBe('"call": "go"');
    expect(said([])).toBe(TEXT);
  });

  it("is none where the text has nothing at the path", () => {
    expect(said(["fourth"])).toBeUndefined();
    expect(said([...B, "id", "more"])).toBeUndefined();
    expect(said(["first", "cells", 2])).toBeUndefined();
  });

  it("is told by a key as it is written, an empty one too", () => {
    const state = stateOf('{ "": 1, "a\\"b": 2, "a.b": 3 }');
    expect(state.sliceDoc(placeAt(state, [""])?.from, placeAt(state, [""])?.to)).toBe("1");
    expect(state.sliceDoc(placeAt(state, ['a"b'])?.from, placeAt(state, ['a"b'])?.to)).toBe("2");
    expect(placeAt(state, ["a", "b"])).toBeUndefined();
    expect(placeAt(state, [])?.from).toBe(0);
  });

  it.each<[string, TextPath]>([
    ['"x": 3|', [...B, "x"]],
    ['"x": 3,|', [...B, "x"]],
    ['|        "x": 3', [...B, "x"]],
    ['"x"|: 3', [...B, "x"]],
    ['"x": 0| }', [...A, "x"]],
    ['{| "id": "a"', A],
    ['"id": "a", "x": 0 },|', A],
    ['"call": "g|o"', [...B, "on", "click", 0, "call"]],
    ['"on": {| "click"', [...B, "on"]],
    ['"cells": [|', ["first", "cells"]],
    ['|{\n  "first"', []],
  ])("is what the caret is in: %s", (marked, path) => {
    const [before = "", after = ""] = marked.split("|");
    const at = TEXT.indexOf(before + after);
    expect(at).toBeGreaterThanOrEqual(0);
    expect(pathAt(stateOf(TEXT), at + before.length)).toEqual(path);
  });

  it("is told while the text is no JSON yet: a key without its value, an empty line", () => {
    const doc = '{ "a": [\n  { "x": },\n\n  { "y": 1 }\n] }';
    expect(pathAt(stateOf(doc), doc.indexOf(" }"))).toEqual(["a", 0, "x"]);
    expect(pathAt(stateOf(doc), doc.indexOf("\n\n") + 1)).toEqual(["a"]);
    expect(pathAt(stateOf(doc), doc.indexOf("1"))).toEqual(["a", 1, "y"]);
  });
});

/* ---- in the editor ---- */

/** Gives back what it is told, and says its places anew for it. */
function Caller({ value: given, onChange, places, ...input }: TextEditorProps) {
  const [held, hold] = useState(given);
  const change = (value: string) => {
    onChange(value);
    hold(value);
  };
  return <TextEditor {...input} value={held} onChange={change} places={places} />;
}

function drawn(places: TextPlaces, more: Partial<TextEditorProps> = {}) {
  const input: TextEditorProps = { value: TEXT, onChange: vi.fn(), name: "The text", language: "json", ...more };
  const { rerender } = render(<Caller {...input} places={places} />);
  const found = EditorView.findFromDOM(screen.getByTestId("text-editor-text"));
  if (found === null) throw new Error("there is no editor");
  return {
    view: found,
    again: (next: TextPlaces, props: Partial<TextEditorProps> = {}) =>
      rerender(<Caller {...input} {...props} places={next} />),
  };
}

/** The lines as they are drawn, a name in them in <…>. */
const lines = () =>
  [...screen.getByTestId("text-editor-text").children].map((line) => {
    const copy = line.cloneNode(true) as Element;
    for (const name of copy.querySelectorAll(".ww-text-name")) name.textContent = ` <${name.textContent}>`;
    return copy.textContent.trim();
  });
const lineOf = (view: EditorView, text: string) => view.state.doc.lineAt(view.state.doc.toString().indexOf(text));
const foldsIn = ({ state }: EditorView) => {
  const folds: string[] = [];
  foldedRanges(state).between(0, state.doc.length, (from) => {
    folds.push(state.doc.lineAt(from).text.trim());
  });
  return folds;
};
const type = (view: EditorView, at: number, insert: string) =>
  act(() => view.dispatch({ changes: { from: at, insert }, selection: { anchor: at }, userEvent: "input.type" }));

describe("names at their lines", () => {
  it("are drawn at the end of the place's first line, and are no part of the text", () => {
    const onChange = vi.fn();
    const { view } = drawn({ names: NAMES }, { onChange });
    expect(lines()).toContain('{ "id": "a", "x": 0 }, <Apple a fruit>');
    expect(lines()).toContain("{ <Berry>");
    expect(lines()).toContain('"second": { <Berry above>');
    expect(view.state.doc.toString()).toBe(TEXT);
    type(view, 1, " ");
    expect(onChange).toHaveBeenLastCalledWith(TEXT.replace("{", "{ "));
  });

  it("go with their lines while something is typed, before the caller says them anew", () => {
    const { view } = drawn({ names: NAMES });
    type(view, 1, "\n\n");
    // Broken, too: a caller who cannot read it leaves the names as they were.
    type(view, view.state.doc.toString().indexOf('{ "id": "a"'), "{{{");
    expect(lines()).toContain('{{{{ "id": "a", "x": 0 }, <Apple a fruit>');
    expect(lines()).toContain("{ <Berry>");
  });

  it("are where the caller says they are from then on", () => {
    const { again } = drawn({ names: NAMES });
    again({ names: [{ at: B, name: "Cherry" }] });
    expect(screen.getAllByTestId("text-editor-name").map((name) => name.textContent)).toEqual(["Cherry"]);
  });
});

describe("what is folded", () => {
  const foldedAs = (names: readonly PlaceName[]) => `${names.length} inside`;

  it("is what the caller says when the text opens, and says how much is in it", () => {
    const { view } = drawn({ names: NAMES, foldedAtFirst: [["third"], ["second"], ["first"]], foldedAs });
    // The third is on one line as it is.
    expect(foldsIn(view)).toEqual(['"first": {', '"second": {']);
    expect(lines()).toContain('"first": {2 inside},');
    // … and what has a name keeps it.
    expect(lines()).toContain('"second": { <Berry above>…},');
  });

  it("keeps a name of its own when somebody folds it", () => {
    const { view } = drawn({ names: NAMES, foldedAs });
    const { from, to } = lineOf(view, '{\n        "id"');
    const range = foldable(view.state, from, to);
    expect(range).not.toBeNull();
    if (range !== null) act(() => view.dispatch({ effects: foldEffect.of(range) }));
    expect(lines()).toContain("{ <Berry>…}");
  });

  it("is brought back with a press", () => {
    const { view } = drawn({ names: NAMES, foldedAtFirst: [["second"]], foldedAs });
    const fold = view.contentDOM.querySelector<HTMLElement>(".cm-foldPlaceholder");
    act(() => fold?.click());
    expect(foldsIn(view)).toEqual([]);
  });

  it("is opened where the text opens, and where something is wrong", () => {
    const foldedAtFirst = [["first"], ["second"]];
    const { view, again } = drawn({ names: NAMES, foldedAtFirst, opensAt: B });
    expect(foldsIn(view)).toEqual(['"second": {']);
    again({ names: NAMES, foldedAtFirst, opensAt: B, problemAt: ["second", "id"] }, { problem: "It is no berry" });
    expect(foldsIn(view)).toEqual([]);
  });
});

describe("where the text opens", () => {
  const compareWith = TEXT.replace('"x": 0', '"x": 1');
  const caretLine = ({ state }: EditorView) => state.doc.lineAt(state.selection.main.head).number;

  it("is the place that the caller says, before the first difference", () => {
    const { view } = drawn({ opensAt: ["second"] }, { compareWith });
    expect(caretLine(view)).toBe(lineOf(view, '"second"').number);
  });

  it.each([[undefined], [["nowhere"]]])("is the first difference where there is no such place (%s)", (opensAt) => {
    const { view } = drawn({ opensAt }, { compareWith });
    expect(caretLine(view)).toBe(lineOf(view, '"id": "a"').number);
  });

  it("stays when somebody else saves another text meanwhile", () => {
    const { view, again } = drawn({ opensAt: ["second"] }, { compareWith: TEXT });
    again({ opensAt: ["second"] }, { compareWith });
    expect(caretLine(view)).toBe(lineOf(view, '"second"').number);
  });
});

describe("a problem at its place", () => {
  const under = (view: EditorView, text: string) => {
    const line = [...view.contentDOM.children].find((one) => one.textContent.includes(text));
    return line?.nextElementSibling?.textContent;
  };

  it("is said under its line, and marked in it", () => {
    const { view } = drawn({ problemAt: [...B, "x"] }, { problem: "Three is too many" });
    expect(under(view, '"x": 3')).toBe("Three is too many");
    expect(view.contentDOM.querySelector(".ww-text-wrong")?.textContent).toBe('"x": 3');
    expect(view.state.doc.toString()).toBe(TEXT);
  });

  it("goes with the next one, and when there is none any more", () => {
    const { view, again } = drawn({ problemAt: [...B, "x"] }, { problem: "Three is too many" });
    again({ problemAt: ["third"] }, { problem: "There are two only" });
    expect(screen.getAllByTestId("text-editor-problem-at-line").map((one) => one.textContent)).toEqual([
      "There are two only",
    ]);
    expect(under(view, '"third"')).toBe("There are two only");
    again({}, {});
    expect(screen.queryByTestId("text-editor-problem-at-line")).toBeNull();
  });

  it("is where the text stops being JSON, wherever that is", () => {
    const broken = TEXT.replace('"x": 3,', '"x": ,');
    const { view } = drawn({ problemAt: "syntax-error" }, { value: broken, problem: "This is no JSON" });
    expect(under(view, '"x": ,')).toBe("This is no JSON");
  });

  it("follows its place when a line comes before it", () => {
    const { view } = drawn({ problemAt: [...B, "x"] }, { problem: "Three is too many" });
    type(view, 1, '\n  "zero": 0,');
    expect(under(view, '"x": 3')).toBe("Three is too many");
  });

  it("goes with its line at once, before the caller has said anything new", () => {
    const { view } = drawn({ problemAt: ["third"] }, { problem: "There are two only" });
    // Seen from within the change: the caller is told after it.
    const { state } = view.state.update({ changes: { from: 0, to: lineOf(view, '"second"').from } });
    const [problem] = state.facet(EditorView.decorations).flatMap((drawnAt) => {
      const at: number[] = [];
      if (typeof drawnAt !== "function") drawnAt.between(0, state.doc.length, (from) => void at.push(from));
      return at;
    });
    expect(state.doc.lineAt((problem ?? 1) - 1).text).toContain('"third"');
  });

  it("is said under what is put away behind it, also when that is opened or put away meanwhile", () => {
    const { view } = drawn({ problemAt: ["second"], foldedAtFirst: [["second"]] }, { problem: "It is no berry" });
    expect(under(view, '"second"')).toBe("It is no berry");
    act(() => view.contentDOM.querySelector<HTMLElement>(".cm-foldPlaceholder")?.click());
    expect(under(view, '"second"')).toBe("It is no berry");
    const { from, to } = lineOf(view, '"second"');
    const range = foldable(view.state, from, to);
    if (range !== null) act(() => view.dispatch({ effects: foldEffect.of(range) }));
    expect(foldsIn(view)).toEqual(['"second": {']);
    expect(under(view, '"second"')).toBe("It is no berry");
  });

  it("is only said with the others where the caller knows no place", () => {
    drawn({}, { problem: "Something is wrong" });
    expect(screen.queryByTestId("text-editor-problem-at-line")).toBeNull();
    expect(screen.getByTestId("text-editor-problem").textContent).toBe("Something is wrong");
  });
});

it("begins the other lines of a line that is too long under its own beginning", () => {
  const { view } = drawn({});
  const styleOf = (text: string) =>
    [...view.contentDOM.children].find((line) => line.textContent.includes(text))?.getAttribute("style");
  expect(styleOf('"first"')).toBe("--ww-text-indent: 4ch;");
  expect(styleOf('"x": 3')).toBe("--ww-text-indent: 10ch;");
});

describe("the caret's place", () => {
  it("is told when the text opens and when the person goes elsewhere, and which of the two it was", () => {
    const onCaret = vi.fn();
    const { view } = drawn({ opensAt: ["second"], onCaret });
    expect(onCaret.mock.calls).toEqual([[["second"], false]]);
    const go = (text: string) =>
      act(() => view.dispatch({ selection: { anchor: view.state.doc.toString().indexOf(text) }, userEvent: "select" }));
    go('"x": 3');
    expect(onCaret).toHaveBeenLastCalledWith([...B, "x"], true);
    const times = onCaret.mock.calls.length;
    // Within the same place there is nothing new to tell.
    go("3,");
    expect(onCaret).toHaveBeenCalledTimes(times);
  });

  it("is told when what is typed makes another one of it", () => {
    const onCaret = vi.fn();
    const { view } = drawn({ opensAt: ["second", "id"], onCaret });
    const key = view.state.doc.toString().indexOf('"id": "b"\n') + 3;
    type(view, key, "e");
    expect(onCaret).toHaveBeenLastCalledWith(["second", "ide"], true);
  });
});

/**
 * As a browser does it: the sign is in the page before the editor knows of it, which reads it back from there. What the
 * editor draws beside the text must not get into the text by that, or take a part of it away.
 */
describe("the line a problem is said at", () => {
  it("is told, and told anew when the text or the problem is another one", () => {
    const onProblemLine = vi.fn();
    const at = { problemAt: [...B, "x"], onProblemLine };
    const { view, again } = drawn(at, { problem: "Three is too many" });
    const line = lineOf(view, '"x": 3').number;
    expect(onProblemLine).toHaveBeenLastCalledWith(line);
    type(view, 1, "\n\n");
    expect(onProblemLine).toHaveBeenLastCalledWith(line + 2);
    again({ problemAt: ["third"], onProblemLine }, { problem: "There are two only" });
    expect(onProblemLine).toHaveBeenLastCalledWith(lineOf(view, '"third"').number);
    again({ problemAt: ["nowhere"], onProblemLine }, { problem: "It is not there" });
    expect(onProblemLine).toHaveBeenLastCalledWith(undefined);
  });
});

describe("what somebody types while a problem is said", () => {
  /** The sign where the caret is, and what the text is then. */
  const typed = async (view: EditorView, sign: string) => {
    const at = view.domAtPos(view.state.selection.main.head);
    const node = at.node instanceof Text ? at.node : document.createTextNode("");
    const offset = at.node instanceof Text ? at.offset : 0;
    if (node !== at.node) {
      // An empty line holds what keeps it as high as the others, and the sign takes its place.
      const next = at.node.childNodes[at.offset] ?? null;
      at.node.insertBefore(node, next);
      if (next instanceof HTMLBRElement) next.remove();
    }
    await act(async () => {
      view.focus();
      node.insertData(offset, sign);
      document.getSelection()?.collapse(node, offset + sign.length);
      await new Promise((resolve) => setTimeout(resolve, 5));
    });
  };
  const caretTo = (view: EditorView, at: number) => act(() => view.dispatch({ selection: { anchor: at } }));
  const enter = (view: EditorView) => act(() => void fireEvent.keyDown(view.contentDOM, { key: "Enter", keyCode: 13 }));

  it("is a new line behind the wrong one, and the next one stays a line of its own", async () => {
    const { view } = drawn({ problemAt: "syntax-error" }, { problem: "This is no JSON" });
    const end = TEXT.indexOf('"x": 3,') + '"x": 3,'.length;
    caretTo(view, end);
    enter(view);
    for (const sign of '"y": 4,') await typed(view, sign);
    expect(view.state.doc.toString()).toBe(`${TEXT.slice(0, end)}\n        "y": 4,${TEXT.slice(end)}`);
  });

  it("is what a text without anything beside it would hold, wherever it is typed", async () => {
    const { view } = drawn({ names: NAMES, problemAt: "syntax-error" }, { problem: "This is no JSON" });
    const SIGNS = [...'"a:1, '];
    for (let round = 0; round < 40; round += 1) {
      const { doc } = view.state;
      // A line's end, its beginning and a place in it by turns, over the whole text.
      const line = doc.line(1 + ((round * 7) % doc.lines));
      const place = [line.to, line.from, line.from + Math.floor(line.length / 2)][round % 3] ?? 0;
      caretTo(view, place);
      if (round % 4 === 0) enter(view);
      for (let sign = 0; sign < 3; sign += 1) {
        const { state } = view;
        const [before, at] = [state.doc.toString(), state.selection.main.head];
        const next = SIGNS[(round * 5 + sign) % SIGNS.length] ?? "";
        await typed(view, next);
        expect(view.state.doc.toString()).toBe(before.slice(0, at) + next + before.slice(at));
        expect(view.state.selection.main.head).toBe(at + 1);
      }
    }
    expect(screen.getByTestId("text-editor-problem-at-line").textContent).toBe("This is no JSON");
  });
});
