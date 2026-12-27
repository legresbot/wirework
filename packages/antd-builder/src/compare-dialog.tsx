/**
 * The page's structure SIDE BY SIDE with the saved layout, in a dialog — render-only
 * (doc/ADR/0033-page-structure-as-text.md, "Side by side"): what is saved on the left, the text as it is now on the
 * right, a button between them for each group of lines to put back. The dialog is as large as somebody pulls it.
 * Logic in use-side-by-side and use-resizable.
 */
import { useId } from "react";
import { Modal } from "antd";
import { DifferencesBar } from "./structure-differences";
import type { Differences, Labels } from "./structure-marks";
import type { TextEditor } from "./use-code-mirror";
import { EDGES, useResizable } from "./use-resizable";
import { useSideBySide } from "./use-side-by-side";

export interface CompareDialogProps {
  open: boolean;
  onClose: () => void;
  /** The editor under the dialog, whose text this is. */
  editor: TextEditor;
  /** The text as it is saved. */
  saved: string;
  /** What differs: the editor's own count, since the caret is in the same place in both. */
  differences: Differences;
  /** Why the page cannot take the text as it is, in words. */
  problem: string | undefined;
  labels: Labels;
}

function SideBySide({ editor, saved, differences, problem, labels }: Omit<CompareDialogProps, "open" | "onClose">) {
  const problemId = useId();
  const invalid = problem !== undefined;
  const { parent, narrow, actions, bringBackButton } = useSideBySide({
    editor,
    saved,
    labels,
    invalid,
    describedBy: problemId,
  });
  return (
    <div className="ww-compare-panel" data-testid="structure-compare">
      <DifferencesBar
        testId="structure-compare-differences"
        differences={differences}
        labels={labels}
        actions={actions}
        bringBackButton={bringBackButton}
      />
      {/* Over the sides their names; over one text what its signs mean. */}
      <div className={narrow ? "ww-compare-signs" : "ww-compare-heads"}>
        <span>{labels.savedSide}</span>
        <span>{labels.nowSide}</span>
      </div>
      <div ref={parent} className="ww-compare-sides ww-changes" />
      {/* Always there: a line that comes and goes is not announced when it comes. */}
      <p id={problemId} className="ww-structure-problem" role="status" data-testid="structure-compare-problem">
        {problem}
      </p>
    </div>
  );
}

/** Where it is and how large until somebody pulls it: the stylesheet's to say, by how large the window is. */
const FIRST = { width: "var(--ww-compare-width)", style: { top: "var(--ww-compare-top)", paddingBottom: 0 } };

export function CompareDialog({ open, onClose, labels, ...comparison }: CompareDialogProps) {
  const { box, grip, element, bringIntoSight } = useResizable();
  return (
    <Modal
      open={open}
      onCancel={onClose}
      afterOpenChange={(shown) => {
        if (shown) bringIntoSight();
      }}
      // The button that opened it takes no focus once nothing differs any more; the text does.
      afterClose={comparison.editor.refocus}
      title={labels.compareTitle}
      footer={null}
      destroyOnHidden
      // It stands at once: lines are measured, and edges pulled, at the size they have.
      transitionName=""
      className="ww-compare"
      classNames={{ container: "ww-compare-box", title: "ww-compare-title", body: "ww-compare-body" }}
      {...(box === undefined
        ? FIRST
        : {
            width: box.width,
            style: { top: box.top, left: box.left, margin: 0, maxWidth: "none", paddingBottom: 0 },
            styles: { container: { height: box.height } },
          })}
      modalRender={(dialog) => (
        <div ref={element} data-resizable="">
          {dialog}
        </div>
      )}
    >
      <SideBySide {...comparison} labels={labels} />
      {EDGES.map((edge) =>
        edge === "se" ? (
          <button
            key={edge}
            type="button"
            className="ww-compare-grip"
            data-testid="structure-compare-grip"
            data-edge={edge}
            aria-label={labels.resize}
            title={labels.resize}
            {...grip(edge)}
          />
        ) : (
          <div
            key={edge}
            className="ww-compare-grip"
            data-testid="structure-compare-grip"
            data-edge={edge}
            {...grip(edge)}
          />
        ),
      )}
    </Modal>
  );
}
