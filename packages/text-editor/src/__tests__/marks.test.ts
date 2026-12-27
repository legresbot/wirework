/**
 * What is done with a text's changes beside marking them (doc/ADR/0033-page-structure-as-text.md, "What changed"): the
 * way from one to the next and back, which of them the caret is in, the last one undone brought back, and the removed
 * lines, which are looked at and never written in.
 */
import { defaultKeymap, history, redo, undo } from "@codemirror/commands";
import { getOriginalDoc } from "@codemirror/merge";
import { EditorState } from "@codemirror/state";
import { EditorView, keymap } from "@codemirror/view";
import { fireEvent } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_TEXT_LABELS } from "../labels";
import { changeMarks, differencesIn, groupsIn, putBackIn, showGroup, undoKeys } from "../marks";

const SAVED = ["{", '  "a": 1,', '  "b": 2,', '  "c": 3,', '  "d": 4,', '  "e": 5', "}"].join("\n");
/** "a" changed, "c" taken out, "e" changed. */
const NOW = ["{", '  "a": 10,', '  "b": 2,', '  "d": 4,', '  "e": 50', "}"].join("\n");

const views: EditorView[] = [];
afterEach(() => views.splice(0).forEach((view) => view.destroy()));

function editor(doc = NOW, { saved = SAVED, folded = false } = {}) {
  const onPutBack = vi.fn();
  const marks = changeMarks({
    original: saved,
    labels: () => DEFAULT_TEXT_LABELS,
    putsBack: { testId: "undo", onPutBack },
    folded,
  });
  const view = new EditorView({
    parent: document.body,
    state: EditorState.create({ doc, extensions: [history(), marks, keymap.of(defaultKeymap), undoKeys(undo, redo)] }),
  });
  views.push(view);
  return { view, onPutBack };
}
const said = (view: EditorView) => differencesIn(view.state);
const line = (view: EditorView) => view.state.doc.lineAt(view.state.selection.main.head).text;
const typed = (view: EditorView, text: string) =>
  view.dispatch({ ...view.state.replaceSelection(text), userEvent: "input.type" });
function putBackTheOne(view: EditorView, at: number) {
  const group = groupsIn(view.state)[at];
  if (group === undefined) throw new Error("there is no such group");
  putBackIn(view, getOriginalDoc(view.state), group);
}

describe("the way from one difference to another", () => {
  it("goes to the next, and from the last to the first, and says which it is", () => {
    const { view } = editor();
    expect(said(view)).toEqual({ count: 3, current: undefined, undone: false });
    const seen = [1, 2, 3, 4].map(() => {
      showGroup(view, "next");
      return [said(view).current, line(view)];
    });
    expect(seen).toEqual([
      [1, '  "a": 10,'],
      [2, '  "d": 4,'],
      [3, '  "e": 50'],
      [1, '  "a": 10,'],
    ]);
  });

  it("goes to the one before, and from the first to the last", () => {
    const { view } = editor();
    const seen = [1, 2, 3, 4].map(() => {
      showGroup(view, "previous");
      return said(view).current;
    });
    expect(seen).toEqual([3, 2, 1, 3]);
  });

  it("goes on from the caret where it is between two", () => {
    const { view } = editor();
    const between = NOW.indexOf('"b"');
    view.dispatch({ selection: { anchor: between } });
    expect(said(view).current).toBeUndefined();
    showGroup(view, "next");
    expect(said(view).current).toBe(2);
    view.dispatch({ selection: { anchor: between } });
    showGroup(view, "previous");
    expect(said(view).current).toBe(1);
  });

  it("does nothing where nothing differs", () => {
    const { view } = editor(SAVED);
    showGroup(view, "next");
    showGroup(view, "previous");
    expect(view.state.selection.main.head).toBe(0);
    expect(said(view)).toEqual({ count: 0, current: undefined, undone: false });
  });
});

describe("the last difference undone", () => {
  it("can be brought back until something else is done — and again when that is taken back", () => {
    const { view } = editor();
    expect(said(view).undone).toBe(false);
    putBackTheOne(view, 1);
    expect(said(view)).toMatchObject({ count: 2, undone: true });
    typed(view, " ");
    expect(said(view).undone).toBe(false);
    undo(view);
    expect(said(view).undone).toBe(true);
    undo(view);
    expect(said(view)).toMatchObject({ count: 3, undone: false });
    expect(view.state.doc.toString()).toBe(NOW);
    redo(view);
    expect(said(view)).toMatchObject({ count: 2, undone: true });
  });

  it("is not what Undo takes back once something was written in its place", () => {
    const { view } = editor();
    putBackTheOne(view, 1);
    undo(view);
    typed(view, " ");
    expect(said(view).undone).toBe(false);
  });

  it("is brought back one after the other", () => {
    const { view } = editor();
    putBackTheOne(view, 2);
    putBackTheOne(view, 0);
    undo(view);
    expect(said(view)).toMatchObject({ count: 2, undone: true });
    undo(view);
    expect(said(view)).toMatchObject({ count: 3, undone: false });
  });

  it("regression: comes back where the caret is, not where somebody wrote before", () => {
    const { view } = editor();
    view.dispatch({ selection: { anchor: NOW.length } });
    putBackTheOne(view, 0);
    undo(view);
    expect(line(view)).toBe('  "a": 10,');
  });
});

describe("the lines that were removed", () => {
  /** A press on the first of them that stand at a group: the keyboard is there then. */
  function pressed(view: EditorView, at: number) {
    const removed = view.contentDOM.querySelectorAll<HTMLElement>(".cm-deletedChunk")[at];
    const row = removed?.querySelector(".cm-deletedLine");
    if (removed === undefined || row === null || row === undefined) throw new Error("nothing was removed");
    fireEvent.mouseDown(row);
    return removed;
  }

  it("regression: take the press on them away from the text, so that a key changes nothing", () => {
    const { view } = editor();
    view.focus();
    const removed = pressed(view, 1);
    expect(document.activeElement).toBe(removed);
    for (const key of ["Backspace", "Enter", "x"]) fireEvent.keyDown(removed, { key });
    expect(view.state.doc.toString()).toBe(NOW);
  });

  // A browser says the letter that is written, and with `keyCode` the Latin one of the key where that is none.
  it.each([
    ["Latin", { key: "z" }, { key: "y" }],
    ["Russian", { key: "я", keyCode: 90 }, { key: "н", keyCode: 89 }],
  ])("regression: leave Undo and Redo to the text, which has the keyboard once they are gone: %s keys", (_, z, y) => {
    const { view } = editor(SAVED);
    const [from, to] = [SAVED.indexOf('  "c"'), SAVED.indexOf('  "d"')];
    view.dispatch({ changes: { from, to }, userEvent: "delete.selection" });
    typed(view, "!");
    const both = view.state.doc.toString();
    // Where a French keyboard has its W, others have Z: it is the letter that counts, not the place.
    fireEvent.keyDown(pressed(view, 0), { key: "w", code: "KeyZ", keyCode: 87, ctrlKey: true });
    expect(view.state.doc.toString()).toBe(both);
    const undoKey = () => fireEvent.keyDown(pressed(view, 0), { ...z, ctrlKey: true });
    undoKey();
    expect(view.state.doc.toString()).not.toBe(both);
    fireEvent.keyDown(pressed(view, 0), { ...y, ctrlKey: true });
    expect(view.state.doc.toString()).toBe(both);
    undoKey();
    undoKey();
    expect(view.state.doc.toString()).toBe(SAVED);
    expect(view.hasFocus).toBe(true);
  });

  it("tell whoever drew them that a group was put back by its button", () => {
    const { view, onPutBack } = editor();
    view.contentDOM.querySelectorAll<HTMLElement>(".ww-text-undo")[1]?.click();
    expect(onPutBack).toHaveBeenCalledOnce();
    expect(said(view)).toMatchObject({ count: 2, undone: true });
  });
});

describe("the lines that are put away", () => {
  const LONG = Array.from({ length: 60 }, (_, at) => `line ${at + 1}`).join("\n");
  function folded() {
    const { view } = editor(LONG.replace("line 60", "the last"), { saved: LONG, folded: true });
    const row = view.contentDOM.querySelector<HTMLElement>(".cm-collapsedLines");
    if (row === null) throw new Error("nothing is put away");
    return { view, row, text: view.state.doc.toString() };
  }
  const shown = (view: EditorView) => view.contentDOM.querySelectorAll(".cm-line").length;

  it.each(["Enter", " "])(
    "regression: are opened with the keyboard, which is at the first of them then (%o)",
    async (key) => {
      const { view, row, text } = folded();
      expect(shown(view)).toBeLessThan(12);
      await vi.waitFor(() => expect(row.tabIndex).toBe(0));
      row.focus();
      fireEvent.keyDown(row, { key });
      expect(view.contentDOM.querySelector(".cm-collapsedLines")).toBeNull();
      expect(line(view)).toBe("line 1");
      expect(view.hasFocus).toBe(true);
      expect(view.state.doc.toString()).toBe(text);
    },
  );

  it("take no other key for the text, but Undo", () => {
    const { view, row, text } = folded();
    for (const key of ["Backspace", "Delete", "x"]) fireEvent.keyDown(row, { key });
    expect(view.state.doc.toString()).toBe(text);
    view.dispatch({ selection: { anchor: text.length } });
    typed(view, "!");
    fireEvent.keyDown(row, { key: "z", ctrlKey: true });
    expect(view.state.doc.toString()).toBe(text);
  });
});
