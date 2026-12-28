/**
 * The text of an editor SIDE BY SIDE with the one it is compared with, in a dialog over it — render-only
 * (doc/ADR/0033-page-structure-as-text.md, "Side by side"). The dialog is as large as somebody pulls it: logic in
 * use-resizable.
 */
import { Modal } from "antd";
import { SideBySide, type SideBySideProps } from "./side-by-side";
import type { TextTestIds } from "./test-ids";
import type { EditorHandle } from "./use-code-mirror";
import { EDGES, useResizable } from "./use-resizable";

export interface CompareDialogProps extends Omit<SideBySideProps, "editor" | "testIds"> {
  open: boolean;
  onClose: () => void;
  /** The editor under the dialog, whose text this is. */
  editor: EditorHandle;
  testIds: TextTestIds;
}

/** Where it is and how large until somebody pulls it: the stylesheet's to say, by how large the window is. */
const FIRST = { width: "var(--ww-compare-width)", style: { top: "var(--ww-compare-top)", paddingBottom: 0 } };

export function CompareDialog({ open, onClose, testIds, ...comparison }: CompareDialogProps) {
  const { labels } = comparison;
  const { parts, compared } = testIds;
  const { box, grip, element, bringIntoSight } = useResizable();
  return (
    <Modal
      open={open}
      onCancel={onClose}
      afterOpenChange={(shown) => {
        if (shown) bringIntoSight();
      }}
      // The button that opened it takes no focus once nothing differs any more; the text does.
      afterClose={comparison.editor.resume}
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
      <SideBySide {...comparison} testIds={{ panel: `${parts}-compare`, parts, compared }} />
      {EDGES.map((edge) =>
        edge === "se" ? (
          <button
            key={edge}
            type="button"
            className="ww-compare-grip"
            data-testid={`${parts}-compare-grip`}
            data-edge={edge}
            aria-label={labels.resize}
            title={labels.resize}
            {...grip(edge)}
          />
        ) : (
          <div
            key={edge}
            className="ww-compare-grip"
            data-testid={`${parts}-compare-grip`}
            data-edge={edge}
            {...grip(edge)}
          />
        ),
      )}
    </Modal>
  );
}
