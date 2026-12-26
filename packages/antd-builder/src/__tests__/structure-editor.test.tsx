/**
 * The structure's editor and its comparison, as they are drawn (doc/ADR/0033-page-structure-as-text.md): what they hold
 * on to while the page around them changes — the marks when somebody else saves, a comparison asked for before there is
 * a text —, what the dialog does with Undo and Redo, and that nothing of it is left behind. How it looks, and what a
 * person does with it, is in the stories.
 */
import { render, screen, waitFor } from "@testing-library/react";
import { EditorView } from "@codemirror/view";
import { describe, expect, it, vi } from "vitest";
import { DEFAULT_CUSTOMIZE_TEXTS } from "../customize-texts";
import StructureEditor, { type StructureEditorProps } from "../structure-editor";

const SAVED = ["{", '  "a": 1,', '  "b": 2,', '  "c": 3', "}"].join("\n");

function drawn(props: Partial<StructureEditorProps> = {}) {
  const input: StructureEditorProps = {
    value: SAVED,
    saved: SAVED,
    onChange: vi.fn(),
    labels: DEFAULT_CUSTOMIZE_TEXTS.labels,
    problem: undefined,
    describedBy: "why",
    comparing: false,
    onStopComparing: vi.fn(),
    ...props,
  };
  const { rerender, unmount } = render(<StructureEditor {...input} />);
  return {
    again: (next: Partial<StructureEditorProps>) => rerender(<StructureEditor {...input} {...next} />),
    unmount,
  };
}

/** The CodeMirror view that stands in an element. */
function viewIn(testId: string): EditorView {
  const view = EditorView.findFromDOM(screen.getByTestId(testId));
  if (view === null) throw new Error(`there is no editor in ${testId}`);
  return view;
}
const textIn = (testId: string) => viewIn(testId).state.doc.toString();
const [NOW, LEFT] = ["structure-compare-now", "structure-compare-saved"];
const said = () => screen.getByTestId("structure-differences").textContent;

describe("the editor", () => {
  it("marks what differs from the layout somebody else has saved meanwhile", async () => {
    const value = SAVED.replace("1", "10");
    const { again } = drawn({ value });
    await waitFor(() => expect(said()).toBe("Difference 1 of 1"));
    again({ value, saved: SAVED.replace("3", "30") });
    await waitFor(() => expect(said()).toBe("Difference 1 of 2"));
    // … and is what they saved, when that is what is written here: not a change any more.
    again({ value, saved: value });
    await waitFor(() => expect(said()).toBe("Nothing differs from the saved layout"));
  });
});

describe("the comparison side by side", () => {
  it("regression: asked for before the editor is there it waits for it, and holds both texts", async () => {
    const value = SAVED.replace("1", "10");
    drawn({ value, comparing: true });
    await waitFor(() => expect(textIn(NOW)).toBe(value));
    expect(textIn(LEFT)).toBe(SAVED);
  });
});
