/**
 * ALL logic of the structure's text editor lives here (guidelines: render-only components): one CodeMirror view in
 * the element it is given, for as long as the component stands. The text is the caller's — `value` — and what is
 * typed goes back through `onChange`.
 *
 * A value that is not what the editor shows — a widget hidden from the list beside it, a change taken back — is the
 * session's, which has an Undo of its own: it is put in as it is, told to nobody, and the editor's own history
 * begins again there. Otherwise its Undo key would bring the old text back as something newly typed — one change
 * more, where the person took one back.
 *
 * Tab is not taken: the keyboard leaves the editor as it leaves any field (doc/ADR/0026-customization-ux.md).
 */
import { useEffect, useRef, type RefObject } from "react";
import { defaultKeymap, history, historyKeymap } from "@codemirror/commands";
import { json } from "@codemirror/lang-json";
import {
  bracketMatching,
  defaultHighlightStyle,
  foldGutter,
  foldKeymap,
  indentOnInput,
  syntaxHighlighting,
} from "@codemirror/language";
import { highlightSelectionMatches, searchKeymap } from "@codemirror/search";
import { Annotation, Compartment, EditorState } from "@codemirror/state";
import { EditorView, highlightActiveLine, keymap, lineNumbers } from "@codemirror/view";

export interface CodeMirrorInput {
  value: string;
  onChange: (text: string) => void;
  /** The field's name for a screen reader. */
  label: string;
  /** The text cannot be taken as it is; `describedBy` is where it says why. */
  invalid: boolean;
  describedBy: string;
  /** Show the first place that says this text: a new object each time it is asked for. */
  find?: { text: string } | undefined;
}

/** On a change that came with `value`: nobody typed it. */
const given = Annotation.define<true>();

/** What makes one text of the other, as one change: what is before and after it keeps its place, its folds, the view. */
function difference(from: string, to: string) {
  let start = 0;
  while (start < from.length && from[start] === to[start]) start += 1;
  const most = Math.min(from.length, to.length) - start;
  let end = 0;
  while (end < most && from.at(-1 - end) === to.at(-1 - end)) end += 1;
  return { from: start, to: from.length - end, insert: to.slice(start, to.length - end) };
}

const attributes = ({ label, invalid, describedBy }: Pick<CodeMirrorInput, "label" | "invalid" | "describedBy">) =>
  EditorView.contentAttributes.of({
    "aria-label": label,
    "aria-invalid": String(invalid),
    ...(invalid ? { "aria-describedby": describedBy } : {}),
    "data-testid": "page-structure-text",
  });

export function useCodeMirror({
  value,
  onChange,
  label,
  invalid,
  describedBy,
  find,
}: CodeMirrorInput): RefObject<HTMLDivElement | null> {
  const parent = useRef<HTMLDivElement>(null);
  const editor = useRef<{ view: EditorView; said: Compartment; past: Compartment } | undefined>(undefined);
  // What the editor starts with and whom it tells, read when they are needed: a new function is no new editor.
  const latest = useRef({ value, onChange, label, invalid, describedBy });
  useEffect(() => {
    latest.current = { value, onChange, label, invalid, describedBy };
  });

  useEffect(() => {
    if (parent.current === null) return undefined;
    const said = new Compartment();
    const past = new Compartment();
    const view = new EditorView({
      parent: parent.current,
      state: EditorState.create({
        doc: latest.current.value,
        extensions: [
          lineNumbers(),
          foldGutter(),
          past.of(history()),
          indentOnInput(),
          bracketMatching(),
          highlightActiveLine(),
          highlightSelectionMatches(),
          syntaxHighlighting(defaultHighlightStyle),
          json(),
          keymap.of([...searchKeymap, ...defaultKeymap, ...historyKeymap, ...foldKeymap]),
          said.of(attributes(latest.current)),
          EditorView.updateListener.of((update) => {
            const typed = update.transactions.some((change) => change.docChanged && change.annotation(given) !== true);
            if (typed) latest.current.onChange(update.state.doc.toString());
          }),
        ],
      }),
    });
    editor.current = { view, said, past };
    return () => {
      editor.current = undefined;
      view.destroy();
    };
  }, []);

  useEffect(() => {
    if (editor.current === undefined) return;
    const { view, past } = editor.current;
    const shown = view.state.doc.toString();
    if (shown === value) return;
    view.dispatch({
      changes: difference(shown, value),
      annotations: given.of(true),
      effects: past.reconfigure([]),
    });
    view.dispatch({ effects: past.reconfigure(history()) });
  }, [value]);
  // After the value: a widget just shown again is found in the text that has it.
  useEffect(() => {
    const view = editor.current?.view;
    if (view === undefined || find === undefined) return;
    const at = view.state.doc.toString().indexOf(find.text);
    if (at < 0) return;
    // The line the cursor is on is marked (`highlightActiveLine`): the focus stays where the person asked from.
    view.dispatch({ selection: { anchor: at }, effects: EditorView.scrollIntoView(at, { y: "center" }) });
    view.dom.scrollIntoView({ block: "nearest" });
  }, [find]);
  useEffect(() => {
    const current = editor.current;
    current?.view.dispatch({ effects: current.said.reconfigure(attributes({ label, invalid, describedBy })) });
  }, [label, invalid, describedBy]);

  return parent;
}
