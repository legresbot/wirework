/**
 * The structure's text editor — the module `PageStructure` loads when the text is first shown
 * (doc/ADR/0033-page-structure-as-text.md): CodeMirror travels in a chunk of its own, so a page nobody customizes
 * costs nothing more (doc/ADR/0018-lazy-widgets.md). Under the text it says how many places differ from the saved
 * layout, and leads from one to the next; over it, when it is asked for, the two stand side by side. Render-only:
 * logic in use-code-mirror.
 */
import { CompareDialog } from "./compare-dialog";
import { Differences } from "./structure-differences";
import { useCodeMirror, type CodeMirrorInput } from "./use-code-mirror";

/** Found in this chunk and in no other: what the bundle check looks for (scripts/check-bundle.mjs). */
const CHUNK_MARK = "ww-structure-editor-chunk";

export interface StructureEditorProps extends Omit<CodeMirrorInput, "invalid"> {
  /** Why the page cannot take the text as it is, in words. */
  problem: string | undefined;
  /** The comparison side by side is open. */
  comparing: boolean;
  onStopComparing: () => void;
}

export default function StructureEditor({ problem, comparing, onStopComparing, ...input }: StructureEditorProps) {
  const { labels, saved } = input;
  const { parent, differences, showNext, editor } = useCodeMirror({ ...input, invalid: problem !== undefined });
  return (
    <>
      <div ref={parent} className="ww-structure-editor ww-changes" data-chunk={CHUNK_MARK} />
      <Differences testId="structure-differences" differences={differences} labels={labels} onNext={showNext} />
      <CompareDialog
        open={comparing}
        onClose={onStopComparing}
        editor={editor}
        saved={saved}
        differences={differences}
        problem={problem}
        labels={labels}
      />
    </>
  );
}
