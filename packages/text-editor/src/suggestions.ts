/**
 * SUGGESTIONS while somebody types in a JSON text (doc/ADR/0034-text-editor-widgets.md): what the caller offers for a
 * key or for a value, in CodeMirror's own list. What is chosen is written as JSON, with its quotes and, for a key, with
 * its colon, in the place of what was typed; a text whose caller offers nothing has no list.
 */
import {
  autocompletion,
  pickedCompletion,
  type Completion,
  type CompletionContext,
  type CompletionResult,
} from "@codemirror/autocomplete";
import type { Extension } from "@codemirror/state";
import type { EditorView } from "@codemirror/view";
import { writtenAt, type Suggestion, type TextPlaces } from "./places";

/** Writes what was chosen; a value that is there already is written anew, whole. */
const write =
  ({ value }: Suggestion) =>
  (view: EditorView, chosen: Completion): void => {
    const { state } = view;
    const written = writtenAt(state, state.selection.main.head);
    if (written === undefined) return;
    const { from, to, part } = written;
    const hasColon = /^\s*:/.test(state.sliceDoc(to, state.doc.lineAt(to).to));
    const insert = JSON.stringify(value) + (part === "key" && !hasColon ? ": " : "");
    view.dispatch({
      changes: { from, to, insert },
      selection: { anchor: from + insert.length },
      scrollIntoView: true,
      userEvent: "input.complete",
      annotations: pickedCompletion.of(chosen),
    });
  };

function offered({ state, pos, explicit }: CompletionContext, suggest: TextPlaces["suggest"]): CompletionResult | null {
  const written = writtenAt(state, pos);
  if (written === undefined) return null;
  const { text, from } = written;
  // Nothing is typed there yet, and nobody asked: a new line is no question.
  if (!explicit && from === pos) return null;
  const suggestions = suggest?.(written);
  if (suggestions === undefined || suggestions.length === 0) return null;
  // Asked for over one of them that stands there: all of them, for that is what it could be instead.
  const isOne = explicit && suggestions.some(({ value }) => String(value) === text);
  return {
    from: isOne ? pos : pos - text.length,
    options: suggestions.map((suggestion, index) => ({
      label: String(suggestion.value),
      // What fits equally well stays as the caller has it.
      sortText: String(index).padStart(6, "0"),
      ...(suggestion.says === undefined ? {} : { detail: suggestion.says }),
      apply: write(suggestion),
    })),
    ...(isOne ? {} : { validFor: /^[^"\n]*$/ }),
  };
}

export const suggestions = (suggest: () => TextPlaces["suggest"]): Extension =>
  autocompletion({ override: [(context) => offered(context, suggest())], icons: false });
