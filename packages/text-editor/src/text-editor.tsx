/**
 * The TEXT EDITOR (doc/ADR/0034-text-editor-widgets.md): a text to write in, with line numbers, folding, search and its
 * language's colours. Given another text to compare with, it says above the text how many places differ and leads from
 * one to the next, marks them, has an undo for each, and shows the two side by side in a dialog when that is asked for —
 * not before there is a text to compare.
 *
 * It is CODEMIRROR's: whoever shows it loads this module with `import()`, so that a page without an editor downloads
 * nothing of it (doc/ADR/0018-lazy-widgets.md). Render-only: logic in use-text-editor and use-code-mirror.
 */
import { CompareDialog } from "./compare-dialog";
import { DifferencesBar } from "./differences-bar";
import { useTextEditor, type TextEditorProps } from "./use-text-editor";

export type { TextEditorControls, TextEditorProps } from "./use-text-editor";

export function TextEditor(props: TextEditorProps) {
  const { parent, differences, nothing, actions, bringBackButton, editor, compares, compare, dialog, ...said } =
    useTextEditor(props);
  const { labels, problem, ownProblem, testIds } = said;
  const { parts } = testIds;
  return (
    <>
      <div className="ww-text-editor" data-testid={parts}>
        {compares ? (
          <DifferencesBar
            testIds={{ count: `${parts}-differences`, parts }}
            differences={differences}
            nothing={nothing}
            labels={labels}
            actions={actions}
            bringBackButton={bringBackButton}
            onCompare={compare}
          />
        ) : null}
        {props.above}
        <div ref={parent} className="ww-text-code ww-changes" />
      </div>
      {ownProblem === undefined ? null : (
        // Always there: a line that comes and goes is not announced when it comes.
        <p id={ownProblem} className="ww-text-problem" role="status" data-testid={`${parts}-problem`}>
          {problem}
        </p>
      )}
      {dialog === undefined ? null : (
        <CompareDialog
          {...dialog}
          editor={editor}
          differences={differences}
          problem={problem}
          labels={labels}
          testIds={testIds}
        />
      )}
    </>
  );
}
