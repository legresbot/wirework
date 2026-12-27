/**
 * Two texts SIDE BY SIDE, on the page and to read (doc/ADR/0034-text-editor-widgets.md): what differs is marked, and two
 * buttons lead from one difference to the next. Nothing here writes, so there is no undo. Without the room for two it is
 * one text, what was there above what it became. Until both texts are there its place is kept, with nothing in it.
 *
 * It is CodeMirror's, as the editor is (text-editor.tsx): load this module with `import()`. Render-only: logic in
 * use-text-comparison and use-side-by-side.
 */
import { SideBySide } from "./side-by-side";
import { useTextComparison, type TextComparisonProps } from "./use-text-comparison";

export type { TextComparisonProps } from "./use-text-comparison";

const TEST_IDS = { panel: "text-comparison", parts: "text-comparison", compared: "text-comparison-compare-with" };

export function TextComparison(props: TextComparisonProps) {
  const { texts, language, labels, name } = useTextComparison(props);
  return (
    <section className="ww-text-comparison" aria-label={name}>
      {texts === undefined ? (
        <div className="ww-compare-sides" aria-busy="true" />
      ) : (
        <SideBySide
          {...texts}
          editor={undefined}
          language={language}
          differences={undefined}
          problem={undefined}
          labels={labels}
          testIds={TEST_IDS}
        />
      )}
    </section>
  );
}
