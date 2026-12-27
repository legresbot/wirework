/**
 * The WHOLE PAGE as text — render-only (doc/ADR/0033-page-structure-as-text.md): every widget with what it reads, does
 * and is set to, in its place on the page, under the name people know it by. Logic in use-whole-page.
 */
import type { Ref } from "react";
import { TextEditor, type TextEditorControls, type TextEditorProps } from "@wirework/text-editor/components";
import { useWholePage, type WholePageInput } from "./use-whole-page";

export interface WholePageProps extends WholePageInput {
  /** What the editor has in common with the one of the layout. */
  editor: TextEditorProps;
  controls: Ref<TextEditorControls>;
}

export function WholePage({ editor, controls, ...input }: WholePageProps) {
  const { places } = useWholePage(input);
  return <TextEditor {...editor} places={places} controls={controls} />;
}
