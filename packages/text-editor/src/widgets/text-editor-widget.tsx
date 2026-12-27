/**
 * The TEXT EDITOR on a page — the module a page that shows one loads (index.ts): the editor of this package bound to the
 * page's data. Render-only: logic in use-text-editor-widget.
 */
import type { ContractProps } from "@wirework/schema";
import type { textEditorContract } from "../contracts";
import type { TextWidgetOptions } from "../options";
import { NoText } from "../no-text";
import { TextEditor } from "../text-editor";
import { TextField } from "./text-field";
import { useTextEditorWidget } from "./use-text-editor-widget";

export function createTextEditor(options: TextWidgetOptions) {
  return function TextEditorWidget({ viewModel, store, emit }: ContractProps<typeof textEditorContract>) {
    const { notText, editor } = useTextEditorWidget(store, emit, viewModel, options);
    return (
      <TextField label={viewModel.label} rows={viewModel.rows}>
        {notText === undefined ? (
          <TextEditor name={viewModel.label} language={viewModel.language} {...editor} />
        ) : (
          <div className="ww-text-editor">
            <NoText testId="text-editor-nothing">{notText}</NoText>
          </div>
        )}
      </TextField>
    );
  };
}
