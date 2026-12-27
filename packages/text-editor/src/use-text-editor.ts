/**
 * ALL logic of the text editor beside its text (use-code-mirror) lives here (guidelines: render-only components): the
 * words, the comparison side by side opened and closed — by the button above the text, or by the caller who has one of
 * its own —, where a problem is said, and the text's own line ends (line-ends.ts).
 */
import { useCallback, useId, useMemo, useState } from "react";
import type { TextLanguage } from "./contracts";
import { DEFAULT_TEXT_LABELS, type TextLabels } from "./labels";
import { endsOf, plainEnds } from "./line-ends";
import { DEFAULT_TEST_IDS, type TextTestIds } from "./test-ids";
import { useCodeMirror } from "./use-code-mirror";

export interface TextEditorProps {
  value: string;
  /** The person changed the text; what the caller puts in as `value` is not told. */
  onChange: (text: string) => void;
  /** The field's name, for a screen reader. */
  name: string;
  /** Plain text when absent. */
  language?: TextLanguage | undefined;
  /** The text to compare with: what differs is marked, and has an undo. Without it this is an editor and no more. */
  compareWith?: string | undefined;
  /** Why the text cannot be taken as it is, in words. */
  problem?: string | undefined;
  /** The element that says the problem, where the caller shows it; without it, it is said under the text. */
  describedBy?: string | undefined;
  /** The comparison side by side, where the caller opens it; without it the button above the text does. */
  comparison?: { open: boolean; onClose: () => void } | undefined;
  /** The page is moved to the text when it opens: for a text somebody asked for, not for one among others on a page. */
  comesIntoSight?: boolean | undefined;
  /** Words of the caller's own, over the defaults (English). */
  labels?: Partial<TextLabels> | undefined;
  testIds?: TextTestIds | undefined;
}

export function useTextEditor({
  value: given,
  onChange,
  name,
  language = "text",
  compareWith: other,
  problem,
  describedBy,
  comparison,
  comesIntoSight = false,
  labels: own,
  testIds = DEFAULT_TEST_IDS,
}: TextEditorProps) {
  const labels = useMemo(() => ({ ...DEFAULT_TEXT_LABELS, ...own }), [own]);
  const value = plainEnds(given);
  const compareWith = other === undefined ? undefined : plainEnds(other);
  const problemId = useId();
  const { parent, differences, actions, bringBackButton, editor } = useCodeMirror({
    value,
    compareWith,
    onChange: (next) => onChange(endsOf(next, given)),
    name,
    language,
    labels,
    invalid: problem !== undefined,
    describedBy: describedBy ?? problemId,
    testIds,
    comesIntoSight,
  });

  const [opened, setOpened] = useState(false);
  const compare = useCallback(() => setOpened(true), []);
  const close = useCallback(() => setOpened(false), []);
  const { open, onClose } = comparison ?? { open: opened, onClose: close };
  return {
    parent,
    differences,
    actions,
    bringBackButton,
    editor,
    labels,
    testIds,
    problem,
    compares: compareWith !== undefined,
    /** Where the problem is said here; undefined where the caller says it. */
    ownProblem: describedBy === undefined ? problemId : undefined,
    /** Undefined where the caller has the button. */
    compare: comparison === undefined ? compare : undefined,
    // Asked for before the text is drawn, it waits for it.
    dialog:
      compareWith === undefined
        ? undefined
        : { open: open && differences !== undefined, onClose, value, compareWith, language },
  };
}
