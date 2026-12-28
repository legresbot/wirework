/**
 * Find in a text: how many there are and which one the caret is at, that there is nothing, the names that are drawn at a
 * text's places and are no part of it, and the part where it looks first.
 */
import { createRef, useState } from "react";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { foldedRanges } from "@codemirror/language";
import { EditorView } from "@codemirror/view";
import { describe, expect, it, vi } from "vitest";
import type { TextPlaces } from "../places";
import { TextEditor, type TextEditorControls, type TextEditorProps } from "../text-editor";

/** The same two things in two parts; what is looked at is the second one. */
const TEXT = `{
  "other": {
    "a": { "id": "plum", "says": "Plum jam" },
    "b": { "id": "pear" }
  },
  "mine": {
    "a": { "id": "plum" },
    "b": {
      "id": "pear"
    }
  }
}`;
const PLACES: TextPlaces = {
  names: [
    { at: ["mine", "a"], name: "Plum jam", note: "a jar" },
    { at: ["mine", "b"], name: "Administrator" },
    { at: ["other", "b"], name: "Administrator", note: "above", quiet: true },
  ],
  findsFirstIn: ["mine"],
};

/** Gives back what it is told, as whoever shows an editor does. */
function Caller({ value, onChange, ...input }: TextEditorProps) {
  const [held, hold] = useState(value);
  const change = (text: string) => {
    onChange(text);
    hold(text);
  };
  return <TextEditor {...input} value={held} onChange={change} />;
}

function opened(places: TextPlaces = PLACES, more: Partial<TextEditorProps> = {}) {
  const controls = createRef<TextEditorControls>();
  const onChange = vi.fn();
  const input = { value: TEXT, onChange, name: "The text", language: "json" as const, places, controls, ...more };
  render(<Caller {...input} />);
  const view = EditorView.findFromDOM(screen.getByTestId("text-editor-text"));
  if (view === null) throw new Error("there is no editor");
  act(() => controls.current?.find());
  const panel = within(screen.getByTestId("text-editor-find"));
  const field = panel.getByRole<HTMLInputElement>("textbox", { name: "Find" });
  const press = (key: string, more: object = {}) => act(() => void fireEvent.keyDown(field, { key, ...more }));
  return {
    view,
    panel,
    field,
    onChange,
    press,
    type: (value: string) => act(() => void fireEvent.input(field, { target: { value } })),
    said: () => screen.getByTestId("text-editor-find-count").textContent,
    click: (name: string) => act(() => panel.getByRole("button", { name }).click()),
    /** What is gone to: the line, and what of it is selected. */
    at: () => {
      const { doc, selection } = view.state;
      const { from, to } = selection.main;
      return `${doc.lineAt(from).number}: ${doc.sliceString(from, to)}`;
    },
  };
}

describe("Find", () => {
  it("is opened by the caller's button, with the keyboard in its field", () => {
    const { field } = opened();
    expect(document.activeElement).toBe(field);
  });

  it("says how many there are, and then which one it is at", () => {
    const { type, press, said } = opened({});
    type("plum");
    expect(said()).toBe("3 found");
    press("Enter");
    expect(said()).toBe("1 of 3");
    press("Enter");
    expect(said()).toBe("2 of 3");
    press("Enter", { shiftKey: true });
    press("Enter", { shiftKey: true });
    expect(said()).toBe("3 of 3");
  });

  it("says that there is nothing, and stays where it is", () => {
    const { type, press, said, at } = opened();
    type("quince");
    expect(said()).toBe("Nothing found");
    const before = at();
    press("Enter");
    press("Enter", { shiftKey: true });
    expect(at()).toBe(before);
    type("");
    expect(said()).toBe("");
  });

  it("shows what replaces with a press, where a narrow panel puts it away", () => {
    const { panel } = opened();
    const more = panel.getByRole("button", { name: "Replace…" });
    const shown = () => screen.getByTestId("text-editor-find").classList.contains("ww-text-find-replaces");
    expect([shown(), more.getAttribute("aria-expanded")]).toEqual([false, "false"]);
    act(() => more.click());
    expect([shown(), more.getAttribute("aria-expanded")]).toEqual([true, "true"]);
    expect(document.activeElement).toBe(panel.getByRole("textbox", { name: "Replace" }));
    act(() => more.click());
    expect([shown(), more.getAttribute("aria-expanded")]).toEqual([false, "false"]);
  });

  it("takes a pattern that is not finished for nothing found", () => {
    const { type, panel, said } = opened();
    act(() => panel.getByRole("checkbox", { name: "Pattern" }).click());
    type("p(");
    expect(said()).toBe("Nothing found");
    type("p(lum|ear)");
    expect(said()).toBe("6 found");
  });

  it("finds a name that is drawn and stands nowhere in the text", () => {
    const { type, press, said, at, view } = opened();
    type("administrator");
    expect(said()).toBe("2 found");
    press("Enter");
    // Its line, with the caret behind it: a key writes no name.
    expect(at()).toBe("8: ");
    expect(said()).toBe("1 of 2");
    expect(view.contentDOM.querySelector(".ww-text-found-this")?.textContent).toContain("Administrator");
    expect(view.contentDOM.querySelectorAll(".ww-text-found")).toHaveLength(2);
    press("Enter");
    expect(at()).toBe("4: ");
    expect(said()).toBe("2 of 2");
    press("Enter", { shiftKey: true });
    expect(at()).toBe("8: ");
  });

  it("finds what is said after a name, as it is drawn", () => {
    const { type, said } = opened();
    type("jam a jar");
    expect(said()).toBe("1 found");
  });

  it("shows no name as found once it is closed", () => {
    const { type, press, view } = opened();
    type("administrator");
    press("Escape");
    expect(screen.queryByTestId("text-editor-find")).toBeNull();
    expect(view.contentDOM.querySelectorAll(".ww-text-found")).toHaveLength(0);
  });

  it("looks in the caller's part first, wherever the caret is, and then in the rest", () => {
    const { type, press, at, view } = opened();
    type("plum");
    const lines = () => {
      press("Enter");
      return at();
    };
    expect(lines()).toBe("7: plum");
    // The name at the same line, and then the other part.
    expect([lines(), lines(), lines(), lines()]).toEqual(["7: ", "3: plum", "3: Plum", "7: plum"]);
    // Somebody went elsewhere: the part comes first again.
    act(() => view.dispatch({ selection: { anchor: 5 } }));
    expect(lines()).toBe("7: plum");
    act(() => view.dispatch({ selection: { anchor: 5 } }));
    press("Enter", { shiftKey: true });
    expect(at()).toBe("7: ");
  });

  it("goes on from the caret within the part", () => {
    const { type, press, at, view } = opened();
    type("id");
    act(() => view.dispatch({ selection: { anchor: view.state.doc.line(8).from } }));
    press("Enter");
    expect(at()).toBe("9: id");
    act(() => view.dispatch({ selection: { anchor: view.state.doc.line(11).from } }));
    press("Enter");
    expect(at()).toBe("7: id");
  });

  it("goes to the rest of the text when the part has nothing", () => {
    const { type, press, at } = opened();
    type("says");
    press("Enter");
    expect(at()).toBe("3: says");
  });

  it("opens what is folded to show what it found there", () => {
    const { type, press, view } = opened({ ...PLACES, foldedAtFirst: [["other"]] });
    const folds = () => foldedRanges(view.state).size;
    expect(folds()).toBe(1);
    type("says");
    // Not while it is typed: only where somebody goes.
    expect(folds()).toBe(1);
    press("Enter");
    expect(folds()).toBe(0);
  });

  it("goes on with its keys while it is closed", () => {
    const { type, press, at, view } = opened();
    type("administrator");
    press("Escape");
    act(() => void fireEvent.keyDown(view.contentDOM, { key: "F3" }));
    expect(at()).toBe("8: ");
    act(() => void fireEvent.keyDown(view.contentDOM, { key: "F3", shiftKey: true }));
    expect(at()).toBe("4: ");
  });

  it("replaces what it is at and goes on, and leaves a name as it is", () => {
    const { type, click, panel, at, onChange, view } = opened();
    type("plum");
    act(() => void fireEvent.input(panel.getByRole("textbox", { name: "Replace" }), { target: { value: "fig" } }));
    click("Replace");
    expect(at()).toBe("7: plum");
    expect(onChange).not.toHaveBeenCalled();
    click("Next");
    expect(at()).toBe("7: ");
    click("Replace");
    // On a name there is nothing to replace: it goes on.
    expect(onChange).not.toHaveBeenCalled();
    expect(at()).toBe("3: plum");
    click("Replace");
    expect(view.state.doc.line(3).text).toContain('"id": "fig", "says": "Plum jam"');
    expect(at()).toBe("3: Plum");
    expect(onChange).toHaveBeenCalledTimes(1);
  });

  it("begins with what is selected in the text", () => {
    const { press, view, said } = opened();
    press("Escape");
    const from = TEXT.indexOf("pear");
    act(() => view.dispatch({ selection: { anchor: from, head: from + 4 } }));
    act(() => void fireEvent.keyDown(view.contentDOM, { key: "f", ctrlKey: true }));
    expect(screen.getByRole<HTMLInputElement>("textbox", { name: "Find" }).value).toBe("pear");
    expect(said()).toBe("2 of 2");
  });

  it("says a caller's own words", () => {
    const { type, said, panel } = opened(PLACES, { labels: { foundNothing: "Nichts gefunden", findNext: "Weiter" } });
    type("quince");
    expect(said()).toBe("Nichts gefunden");
    expect(panel.getByRole("button", { name: "Weiter" })).toBeDefined();
  });
});
