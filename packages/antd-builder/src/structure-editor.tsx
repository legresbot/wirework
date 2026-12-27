/**
 * The structure's text editor — the module `PageStructure` loads when the text is first shown
 * (doc/ADR/0033-page-structure-as-text.md): the editor of `@wirework/text-editor` in a chunk of its own, so a page nobody
 * customizes costs nothing more (doc/ADR/0018-lazy-widgets.md), with what is said of a layout in it. What the edit did
 * is the edit's to undo, not the text's.
 */
import { useMemo } from "react";
import { TextEditor, type TextEditorProps } from "@wirework/text-editor/components";
import { DEFAULT_STRUCTURE_LABELS } from "./structure-texts";

/** The names a suite drives the editor by: the README's list. */
const TEST_IDS = { text: "page-structure-text", parts: "structure", compared: "structure-compare-saved" };

export type StructureEditorProps = Omit<TextEditorProps, "language" | "comesIntoSight" | "undoneByCaller" | "testIds">;

export default function StructureEditor({ labels: own, ...text }: StructureEditorProps) {
  const labels = useMemo(() => ({ ...DEFAULT_STRUCTURE_LABELS, ...own }), [own]);
  return <TextEditor {...text} language="json" comesIntoSight undoneByCaller labels={labels} testIds={TEST_IDS} />;
}
