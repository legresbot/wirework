/**
 * One text in two views (doc/ADR/0033-page-structure-as-text.md, "Side by side"): what is done in one is done in the
 * other as it was done, and as the same step for Undo — the two never hold different texts.
 */
import { history, undo } from "@codemirror/commands";
import { ensureSyntaxTree } from "@codemirror/language";
import { EditorState } from "@codemirror/state";
import { EditorView } from "@codemirror/view";
import { afterEach, describe, expect, it } from "vitest";
import { groupsIn, changeMarks, putBack } from "../marks";
import { shownText, tells } from "../use-code-mirror";
import { DEFAULT_TEXT_LABELS as labels } from "../labels";

const json = shownText("json", () => true);
const putsBack = { testId: "undo", onPutBack: () => undefined };
const views: EditorView[] = [];
afterEach(() => views.splice(0).forEach((view) => view.destroy()));

/** The editor, with a history and the marks, and the dialog's side, which has neither: each told of the other. */
function twoViews(doc: string, saved = doc) {
  const main: EditorView = new EditorView({
    state: EditorState.create({
      doc,
      extensions: [
        json,
        history(),
        changeMarks({ original: saved, labels: () => labels, putsBack }),
        tells(() => side),
      ],
    }),
  });
  const side: EditorView = new EditorView({
    state: EditorState.create({ doc, extensions: [json, tells(() => main)] }),
  });
  views.push(main, side);
  return { main, side };
}

/** One key as CodeMirror takes it: a character typed where the caret is. */
const typed = (view: EditorView, text: string) =>
  view.dispatch({ ...view.state.replaceSelection(text), userEvent: "input.type", scrollIntoView: true });

describe("one text in two views", () => {
  it("regression: a brace typed in the dialog of a long text is indented once, not again in the editor", () => {
    const cells = Array.from({ length: 4000 }, (_, index) => ({ id: `cell-${index}`, widget: "counter", x: 0, y: 1 }));
    const text = JSON.stringify({ engine: "list", cells }, null, 2);
    const { main, side } = twoViews(text);
    // The editor has read its text to the end by now; the dialog has only just opened.
    ensureSyntaxTree(main.state, text.length, 10_000);
    const { to } = side.state.doc.lineAt(text.length - 40);
    side.dispatch({ changes: { from: to, insert: "\n" }, selection: { anchor: to + 1 } });
    typed(side, "}");
    typed(side, ",");
    expect(main.state.doc.toString()).toBe(side.state.doc.toString());
  });

  it("takes what is typed in either, and the caret with it", () => {
    const { main, side } = twoViews("[]");
    side.dispatch({ selection: { anchor: 1 } });
    typed(side, "1");
    expect(main.state.doc.toString()).toBe("[1]");
    expect(main.state.selection.main.head).toBe(2);
    typed(main, ",2");
    expect(side.state.doc.toString()).toBe("[1,2]");
  });

  it("makes a group put back in the dialog one step of its own, though something is typed right after it", () => {
    const saved = '{\n  "a": 1,\n  "b": 2\n}';
    const { main, side } = twoViews(saved.replace("1", "10"), saved);
    const [group] = groupsIn(main.state);
    if (group === undefined) throw new Error("nothing differs");
    side.dispatch(putBack(side.state, main.state.toText(saved), group));
    typed(side, " ");
    undo(main);
    expect(main.state.doc.toString()).toBe(saved);
    undo(main);
    expect(main.state.doc.toString()).toBe(saved.replace("1", "10"));
    expect(side.state.doc.toString()).toBe(main.state.doc.toString());
  });
});
