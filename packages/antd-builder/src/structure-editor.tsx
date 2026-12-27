/**
 * The structure's text editor — the module `PageStructure` loads when the text is first shown
 * (doc/ADR/0033-page-structure-as-text.md): the editor of `@wirework/text-editor` in a chunk of its own, so a page nobody
 * customizes costs nothing more (doc/ADR/0018-lazy-widgets.md), with what is said of a layout in it, and the edit's Undo in
 * place of its own for what the edit did. Beside it, given a page to list, stand the page's widgets (structure-list.tsx):
 * they are shown with the text only, so their code comes with it.
 */
import { useMemo } from "react";
import { TextEditor, type TextEditorProps } from "@wirework/text-editor/components";
import { StructureList } from "./structure-list";
import { DEFAULT_STRUCTURE_LABELS, type StructureLabels } from "./structure-texts";
import { useFind, type StructureListInput } from "./use-structure-list";

/** The names a suite drives the editor by: the README's list. */
const TEST_IDS = { text: "page-structure-text", parts: "structure", compared: "structure-compare-saved" };

export interface StructureEditorProps extends Omit<
  TextEditorProps,
  "language" | "comesIntoSight" | "find" | "undoneByCaller" | "labels" | "testIds"
> {
  /** A host's own words, over the defaults (English). */
  labels?: Partial<StructureLabels> | undefined;
  /** The page whose widgets are listed beside the text; without it the text stands alone. */
  list?: Omit<StructureListInput, "onFind"> | undefined;
}

export default function StructureEditor({ labels: own, list, ...text }: StructureEditorProps) {
  const labels = useMemo(() => ({ ...DEFAULT_STRUCTURE_LABELS, ...own }), [own]);
  const { find, onFind } = useFind();
  return (
    <>
      {list === undefined ? null : <StructureList {...list} onFind={onFind} labels={labels} />}
      <TextEditor
        {...text}
        language="json"
        comesIntoSight
        find={find}
        undoneByCaller
        labels={labels}
        testIds={TEST_IDS}
      />
    </>
  );
}
