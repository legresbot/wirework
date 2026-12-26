/**
 * The structure's text editor — the module `PageStructure` loads when the text is first shown
 * (doc/ADR/0033-page-structure-as-text.md): CodeMirror travels in a chunk of its own, so a page nobody customizes
 * costs nothing more (doc/ADR/0018-lazy-widgets.md). Under the text it says how many places differ from the saved
 * layout, and leads from one to the next. Render-only: logic in use-code-mirror.
 */
import { ArrowDownOutlined } from "@ant-design/icons";
import { Button } from "antd";
import { counted } from "./customize-texts";
import { useCodeMirror, type CodeMirrorInput } from "./use-code-mirror";

/** Found in this chunk and in no other: what the bundle check looks for (scripts/check-bundle.mjs). */
const CHUNK_MARK = "ww-structure-editor-chunk";

export default function StructureEditor(props: CodeMirrorInput) {
  const { labels } = props;
  const { parent, differences, showNext } = useCodeMirror(props);
  return (
    <>
      <div ref={parent} className="ww-structure-editor" data-chunk={CHUNK_MARK} />
      <div className="ww-structure-differences">
        {/* Always there, a live region: what comes and goes is not announced when it comes. */}
        <span role="status" data-testid="structure-differences">
          {differences === 0 ? null : counted(differences, labels.difference, labels.differences)}
        </span>
        {differences === 0 ? null : (
          <Button size="small" icon={<ArrowDownOutlined />} data-testid="structure-next" onClick={showNext}>
            {labels.nextDifference}
          </Button>
        )}
      </div>
    </>
  );
}
