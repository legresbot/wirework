/**
 * ALL logic of the text editor beside its text (use-code-mirror) lives here (guidelines: render-only components): the
 * words, the comparison side by side opened and closed — by the button above the text, or by the caller who has one of
 * its own —, where a problem is said, what is said while there is no text to compare with, and the text's own line ends
 * (line-ends.ts).
 */
import { useCallback, useId, useImperativeHandle, useMemo, useState, type ReactNode, type Ref } from "react";
import type { TextLanguage } from "./contracts";
import { DEFAULT_TEXT_LABELS, type TextLabels } from "./labels";
import { endedWith, lineEndOf, plainEnds } from "./line-ends";
import type { TextPlaces } from "./places";
import { DEFAULT_TEST_IDS, type TextTestIds } from "./test-ids";
import { useCodeMirror } from "./use-code-mirror";

/** What a caller can ask of the editor. */
export interface TextEditorControls {
  /** Opens Find, as its key does. */
  find: () => void;
}

export interface TextEditorProps {
  value: string;
  /**
   * The person changed the text; what the caller puts in as `value` is not told. It is controlled, as an input is: what
   * `value` is right after this is what the text says.
   */
  onChange: (text: string) => void;
  /** The field's name, for a screen reader. */
  name: string;
  /** Plain text when absent. */
  language?: TextLanguage | undefined;
  /** The text to compare with: what differs is marked, and has an undo. Without it this is an editor and no more. */
  compareWith?: string | undefined;
  /** There is to be a text to compare with, and it is not there: what is said of it, where the differences are counted. */
  nothingToCompare?: string | undefined;
  /** Why the text cannot be taken as it is, in words. */
  problem?: string | undefined;
  /** The element that says the problem, where the caller shows it; without it, it is said under the text. */
  describedBy?: string | undefined;
  /** The comparison side by side, where the caller opens it; without it the button above the text does. */
  comparison?: { open: boolean; onClose: () => void } | undefined;
  /** The page is moved to the text when it opens: for a text somebody asked for, not for one among others on a page. */
  comesIntoSight?: boolean | undefined;
  /**
   * The caller has an Undo of its own, and takes back with it what changed `value` without anybody typing here: then
   * this text's Undo begins again with such a value. Otherwise it still takes back what was typed before it, and only that.
   */
  undoneByCaller?: boolean | undefined;
  /** What the caller knows of the places of a text in JSON: their names, what is folded, where the problem is. */
  places?: TextPlaces | undefined;
  /** What the caller says right above the text, under the line of its differences: about where the caret is, for one. */
  above?: ReactNode;
  /** For a button of the caller's: what the editor does when it is asked. */
  controls?: Ref<TextEditorControls> | undefined;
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
  nothingToCompare,
  problem,
  describedBy,
  comparison,
  comesIntoSight = false,
  undoneByCaller = false,
  places,
  controls,
  labels: own,
  testIds = DEFAULT_TEST_IDS,
}: TextEditorProps) {
  const labels = useMemo(() => ({ ...DEFAULT_TEXT_LABELS, ...own }), [own]);
  const value = plainEnds(given);
  /** The buttons have their place already, and nothing differs: the text is compared with itself. */
  const waits = other === undefined && nothingToCompare !== undefined;
  const compareWith = waits ? value : other === undefined ? undefined : plainEnds(other);
  // A text of one line does not say how its lines end: as they did before, of a text that is written anew.
  const [known, setKnown] = useState(lineEndOf(given));
  const lineEnd = lineEndOf(given) ?? known ?? "\n";
  if (lineEndOf(given) !== undefined && known !== lineEnd) setKnown(lineEnd);
  const problemId = useId();
  const { parent, differences, actions, bringBackButton, editor } = useCodeMirror({
    value,
    compareWith,
    onChange: (next) => onChange(endedWith(next, lineEnd)),
    name,
    language,
    labels,
    invalid: problem !== undefined,
    describedBy: describedBy ?? problemId,
    testIds,
    comesIntoSight,
    undoneByCaller,
    problem,
    places,
  });

  useImperativeHandle(controls, () => ({ find: editor.find }), [editor]);

  const [opened, setOpened] = useState(false);
  const compare = useCallback(() => setOpened(true), []);
  const close = useCallback(() => setOpened(false), []);
  // What it was opened for is gone; when there is a text again, nobody has asked for the dialog.
  if (waits && opened) setOpened(false);
  const { open, onClose } = comparison ?? { open: opened, onClose: close };
  return {
    parent,
    differences,
    /** Said in the place of the count. */
    nothing: waits ? nothingToCompare : undefined,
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
        : { open: open && differences !== undefined && !waits, onClose, value, compareWith, language },
  };
}
