/**
 * The structure's text editor — the module `PageStructure` loads when the text is first shown
 * (doc/ADR/0033-page-structure-as-text.md): CodeMirror travels in a chunk of its own, so a page nobody customizes
 * costs nothing more (doc/ADR/0018-lazy-widgets.md). Above the text it says how many places differ from the saved
 * layout, and leads from one to the next; over it, when it is asked for, the two stand side by side — not before there
 * is a text to compare. Render-only: logic in use-code-mirror.
 */
import { useMemo } from "react";
import { CompareDialog } from "./compare-dialog";
import { DifferencesBar } from "./structure-differences";
import type { Differences } from "./structure-marks";
import { DEFAULT_STRUCTURE_LABELS, type StructureLabels } from "./structure-texts";
import { useCodeMirror, type CodeMirrorInput } from "./use-code-mirror";

/** Found in this chunk and in no other: what the bundle check looks for (scripts/check-bundle.mjs). */
const CHUNK_MARK = "ww-structure-editor-chunk";

/** Until the editor is drawn: its place, with nothing in it to go to. */
const NONE_YET: Differences = { count: 0, current: undefined, undone: false };

export interface StructureEditorProps extends Omit<CodeMirrorInput, "invalid" | "labels"> {
  /** A host's own words, over the defaults (English). */
  labels?: Partial<StructureLabels> | undefined;
  /** Why the page cannot take the text as it is, in words. */
  problem: string | undefined;
  /** The comparison side by side is open. */
  comparing: boolean;
  onStopComparing: () => void;
}

export default function StructureEditor({
  labels: own,
  problem,
  comparing,
  onStopComparing,
  ...input
}: StructureEditorProps) {
  const labels = useMemo(() => ({ ...DEFAULT_STRUCTURE_LABELS, ...own }), [own]);
  const { parent, differences, actions, bringBackButton, editor } = useCodeMirror({
    ...input,
    labels,
    invalid: problem !== undefined,
  });
  return (
    <div className="ww-structure-text">
      <DifferencesBar
        testId="structure-differences"
        differences={differences ?? NONE_YET}
        labels={labels}
        actions={actions}
        bringBackButton={bringBackButton}
      />
      <div ref={parent} className="ww-structure-editor ww-changes" data-chunk={CHUNK_MARK} />
      <CompareDialog
        open={comparing && differences !== undefined}
        onClose={onStopComparing}
        editor={editor}
        saved={input.saved}
        differences={differences ?? NONE_YET}
        problem={problem}
        labels={labels}
      />
    </div>
  );
}
