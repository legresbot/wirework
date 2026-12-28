/**
 * What could be written at a place of a JSON text: which key or which value somebody is typing, also in a text that is
 * not complete, what is offered for it, and how the choice is written.
 */
import { useState } from "react";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { json } from "@codemirror/lang-json";
import { EditorState } from "@codemirror/state";
import { EditorView } from "@codemirror/view";
import { describe, expect, it, vi } from "vitest";
import { writtenAt, type Suggestion, type TextPlaces } from "../places";
import { TextEditor, type TextEditorProps } from "../text-editor";

/** A text with the caret in it, as `|`. */
const at = (marked: string) => {
  const position = marked.indexOf("|");
  return { doc: marked.replace("|", ""), position };
};

describe("what is being written", () => {
  const written = (marked: string) => {
    const { doc, position } = at(marked);
    const state = EditorState.create({ doc, extensions: json() });
    const found = writtenAt(state, position);
    if (found === undefined) return undefined;
    const { from, to, beside, ...is } = found;
    return { ...is, whole: state.sliceDoc(from, to), ...(beside.length === 0 ? {} : { beside }) };
  };

  it.each([
    ['{ "a": { "b": "da|rk" } }', { at: ["a", "b"], part: "value", text: "da", whole: '"dark"' }],
    ['{ "a": "|" }', { at: ["a"], part: "value", text: "", whole: '""' }],
    ['{ "a": | }', { at: ["a"], part: "value", text: "", whole: "" }],
    ['{ "a": tr| }', { at: ["a"], part: "value", text: "tr", whole: "tr" }],
    ['{ "a": -1.5| }', { at: ["a"], part: "value", text: "-1.5", whole: "-1.5" }],
    ['{ "a": ["x", "y|"] }', { at: ["a", 1], part: "value", text: "y", whole: '"y"' }],
    ['{ "a": [|] }', { at: ["a", 0], part: "value", text: "", whole: "" }],
    ['{ "a": { "b|": 1 } }', { at: ["a"], part: "key", text: "b", whole: '"b"' }],
    ['{ "a": {|} }', { at: ["a"], part: "key", text: "", whole: "" }],
    ['{ "a": { "b": { "c": 1 }, "|" } }', { at: ["a"], part: "key", text: "", whole: '""', beside: ["b"] }],
    ['{ "a": { "b": 1, "c|": 2, "d": 3 } }', { at: ["a"], part: "key", text: "c", whole: '"c"', beside: ["b", "d"] }],
    ['{ "a": [{ "b": 1 }, { "c|" }] }', { at: ["a", 1], part: "key", text: "c", whole: '"c"' }],
    ['{ "a, \\"b\\": {": "x|" }', { at: ['a, "b": {'], part: "value", text: "x", whole: '"x"' }],
  ])("is told: %s", (marked, is) => {
    expect(written(marked)).toEqual(is);
  });

  it.each([
    // A string without its end takes nothing of what stands behind it.
    ['{ "a": "da| }', { at: ["a"], part: "value", text: "da", whole: '"da' }],
    ['{\n  "a": "da|\n  "b": 1\n}', { at: ["a"], part: "value", text: "da", whole: '"da' }],
    ['{ "a": "da|, "b": "c" }', { at: ["a"], part: "value", text: "da", whole: '"da' }],
    ['{ "a": 1,\n  "|\n}', { at: [], part: "key", text: "", whole: '"', beside: ["a"] }],
    ['{ "a": { "b": 1 }, "c|', { at: [], part: "key", text: "c", whole: '"c', beside: ["a"] }],
    ['{ "a": [ { "b": 1 }, |', { at: ["a", 1], part: "value", text: "", whole: "" }],
  ])("is told of a text that is not complete: %s", (marked, is) => {
    expect(written(marked)).toEqual(is);
  });

  it.each([['{ "a": 1 }|'], ['{ "a"| : 1 }'], ['{ "a": "b"| }'], ["|"], ['{ "a": 1 | }']])(
    "is nothing behind a value or beside the text: %s",
    (marked) => {
      expect(written(marked)).toBeUndefined();
    },
  );
});

/** What is offered here: two colours for "colour", yes and no for "on", and the keys themselves. */
const COLOURS: Suggestion[] = [{ value: "light", says: "By day" }, { value: "dark" }];
const suggest: TextPlaces["suggest"] = ({ at, part }) => {
  if (part === "key") return [{ value: "colour" }, { value: "on" }];
  return { colour: COLOURS, on: [{ value: true }, { value: false }] }[String(at.at(-1))];
};

function Caller({ value, onChange, ...input }: TextEditorProps) {
  const [held, hold] = useState(value);
  const change = (text: string) => {
    onChange(text);
    hold(text);
  };
  return <TextEditor {...input} value={held} onChange={change} />;
}

describe("what is offered", () => {
  const drawn = (marked: string, places: TextPlaces = { suggest }) => {
    const { doc, position } = at(marked);
    const onChange = vi.fn();
    render(<Caller value={doc} onChange={onChange} name="The text" language="json" places={places} />);
    const view = EditorView.findFromDOM(screen.getByTestId("text-editor-text"));
    if (view === null) throw new Error("there is no editor");
    act(() => {
      view.focus();
      view.dispatch({ selection: { anchor: position } });
    });
    return {
      type: (text: string) => {
        for (const letter of text)
          act(() => view.dispatch({ ...view.state.replaceSelection(letter), userEvent: "input.type" }));
      },
      ask: () => act(() => void fireEvent.keyDown(view.contentDOM, { key: " ", ctrlKey: true })),
      text: () => view.state.doc.toString(),
      onChange,
    };
  };
  const offers = async () => (await screen.findAllByRole("option")).map((option) => option.textContent);
  const choose = async (name: string) => {
    const option = (await screen.findAllByRole("option")).find((one) => one.textContent.startsWith(name));
    act(() => void fireEvent.mouseDown(option ?? document.body));
  };
  /** Longer than the editor waits before it asks. */
  const soon = () => new Promise((resolve) => setTimeout(resolve, 250));

  it("is a list while something is typed, of what begins so, and is written in its quotes", async () => {
    const { type, text, onChange } = drawn('{ "colour": | }');
    type('"');
    expect(await offers()).toEqual(["lightBy day", "dark"]);
    type("li");
    await waitFor(() => expect(screen.getAllByRole("option")).toHaveLength(1));
    await choose("light");
    expect(text()).toBe('{ "colour": "light" }');
    expect(onChange).toHaveBeenLastCalledWith('{ "colour": "light" }');
  });

  it("is written as JSON has it, whatever was typed", async () => {
    const { type, text } = drawn('{ "on": "|" }');
    type("fa");
    await choose("false");
    expect(text()).toBe('{ "on": false }');
  });

  it("is a key with its colon, and with the one it has", async () => {
    const one = drawn("{ | }");
    one.type('"co');
    await choose("colour");
    expect(one.text()).toBe('{ "colour":  }');
  });

  it("is a key in the place of another, whose value stays", async () => {
    const { type, text } = drawn('{ "|": true }');
    type("on");
    await choose("on");
    expect(text()).toBe('{ "on": true }');
  });

  it("is all of it when it is asked for over one that stands there, which is written anew", async () => {
    const { ask, text } = drawn('{ "colour": "li|ght" }');
    ask();
    // Of a part of a word, what begins so.
    expect(await offers()).toEqual(["lightBy day"]);
    await choose("light");
    expect(text()).toBe('{ "colour": "light" }');
    ask();
    await soon();
    expect(screen.queryAllByRole("option")).toEqual([]);
  });

  it("is all of it when it is asked for at the end of one that stands there", async () => {
    const { ask, text } = drawn('{ "colour": "light|" }');
    ask();
    expect(await offers()).toEqual(["lightBy day", "dark"]);
    await choose("dark");
    expect(text()).toBe('{ "colour": "dark" }');
  });

  it("is nothing where the caller has nothing for the place, or nothing was typed yet", async () => {
    const { type } = drawn('{ "other": | }');
    type('"da');
    await soon();
    expect(screen.queryAllByRole("option")).toEqual([]);
  });

  it("is nothing before somebody types or asks", async () => {
    const { type, ask } = drawn('{ "colour": |}');
    type(" ");
    await soon();
    expect(screen.queryAllByRole("option")).toEqual([]);
    ask();
    expect(await offers()).toHaveLength(2);
  });

  it("is nothing in a text whose caller offers nothing", async () => {
    const { ask } = drawn('{ "colour": | }', {});
    ask();
    await soon();
    expect(screen.queryAllByRole("option")).toEqual([]);
  });
});
