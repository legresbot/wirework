/**
 * What is done with a text's changes beside marking them (doc/ADR/0033-page-structure-as-text.md, "What changed"): the
 * way from one to the next and back, which of them the caret is in, the last one undone brought back, and the removed
 * lines, which are looked at and never written in.
 */
import { history, redo, undo } from "@codemirror/commands";
import { getOriginalDoc } from "@codemirror/merge";
import { EditorState } from "@codemirror/state";
import { EditorView } from "@codemirror/view";
import { afterEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_CUSTOMIZE_TEXTS } from "../customize-texts";
import { changeMarks, differencesIn, groupsIn, putBackIn, showGroup } from "../structure-marks";

const SAVED = ["{", '  "a": 1,', '  "b": 2,', '  "c": 3,', '  "d": 4,', '  "e": 5', "}"].join("\n");
/** "a" changed, "c" taken out, "e" changed. */
const NOW = ["{", '  "a": 10,', '  "b": 2,', '  "d": 4,', '  "e": 50', "}"].join("\n");

const views: EditorView[] = [];
afterEach(() => views.splice(0).forEach((view) => view.destroy()));

function editor(doc = NOW) {
  const onPutBack = vi.fn();
  const marks = changeMarks({ saved: SAVED, labels: () => DEFAULT_CUSTOMIZE_TEXTS.labels, onPutBack });
  const view = new EditorView({
    parent: document.body,
    state: EditorState.create({ doc, extensions: [history(), marks] }),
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
  const press = (element: Element) =>
    element.dispatchEvent(new MouseEvent("mousedown", { bubbles: true, cancelable: true }));

  it("regression: take the press on them away from the text, so that a key changes nothing", () => {
    const { view } = editor();
    view.focus();
    const removed = view.contentDOM.querySelectorAll(".cm-deletedChunk")[1];
    const [row] = removed?.querySelectorAll(".cm-deletedLine") ?? [];
    if (row === undefined) throw new Error("nothing was removed");
    expect(press(row)).toBe(false);
    expect(document.activeElement).toBe(removed);
    for (const key of ["Backspace", "Enter", "x"]) {
      document.activeElement?.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }));
    }
    expect(view.state.doc.toString()).toBe(NOW);
  });

  it("tell whoever drew them that a group was put back by its button", () => {
    const { view, onPutBack } = editor();
    view.contentDOM.querySelectorAll<HTMLElement>(".ww-structure-undo")[1]?.click();
    expect(onPutBack).toHaveBeenCalledOnce();
    expect(said(view)).toMatchObject({ count: 2, undone: true });
  });
});
