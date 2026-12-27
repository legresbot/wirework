/**
 * ALL logic of the structure's text editor lives here (guidelines: render-only components): one CodeMirror view in
 * the element it is given, for as long as the component stands. The text is the caller's — `value` — and what is
 * typed goes back through `onChange`; a value that is not what the editor shows is put in where it differs and told to
 * nobody. It is no step for Undo here, which takes back what was typed and nothing else. Where somebody else saved the
 * page, what was typed can be taken back as before. Where the value alone is another one — a widget hidden from the
 * list beside the text, a change taken back in the strip — it is a step of the edit session, which has an Undo of its
 * own: the text's begins again there, or its key would bring the old text back as something newly typed.
 *
 * What differs from the `saved` text is marked where it is (structure-marks.ts), for as long as it differs, and the
 * text opens on the first of it: what was done on the page before is what somebody looks for. The same
 * text can stand in a second view, the comparison side by side: `editor` is what that one holds on to.
 *
 * Tab is not taken: the keyboard leaves the editor as it leaves any field (doc/ADR/0026-customization-ux.md).
 */
import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from "react";
import { defaultKeymap, history, historyKeymap, isolateHistory, redo, undo } from "@codemirror/commands";
import { json } from "@codemirror/lang-json";
import {
  bracketMatching,
  defaultHighlightStyle,
  foldGutter,
  foldKeymap,
  indentOnInput,
  syntaxHighlighting,
} from "@codemirror/language";
import { getOriginalDoc, originalDocChangeEffect } from "@codemirror/merge";
import { highlightSelectionMatches, searchKeymap } from "@codemirror/search";
import {
  Annotation,
  ChangeSet,
  Compartment,
  EditorState,
  Transaction,
  type ChangeSpec,
  type Extension,
  type StateEffect,
  type Text,
} from "@codemirror/state";
import { EditorView, highlightActiveLine, keymap, lineNumbers, scrollPastEnd, ViewPlugin } from "@codemirror/view";
import { compareTexts } from "./compare-texts";
import {
  changeMarks,
  differencesIn,
  foundLine,
  groupToShow,
  inTheMiddle,
  scrollsAlone,
  showWords,
  undoKeys,
  type Differences,
  type Labels,
} from "./structure-marks";
import { useDifferences, type DifferencesState } from "./use-differences";

export interface CodeMirrorInput {
  value: string;
  /** The text as it is saved: what `value` is compared with. */
  saved: string;
  onChange: (text: string) => void;
  /** The field's name, for a screen reader. */
  name: string;
  /** What is said of the changes. */
  labels: Labels;
  /** The text cannot be taken as it is; `describedBy` is where it says why. */
  invalid: boolean;
  describedBy: string;
  /** Show the first place that says this text: a new object each time it is asked for. */
  find?: { text: string } | undefined;
}

/** On a change that came with `value`: nobody typed it. */
const given = Annotation.define<true>();

/** The editor, for a second view of its text. */
export interface TextEditor {
  /** What is drawn now; undefined before and after. */
  view: () => EditorView | undefined;
  /** Whatever is done in the text is done in `other` as well, until the function this returns is called. */
  follow: (other: EditorView) => () => void;
  /** The other view is closed: the text shows where the caret went to meanwhile, and has the keyboard when nothing else has. */
  resume: () => void;
}

export interface CodeMirrorState extends Pick<DifferencesState, "actions" | "bringBackButton"> {
  /** Where the editor stands. */
  parent: RefObject<HTMLDivElement | null>;
  /** What differs from the saved text; undefined until the editor is drawn. */
  differences: Differences | undefined;
  editor: TextEditor;
}

export interface Said extends Pick<CodeMirrorInput, "invalid" | "describedBy"> {
  name: string;
  testId: string;
}

/** What a screen reader is told of a text that is changed, and what a test finds it by. */
export const attributes = ({ name, testId, invalid, describedBy }: Said): Extension =>
  EditorView.contentAttributes.of({
    "aria-label": name,
    "aria-invalid": String(invalid),
    ...(invalid ? { "aria-describedby": describedBy } : {}),
    "data-testid": testId,
  });

/** What makes `text` of a document, as one change — nothing when it is that already. */
export const replaced = (doc: Text, text: string): ChangeSpec[] =>
  doc.toString() === text ? [] : [{ from: 0, to: doc.length, insert: text }];

/** … as the changes where it differs: the caret stays in its line, and so does what Undo would take back. */
export function changesTo(doc: Text, text: string): ChangeSpec[] {
  const now = doc.toString();
  if (now === text) return [];
  return compareTexts(now, text).map(({ fromA, toA, fromB, toB }) => ({
    from: fromA,
    to: toA,
    insert: text.slice(fromB, toB),
  }));
}

/** What tells the marks of a text that another one is saved now; nothing when it is that already. */
export function savedAnew(state: EditorState, saved: string): StateEffect<unknown>[] {
  const original = getOriginalDoc(state);
  const changes = replaced(original, saved);
  return changes.length === 0 ? [] : [originalDocChangeEffect(state, ChangeSet.of(changes, original.length))];
}

/**
 * The caret was moved while the keyboard was elsewhere — on Next difference, on Bring back. The browser has a caret of
 * its own for the text and brings that one back with the focus: what is typed would stand where the person was before.
 * So the text's own is put there at once. A press puts it where it is pressed.
 */
const oneCaret: Extension = ViewPlugin.fromClass(
  class {
    pressed = false;
  },
  {
    eventHandlers: {
      pointerdown() {
        this.pressed = true;
      },
      pointercancel() {
        this.pressed = false;
      },
      blur() {
        this.pressed = false;
      },
      focus(_, view) {
        if (!this.pressed) view.focus();
      },
    },
  },
);

/** A JSON text as every view here shows it. */
export const jsonText: Extension = [
  oneCaret,
  scrollsAlone,
  // Never scrolled sideways: a line's sign and its undo stand before it, and would be the first to go out of sight.
  EditorView.lineWrapping,
  lineNumbers(),
  indentOnInput(),
  bracketMatching(),
  syntaxHighlighting(defaultHighlightStyle),
  json(),
];

/** What one view of the text did because another one had done it. */
const repeated = Annotation.define<true>();

/**
 * One text in two views: what is done in the view this belongs to — a change, the caret moved — is done in `other`
 * as well, as the same step for Undo.
 */
export const tells = (other: () => EditorView | undefined): Extension =>
  EditorView.updateListener.of(({ transactions }) => {
    const view = other();
    if (view === undefined) return;
    for (const done of transactions) {
      const { changes, docChanged, selection, scrollIntoView } = done;
      if (done.annotation(repeated) === true || (!docChanged && selection === undefined)) continue;
      // Of a change only: a view told that somebody pressed the mouse in it takes the browser's selection to itself.
      const event = docChanged ? done.annotation(Transaction.userEvent) : undefined;
      const isolated = done.annotation(isolateHistory);
      view.dispatch({
        changes,
        ...(selection === undefined ? {} : { selection }),
        scrollIntoView,
        // As it was done there, to the letter: a brace indented there is not indented here once more.
        filter: false,
        annotations: [
          repeated.of(true),
          ...(event === undefined ? [] : [Transaction.userEvent.of(event)]),
          ...(isolated === undefined ? [] : [isolateHistory.of(isolated)]),
        ],
      });
    }
  });

const TEST_ID = "page-structure-text";

/** A text's state with the caret on the first group that differs. */
function onTheFirst(state: EditorState) {
  const first = groupToShow(state);
  return first === undefined
    ? { state }
    : { state: state.update({ selection: { anchor: first.fromB } }).state, scrollTo: inTheMiddle(first.fromB) };
}

/** The same said again is no news: the component is drawn once for what a person sees, not once for every key. */
const news = (now: Differences) => (was: Differences | undefined) =>
  was?.count === now.count && was.current === now.current && was.undone === now.undone ? was : now;

export function useCodeMirror({
  value,
  saved,
  onChange,
  name,
  labels,
  invalid,
  describedBy,
  find,
}: CodeMirrorInput): CodeMirrorState {
  const parent = useRef<HTMLDivElement>(null);
  const drawn = useRef<{ view: EditorView; said: Compartment; past: Compartment } | undefined>(undefined);
  const follower = useRef<EditorView | undefined>(undefined);
  /** Something was typed, and the next `value` answers to it: the typed text itself, or the page's where it was all taken back. */
  const typed = useRef(false);
  const [differences, setDifferences] = useState<Differences | undefined>(undefined);
  const view = useCallback(() => drawn.current?.view, []);
  const { actions, bringBackButton, focusBringBack } = useDifferences(view, view);
  // What the editor starts with and whom it tells, read when they are needed: a new function is no new editor.
  const latest = useRef({ value, saved, onChange, name, labels, invalid, describedBy });
  useEffect(() => {
    latest.current = { value, saved, onChange, name, labels, invalid, describedBy };
  });

  useEffect(() => {
    if (parent.current === null) return undefined;
    const said = new Compartment();
    const past = new Compartment();
    const state = EditorState.create({
      doc: latest.current.value,
      extensions: [
        jsonText,
        foldGutter(),
        // Its last lines come to the middle too, and in a low window up from under its lower edge.
        scrollPastEnd(),
        past.of(history()),
        highlightActiveLine(),
        highlightSelectionMatches(),
        foundLine,
        undoKeys(undo, redo),
        keymap.of([...searchKeymap, ...defaultKeymap, ...historyKeymap, ...foldKeymap]),
        changeMarks({ saved: latest.current.saved, labels: () => latest.current.labels, onPutBack: focusBringBack }),
        said.of(attributes({ testId: TEST_ID, ...latest.current })),
        tells(() => follower.current),
        EditorView.updateListener.of((update) => {
          setDifferences(news(differencesIn(update.state)));
          if (!update.transactions.some((change) => change.docChanged && change.annotation(given) !== true)) return;
          typed.current = true;
          latest.current.onChange(update.state.doc.toString());
        }),
      ],
    });
    const view = new EditorView({ parent: parent.current, ...onTheFirst(state) });
    drawn.current = { view, said, past };
    return () => {
      drawn.current = undefined;
      view.destroy();
    };
  }, [focusBringBack]);

  useEffect(() => {
    if (drawn.current === undefined) return;
    const { view, past } = drawn.current;
    const changes = changesTo(view.state.doc, value);
    const effects = savedAnew(view.state, saved);
    const annotations = [given.of(true), Transaction.addToHistory.of(false)];
    const answers = typed.current;
    typed.current = false;
    if (effects.length > 0 || (answers && changes.length > 0)) {
      // In one step: a page that was saved anew under the text is not, for a moment, a change of the person's.
      view.dispatch({ changes, effects, annotations });
    } else if (changes.length > 0) {
      // A step of the session's: what was typed before it is no more to be taken back here.
      view.dispatch({ changes, effects: past.reconfigure([]), annotations });
      view.dispatch({ effects: past.reconfigure(history()) });
    }
  }, [value, saved]);
  // After the value: a widget just shown again is found in the text that has it.
  useEffect(() => {
    const view = drawn.current?.view;
    if (view !== undefined && find !== undefined) showWords(view, find.text);
  }, [find]);
  // Also what a new editor is first told, so the count is right before anything is typed.
  useEffect(() => {
    const current = drawn.current;
    const now = attributes({ name, testId: TEST_ID, invalid, describedBy });
    current?.view.dispatch({ effects: current.said.reconfigure(now) });
  }, [name, invalid, describedBy]);

  const editor = useMemo<TextEditor>(
    () => ({
      view,
      follow: (other) => {
        follower.current = other;
        return () => {
          follower.current = undefined;
        };
      },
      resume: () => {
        const current = drawn.current?.view;
        current?.dispatch({ effects: inTheMiddle(current.state.selection.main.head) });
        if (document.activeElement === document.body) current?.focus();
      },
    }),
    [view],
  );

  return { parent, differences, actions, bringBackButton, editor };
}
