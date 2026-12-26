/**
 * ALL logic of the structure's text editor lives here (guidelines: render-only components): one CodeMirror view in
 * the element it is given, for as long as the component stands. The text is the caller's — `value` — and what is
 * typed goes back through `onChange`; a value that is not what the editor shows (the page changed under it) is put
 * in as one change, which Undo takes back like any other.
 *
 * What differs from the `saved` text is marked where it is (structure-marks.ts), for as long as it differs.
 *
 * Tab is not taken: the keyboard leaves the editor as it leaves any field (doc/ADR/0026-customization-ux.md).
 */
import { useCallback, useEffect, useRef, useState, type RefObject } from "react";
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
import { getOriginalDoc, goToNextChunk, originalDocChangeEffect } from "@codemirror/merge";
import { highlightSelectionMatches, searchKeymap } from "@codemirror/search";
import { ChangeSet, Compartment, EditorState, type ChangeSpec, type Text } from "@codemirror/state";
import { EditorView, highlightActiveLine, keymap, lineNumbers } from "@codemirror/view";
import { changeMarks, groupsIn, type Labels } from "./structure-marks";

export interface CodeMirrorInput {
  value: string;
  /** The text as it is saved: what `value` is compared with. */
  saved: string;
  onChange: (text: string) => void;
  /** The words: the field's name, and what is said of the changes. */
  labels: Labels;
  /** The text cannot be taken as it is; `describedBy` is where it says why. */
  invalid: boolean;
  describedBy: string;
}

export interface CodeMirrorState {
  /** Where the editor stands. */
  parent: RefObject<HTMLDivElement | null>;
  /** How many groups of lines differ from the saved text. */
  differences: number;
  /** To the next of them, and from the last to the first. */
  showNext: () => void;
}

const attributes = ({ labels, invalid, describedBy }: Pick<CodeMirrorInput, "labels" | "invalid" | "describedBy">) =>
  EditorView.contentAttributes.of({
    "aria-label": labels.structure,
    "aria-invalid": String(invalid),
    ...(invalid ? { "aria-describedby": describedBy } : {}),
    "data-testid": "page-structure-text",
  });

/** What makes `text` of a document, as one change — nothing when it is that already. */
const replaced = (doc: Text, text: string): ChangeSpec[] =>
  doc.toString() === text ? [] : [{ from: 0, to: doc.length, insert: text }];

export function useCodeMirror({
  value,
  saved,
  onChange,
  labels,
  invalid,
  describedBy,
}: CodeMirrorInput): CodeMirrorState {
  const parent = useRef<HTMLDivElement>(null);
  const editor = useRef<{ view: EditorView; said: Compartment } | undefined>(undefined);
  const [differences, setDifferences] = useState(0);
  // What the editor starts with and whom it tells, read when they are needed: a new function is no new editor.
  const latest = useRef({ value, saved, onChange, labels, invalid, describedBy });
  useEffect(() => {
    latest.current = { value, saved, onChange, labels, invalid, describedBy };
  });

  useEffect(() => {
    if (parent.current === null) return undefined;
    const said = new Compartment();
    const view = new EditorView({
      parent: parent.current,
      state: EditorState.create({
        doc: latest.current.value,
        extensions: [
          lineNumbers(),
          foldGutter(),
          history(),
          indentOnInput(),
          bracketMatching(),
          highlightActiveLine(),
          highlightSelectionMatches(),
          syntaxHighlighting(defaultHighlightStyle),
          json(),
          keymap.of([...searchKeymap, ...defaultKeymap, ...historyKeymap, ...foldKeymap]),
          changeMarks(latest.current.saved, () => latest.current.labels),
          said.of(attributes(latest.current)),
          EditorView.updateListener.of((update) => {
            setDifferences(groupsIn(update.state).length);
            if (update.docChanged) latest.current.onChange(update.state.doc.toString());
          }),
        ],
      }),
    });
    editor.current = { view, said };
    return () => {
      editor.current = undefined;
      view.destroy();
    };
  }, []);

  useEffect(() => {
    const view = editor.current?.view;
    if (view === undefined) return;
    // In one step: a page that was saved anew under the text is not, for a moment, a change of the person's.
    const { state } = view;
    const changes = replaced(state.doc, value);
    const original = getOriginalDoc(state);
    const anew = replaced(original, saved);
    if (changes.length === 0 && anew.length === 0) return;
    view.dispatch({
      changes,
      effects: anew.length === 0 ? [] : originalDocChangeEffect(state, ChangeSet.of(anew, original.length)),
    });
  }, [value, saved]);
  // Also what a new editor is first told, so the count is right before anything is typed.
  useEffect(() => {
    const current = editor.current;
    current?.view.dispatch({ effects: current.said.reconfigure(attributes({ labels, invalid, describedBy })) });
  }, [labels, invalid, describedBy]);

  const showNext = useCallback(() => {
    const view = editor.current?.view;
    if (view === undefined) return;
    goToNextChunk(view);
    // In the middle: what was removed stands above the line the caret is in.
    view.dispatch({ effects: EditorView.scrollIntoView(view.state.selection.main.head, { y: "center" }) });
    view.focus();
  }, []);

  return { parent, differences, showNext };
}
