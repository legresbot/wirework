/**
 * ALL logic of the editor's text lives here (guidelines: render-only components): one CodeMirror view in the element it
 * is given, for as long as the component stands. The text is the caller's — `value` — and what is typed goes back
 * through `onChange`; a value that is not what the editor shows (the page changed under it, another editor of the same
 * text, somebody else saved) is put in where it differs. That is no step for Undo, which takes back the person's own
 * and no other, and it is not told to `onChange`, which speaks of the person alone. For a caller who has an Undo of
 * its own over that value (`undoneByCaller`) the text's begins again there.
 *
 * After every change of the person's the editor shows what `value` is then, as an input of the page does: what they typed
 * can be cut, or refused. That ANSWER is a part of their step: Undo takes back both, and leads to a text that was there.
 *
 * What differs from `compareWith` is marked where it is (marks.ts), for as long as it differs, and the text opens on the
 * first of it: that is what somebody looks for. The same text can stand in a second view, the comparison side by side:
 * `editor` is what that one holds on to. What the caller knows of the places of a JSON text is drawn there (places.ts).
 *
 * Tab is not taken: the keyboard leaves the editor as it leaves any field (doc/ADR/0026-customization-ux.md).
 */
import { useCallback, useEffect, useLayoutEffect, useMemo, useReducer, useRef, useState, type RefObject } from "react";
import { defaultKeymap, history, historyKeymap, isolateHistory, redo, undo } from "@codemirror/commands";
import {
  bracketMatching,
  defaultHighlightStyle,
  foldGutter,
  foldKeymap,
  indentOnInput,
  syntaxHighlighting,
} from "@codemirror/language";
import { getOriginalDoc, originalDocChangeEffect } from "@codemirror/merge";
import { highlightSelectionMatches, openSearchPanel } from "@codemirror/search";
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
import type { TextLanguage } from "./contracts";
import type { TextLabels } from "./labels";
import { find } from "./find";
import { supportOf } from "./languages";
import {
  changeMarks,
  differencesIn,
  groupsIn,
  groupToShow,
  inTheMiddle,
  scrollsAlone,
  undoKeys,
  type Differences,
} from "./marks";
import {
  pathAt,
  placeAt,
  places as textPlaces,
  problemLine,
  putAway,
  tellNames,
  tellProblem,
  type TextPlaces,
} from "./places";
import { suggestions } from "./suggestions";
import type { TextTestIds } from "./test-ids";
import { useDifferences, type DifferencesState } from "./use-differences";

export interface CodeMirrorInput {
  value: string;
  /** What `value` is compared with; without it nothing is marked. */
  compareWith: string | undefined;
  /** The person changed the text. */
  onChange: (text: string) => void;
  /** The field's name, for a screen reader. */
  name: string;
  language: TextLanguage;
  /** What is said of the changes. */
  labels: TextLabels;
  /** The text cannot be taken as it is; `describedBy` is where it says why. */
  invalid: boolean;
  describedBy: string;
  testIds: TextTestIds;
  /** The page is moved to the text when it opens: where the text is what somebody opened. */
  comesIntoSight: boolean;
  /**
   * The caller has an Undo of its own, and a `value` that is no answer to this text is a step of it: the text's own Undo
   * begins again there, or its key would bring the old text back as something newly typed.
   */
  undoneByCaller: boolean;
  /** Why the text cannot be taken, in words: said at its place too, where the caller knows one. */
  problem: string | undefined;
  /** What the caller knows of the places of a JSON text. */
  places: TextPlaces | undefined;
}

/** The editor, for a second view of its text. */
export interface EditorHandle {
  /** What is drawn now; undefined before and after. */
  view: () => EditorView | undefined;
  /** Whatever is done in the text is done in `other` as well, until the function this returns is called. */
  follow: (other: EditorView) => () => void;
  /** Find is opened, with the keyboard in its field. */
  find: () => void;
  /** The other view is closed: the text shows where the caret went to meanwhile, and has the keyboard when nothing else has. */
  resume: () => void;
}

export interface CodeMirrorState extends Pick<DifferencesState, "actions" | "bringBackButton"> {
  /** Where the editor stands. */
  parent: RefObject<HTMLDivElement | null>;
  /** What differs from the other text; undefined until the editor is drawn. */
  differences: Differences | undefined;
  editor: EditorHandle;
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

/** What tells the marks of a text that it is compared with another one now; nothing when it is that already. */
export function comparedAnew(state: EditorState, compareWith: string): StateEffect<unknown>[] {
  const original = getOriginalDoc(state);
  const changes = replaced(original, compareWith);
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

/** What came from the page's data, and is nothing the person did. */
const fromData = Annotation.define<true>();
export const asData = [fromData.of(true), Transaction.addToHistory.of(false)];
/** … and is the answer to what they did last. The history has one word for a change that is always a part of the last step. */
const asAnswer = [fromData.of(true), Transaction.userEvent.of("input.type.compose")];
/** The person did something in the text: wrote in it, or went to a place in it. */
export const isPersons = (done: Transaction): boolean =>
  done.annotation(fromData) !== true && (done.docChanged || done.selection !== undefined);

/** A text as every view here shows it; `movesPage` is whether the page may move to show a place in it. */
export const shownText = (language: TextLanguage, movesPage: () => boolean): Extension => [
  oneCaret,
  scrollsAlone(movesPage),
  // Never scrolled sideways: a line's sign and its undo stand before it, and would be the first to go out of sight.
  EditorView.lineWrapping,
  lineNumbers(),
  indentOnInput(),
  bracketMatching(),
  syntaxHighlighting(defaultHighlightStyle),
  supportOf(language),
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

/** A text's state with the caret where it opens: at a place, or on the first group that differs. */
function opened(state: EditorState, { opensAt }: TextPlaces = {}) {
  const at = (opensAt === undefined ? undefined : placeAt(state, opensAt)?.start) ?? groupToShow(state)?.fromB;
  return at === undefined
    ? { state }
    : { state: state.update({ selection: { anchor: at } }).state, scrollTo: inTheMiddle(at) };
}

/** Where a text opens whose other one has only come now: at its first difference, as if it had been there before. */
export function openOnTheFirst(view: EditorView): void {
  const [first] = groupsIn(view.state);
  if (first === undefined) return;
  view.dispatch({ selection: { anchor: first.fromB }, effects: inTheMiddle(first.fromB), annotations: asData });
}

/** The problem, where the caller knows its place. */
const problemOf = ({ problem, places }: CodeMirrorInput) =>
  problem === undefined || places?.problemAt === undefined ? undefined : { words: problem, at: places.problemAt };

/** How soon it is looked again whether an input method is done, in milliseconds. */
const LOOKS_AGAIN = 50;

/** The same said again is no news: the component is drawn once for what a person sees, not once for every key. */
export const news = (now: Differences) => (was: Differences | undefined) =>
  was?.count === now.count && was.current === now.current && was.undone === now.undone ? was : now;

export function useCodeMirror(input: CodeMirrorInput): CodeMirrorState {
  const { value, compareWith, name, language, invalid, describedBy, testIds, undoneByCaller, problem, places } = input;
  const names = places?.names;
  const compares = compareWith !== undefined;
  const parent = useRef<HTMLDivElement>(null);
  const drawn = useRef<{ view: EditorView; said: Compartment; past: Compartment } | undefined>(undefined);
  const follower = useRef<EditorView | undefined>(undefined);
  const [differences, setDifferences] = useState<Differences | undefined>(undefined);
  const view = useCallback(() => drawn.current?.view, []);
  const { actions, bringBackButton, focusBringBack } = useDifferences(view, view);
  /** The person did something in the text since it was opened: from then on it stays where they are. */
  const touched = useRef(false);
  /** How often the person changed the text: each time it is looked at what `value` has become, also when it is what it was. */
  const [told, tell] = useReducer((times: number) => times + 1, 0);
  /** … and up to which of these times it was looked at. */
  const answered = useRef(0);
  /** Where the caret is, as it was told last. */
  const caret = useRef<string | undefined>(undefined);
  // What the editor starts with and whom it tells, read when they are needed: a new function is no new editor.
  const latest = useRef(input);
  useLayoutEffect(() => {
    latest.current = input;
  });

  useEffect(() => {
    if (parent.current === null) return undefined;
    const said = new Compartment();
    const past = new Compartment();
    const { value, compareWith: original, testIds, comesIntoSight, places } = latest.current;
    const tellCaret = (state: EditorState, byPerson: boolean) => {
      const { onCaret } = latest.current.places ?? {};
      if (onCaret === undefined) return;
      const at = pathAt(state, state.selection.main.head);
      const now = JSON.stringify([at, byPerson]);
      if (caret.current === now) return;
      caret.current = now;
      onCaret(at, byPerson);
    };
    const marked =
      !compares || original === undefined
        ? []
        : [
            changeMarks({
              original,
              labels: () => latest.current.labels,
              putsBack: { testId: `${testIds.parts}-undo`, onPutBack: focusBringBack },
            }),
            // Its last lines come to the middle too, and in a low window up from under its lower edge.
            scrollPastEnd(),
          ];
    const state = EditorState.create({
      doc: value,
      extensions: [
        shownText(language, () => comesIntoSight || touched.current),
        foldGutter(),
        past.of(history()),
        highlightActiveLine(),
        // Where a whole word is marked, the same word elsewhere is, too: marked spaces are no word.
        highlightSelectionMatches({ wholeWords: true }),
        undoKeys(undo, redo),
        find({ labels: () => latest.current.labels, places: () => latest.current.places, parts: testIds.parts }),
        keymap.of([...defaultKeymap, ...historyKeymap, ...foldKeymap]),
        marked,
        language === "json" ? textPlaces(() => latest.current.places, testIds.parts) : [],
        places?.suggest === undefined ? [] : suggestions(() => latest.current.places?.suggest),
        said.of(attributes({ testId: testIds.text, ...latest.current })),
        tells(() => follower.current),
        EditorView.updateListener.of(({ state, transactions, docChanged, selectionSet }) => {
          setDifferences(news(differencesIn(state)));
          const persons = transactions.filter(isPersons);
          if (persons.length > 0) touched.current = true;
          if (docChanged || selectionSet) tellCaret(state, persons.length > 0);
          if (!persons.some((done) => done.docChanged)) return;
          latest.current.onChange(state.doc.toString());
          tell();
        }),
      ],
    });
    const named = state.update({ effects: tellNames(places?.names ?? []) }).state;
    const folded = named.update({ effects: putAway(named, places?.foldedAtFirst ?? []) }).state;
    const withProblem = folded.update({ effects: tellProblem(folded, problemOf(latest.current)) }).state;
    const view = new EditorView({ parent: parent.current, ...opened(withProblem, places) });
    drawn.current = { view, said, past };
    caret.current = undefined;
    tellCaret(view.state, false);
    latest.current.places?.onProblemLine?.(problemLine(view.state));
    return () => {
      drawn.current = undefined;
      view.destroy();
    };
  }, [compares, language, focusBringBack]);

  // At once with what is drawn: a key pressed in between would be taken for what the data does not have.
  useLayoutEffect(() => {
    if (drawn.current === undefined) return undefined;
    const { view, past } = drawn.current;
    // In one step: a page that was saved anew under the text is not, for a moment, a change of the person's.
    const changes = changesTo(view.state.doc, value);
    const effects = compareWith === undefined ? [] : comparedAnew(view.state, compareWith);
    const answer = told !== answered.current;
    // An input method is making its signs out of what was typed, here or side by side: a text changed under it would take
    // them away. The answer waits until it is done, which not every phone says: so it is looked again.
    if (answer && changes.length > 0 && [view, follower.current].some((shown) => shown?.composing === true)) {
      const again = setTimeout(tell, LOOKS_AGAIN);
      return () => clearTimeout(again);
    }
    answered.current = told;
    if (changes.length === 0 && effects.length === 0) return undefined;
    const nothingYet = groupsIn(view.state).length === 0;
    // What came with another text to compare with is somebody else's: no step of the caller's.
    const steps = undoneByCaller && !answer && effects.length === 0;
    // To the letter: an answer is not indented, as something typed is.
    view.dispatch({
      changes,
      effects: steps ? past.reconfigure([]) : effects,
      ...(answer ? { annotations: asAnswer, filter: false } : { annotations: asData }),
    });
    if (steps) view.dispatch({ effects: past.reconfigure(history()) });
    if (nothingYet && !steps && !touched.current && latest.current.places?.opensAt === undefined) openOnTheFirst(view);
    return undefined;
  }, [value, compareWith, told, undoneByCaller]);

  // Where the names and the problem stand now, in the text that was just put in.
  useLayoutEffect(() => {
    drawn.current?.view.dispatch({ effects: tellNames(names ?? []) });
  }, [names]);
  const at = places?.problemAt === undefined ? undefined : JSON.stringify(places.problemAt);
  useLayoutEffect(() => {
    const view = drawn.current?.view;
    if (view === undefined) return;
    view.dispatch({ effects: tellProblem(view.state, problemOf(latest.current)) });
    latest.current.places?.onProblemLine?.(problemLine(view.state));
  }, [problem, at, value]);

  // Also what a new editor is first told, so the count is right before anything is typed.
  useEffect(() => {
    const current = drawn.current;
    const now = attributes({ name, testId: testIds.text, invalid, describedBy });
    current?.view.dispatch({ effects: current.said.reconfigure(now) });
  }, [name, invalid, describedBy, testIds.text]);

  const editor = useMemo<EditorHandle>(
    () => ({
      view,
      follow: (other) => {
        follower.current = other;
        return () => {
          follower.current = undefined;
        };
      },
      find: () => {
        if (drawn.current !== undefined) openSearchPanel(drawn.current.view);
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
