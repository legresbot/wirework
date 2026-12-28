/**
 * A text SIDE BY SIDE with the one it is compared with — render-only (doc/ADR/0033-page-structure-as-text.md, "Side by
 * side"): the buttons that lead from one difference to the next, the names of the two, and the two themselves. Over an
 * editor (compare-dialog.tsx) the text is changed here as well; without one (text-comparison.tsx) it is only shown.
 * Logic in use-side-by-side.
 */
import { useId, useMemo } from "react";
import { DifferencesBar } from "./differences-bar";
import type { Differences } from "./marks";
import { NoText } from "./no-text";
import { useSideBySide, type SideBySideInput } from "./use-side-by-side";

export interface SideBySideProps extends Pick<
  SideBySideInput,
  "editor" | "value" | "compareWith" | "language" | "labels"
> {
  /** What differs, where an editor counts it: the caret is in the same place in both. */
  differences: Differences | undefined;
  /** Why the text cannot be taken as it is, in words. */
  problem: string | undefined;
  /** What is said where the two would stand, while one of them is not there. */
  nothing?: string | undefined;
  /** How the ids of what is in here begin, those of the buttons, and the id of the other text. */
  testIds: { panel: string; parts: string; compared: string };
}

export function SideBySide({ differences, problem, nothing, testIds, ...input }: SideBySideProps) {
  const { panel, parts, compared } = testIds;
  const problemId = useId();
  const sides = useMemo(() => ({ now: `${panel}-now`, compared, undo: `${parts}-undo` }), [panel, parts, compared]);
  const { parent, narrow, actions, bringBackButton, ...own } = useSideBySide({
    ...input,
    missing: nothing !== undefined,
    invalid: problem !== undefined,
    describedBy: problemId,
    testIds: sides,
  });
  const { labels, editor } = input;
  return (
    <div className="ww-compare-panel" data-testid={panel}>
      <DifferencesBar
        testIds={{ count: `${panel}-differences`, parts }}
        differences={nothing === undefined ? (differences ?? own.differences) : undefined}
        labels={labels}
        actions={actions}
        bringBackButton={bringBackButton}
      />
      {/* Over the sides their names; over one text what its signs mean. */}
      <div className={narrow ? "ww-compare-signs" : "ww-compare-heads"}>
        <span>{labels.comparedSide}</span>
        <span>{labels.nowSide}</span>
      </div>
      <div ref={parent} className="ww-compare-sides ww-changes">
        {nothing === undefined ? null : <NoText testId={`${panel}-nothing`}>{nothing}</NoText>}
      </div>
      {/* Always there where something can be wrong: a line that comes and goes is not announced when it comes. */}
      {editor === undefined ? null : (
        <p id={problemId} className="ww-text-problem" role="status" data-testid={`${panel}-problem`}>
          {problem}
        </p>
      )}
    </div>
  );
}
