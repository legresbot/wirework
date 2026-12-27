/**
 * useEditHistory — the open session's changes as a person counts them: one press is one change, whatever the layout
 * library reports in answer to it; Undo takes one back and Redo brings it again; an echo of either is no change.
 */
import { act, renderHook } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { Op } from "../page-edits";
import type { EditableTrees } from "../use-commit";
import { useEditHistory } from "../use-edit-history";

const NOTHING: EditableTrees = { viewModels: { pages: {}, widgets: {} }, userViewModels: {} };
/** An op that writes its name down after the ones before it. */
const writes =
  (name: string): Op =>
  (trees) => ({
    ...trees,
    viewModels: { ...trees.viewModels, widgets: { said: `${String(trees.viewModels.widgets["said"] ?? "")}${name}` } },
  });

function setup() {
  const hook = renderHook(() => useEditHistory());
  const { result } = hook;
  /** What the page would show, and the changes a person counts. */
  const state = () => {
    const shown = (result.current.steps ?? []).reduce((trees, { op }) => op(trees), NOTHING);
    return { said: shown.viewModels.widgets["said"] ?? "", changes: result.current.steps?.length };
  };
  const press = (act_: () => void, event = "pointerdown") =>
    act(() => {
      window.dispatchEvent(new Event(event));
      act_();
    });
  return { ...hook, state, press };
}

describe("useEditHistory", () => {
  it("keeps nothing without a session", () => {
    const { result, state } = setup();
    act(() => result.current.push(writes("a")));
    act(() => result.current.report(writes("b")));
    act(() => result.current.undo());
    expect(state()).toEqual({ said: "", changes: undefined });
    expect(result.current.canUndo).toBe(false);
  });

  it("takes the last change back and leaves the others, and brings it again", () => {
    const { result, state, press } = setup();
    act(() => result.current.begin());
    for (const name of ["a", "b", "c"]) press(() => result.current.push(writes(name)));
    press(() => result.current.undo());
    expect(state()).toEqual({ said: "ab", changes: 2 });
    press(() => result.current.redo());
    expect(state()).toEqual({ said: "abc", changes: 3 });
    expect(result.current.canRedo).toBe(false);
  });

  it("lets what was taken back go with the next change", () => {
    const { result, state, press } = setup();
    act(() => result.current.begin());
    press(() => result.current.push(writes("a")));
    press(() => result.current.undo());
    expect(result.current.canRedo).toBe(true);
    press(() => result.current.push(writes("b")));
    expect(result.current.canRedo).toBe(false);
    press(() => result.current.redo());
    expect(state()).toEqual({ said: "b", changes: 1 });
  });

  it("counts what the layout reports in answer to a press as that press's one change, and one Undo takes back both", () => {
    const { result, state, press } = setup();
    act(() => result.current.begin());
    press(() => result.current.push(writes("hidden")));
    // The library closes the gap: after the render, in the same press.
    act(() => result.current.report(writes("+closed")));
    expect(state()).toEqual({ said: "hidden+closed", changes: 1 });
    press(() => result.current.undo());
    expect(state()).toEqual({ said: "", changes: 0 });
  });

  it("counts a drag that is reported in steps as one change, and the next drag as another", () => {
    const { result, state, press } = setup();
    act(() => result.current.begin());
    press(() => result.current.report(writes("1")));
    act(() => result.current.report(writes("2")));
    expect(state()).toEqual({ said: "12", changes: 1 });
    press(() => result.current.report(writes("3")));
    expect(state()).toEqual({ said: "123", changes: 2 });
  });

  it.each(["pointerdown", "keydown"])("takes the library's echo of an Undo or a Redo for no change (%s)", (event) => {
    const { result, state, press } = setup();
    act(() => result.current.begin());
    press(() => result.current.push(writes("a")), event);
    press(() => result.current.undo(), event);
    act(() => result.current.report(writes("echo")));
    expect(state()).toEqual({ said: "", changes: 0 });
    expect(result.current.canRedo).toBe(true);
    press(() => result.current.redo(), event);
    act(() => result.current.report(writes("echo")));
    expect(state()).toEqual({ said: "a", changes: 1 });
    // The next press is the person's own again.
    press(() => result.current.report(writes("b")), event);
    expect(state()).toEqual({ said: "ab", changes: 2 });
  });

  it("counts every report where no press was seen: a script's change is nobody's answer", () => {
    const { result, state } = setup();
    act(() => result.current.begin());
    act(() => result.current.push(writes("a")));
    act(() => result.current.report(writes("b")));
    expect(state()).toEqual({ said: "ab", changes: 2 });
  });

  it("starts over with the next session", () => {
    const { result, state, press } = setup();
    act(() => result.current.begin());
    press(() => result.current.push(writes("a")));
    press(() => result.current.undo());
    act(() => result.current.end());
    act(() => result.current.begin());
    expect(state()).toEqual({ said: "", changes: 0 });
    expect(result.current.canRedo).toBe(false);
  });
});
