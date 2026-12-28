/**
 * The WHOLE PAGE as text — render-only (doc/ADR/0033-page-structure-as-text.md): every widget with what it reads, does
 * and is set to, in its place on the page, under the name people know it by; above it, in words, the place the caret is
 * in. Logic in use-whole-page.
 */
import type { Ref } from "react";
import { TextEditor, type TextEditorControls, type TextEditorProps } from "@wirework/text-editor/components";
import { useWholePage, type WholePageInput } from "./use-whole-page";

export interface WholePageProps extends WholePageInput {
  /** What the editor has in common with the one of the layout. */
  editor: TextEditorProps;
  controls: Ref<TextEditorControls>;
}

/** Which widget the caret is in, and what stands there: always as high, so that the text under it stays where it is. */
function PlaceSaid({ said, stored, ofPage }: Omit<ReturnType<typeof useWholePage>, "places">) {
  const { title, kind, says, part } = said;
  return (
    // What does not go into its lines is scrolled to: with the keyboard, too.
    <div className="ww-structure-said" role="status" tabIndex={0} data-testid="structure-said">
      <div>
        <strong>{title}</strong>
        {kind === undefined ? null : <span className="ww-customize-quiet"> {kind}</span>}{" "}
        <span className={ofPage ? "ww-structure-wide" : undefined}>{says}</span>
      </div>
      {part === undefined ? null : (
        <div data-testid="structure-said-part">
          <code>{part.name}</code> {part.says}
          {stored === undefined ? null : ` ${stored}`}
        </div>
      )}
    </div>
  );
}

export function WholePage({ editor, controls, ...input }: WholePageProps) {
  const { places, ...said } = useWholePage(input);
  return <TextEditor {...editor} above={<PlaceSaid {...said} />} places={places} controls={controls} />;
}
