/**
 * ALL logic of the comparison side by side lives here (guidelines: render-only components): the text it is compared
 * with on the left, to read, and the text on the right (doc/ADR/0033-page-structure-as-text.md, "Side by side").
 * `@codemirror/merge` lines the two up and scrolls them together; the marks and the undo of one group are the ones of
 * the editor (marks.ts). Where two sides have no room — a phone held upright — there is one text, as in the editor,
 * with the lines that were above what they became and the lines that nothing happened to put away.
 *
 * Over an EDITOR the right side is to change, and there is ONE text, the editor's under the dialog. The one here repeats
 * what is done there and tells it what is done here; Undo is the editor's in both, so it takes back a change wherever it
 * was made. Without an editor both sides are to read: no undo, and nothing that writes.
 */
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { defaultKeymap, redo, undo } from "@codemirror/commands";
import { getOriginalDoc, MergeView } from "@codemirror/merge";
import {
  Compartment,
  EditorSelection,
  EditorState,
  Prec,
  RangeSet,
  type Extension,
  type Text,
} from "@codemirror/state";
import { BlockType, EditorView, keymap } from "@codemirror/view";
import type { TextLabels } from "./labels";
import {
  changeMarks,
  COMPARISON,
  differencesIn,
  groupToShow,
  inTheMiddle,
  kindOf,
  lineMarks,
  nameUndo,
  putBackIn,
  undoBeside,
  undoButton,
  undoKeys,
  undoPressed,
  type Differences,
} from "./marks";
import {
  asData,
  attributes,
  changesTo,
  comparedAnew,
  isPersons,
  news,
  replaced,
  shownText,
  tells,
  type CodeMirrorInput,
  type EditorHandle,
} from "./use-code-mirror";
import { useDifferences } from "./use-differences";

export interface SideBySideInput extends Pick<CodeMirrorInput, "value" | "language" | "labels"> {
  compareWith: string;
  /** One of the two is not there: nothing is drawn, and the room for both is kept. */
  missing: boolean;
  /** The editor whose text this is, to change it here as well; without one the text is only shown. */
  editor: EditorHandle | undefined;
  /** The text cannot be taken as it is; `describedBy` is where it says why. */
  invalid: boolean;
  describedBy: string;
  /** What a test finds them by: the text as it is now, the one it is compared with, and each group's undo. */
  testIds: { now: string; compared: string; undo: string };
}

/** Undo and Redo as the editor's own, for a side that keeps no history: from the keys, and from the browser's menu. */
const historyOf = (main: EditorView): Extension => [
  undoKeys(
    () => undo(main),
    () => redo(main),
  ),
  EditorView.domEventHandlers({
    beforeinput: (event) => {
      const command = { historyUndo: undo, historyRedo: redo }[event.inputType];
      if (command === undefined) return false;
      event.preventDefault();
      return command(main);
    },
  }),
];

/** A line, without the free room before or after it that keeps the sides level. */
function lineAt(view: EditorView, at: number) {
  const { type, top, bottom } = view.lineBlockAt(at);
  const line = Array.isArray(type) ? type.find((block) => block.type === BlockType.Text) : undefined;
  return line ?? { top, bottom };
}

/** How far a group's lines go on one side, in pixels; none there, nothing. */
const heightOf = (view: EditorView, from: number, to: number, end: number): number =>
  from === to ? 0 : lineAt(view, end).bottom - lineAt(view, from).top;

/**
 * What stands between the sides for each group, a BAND from its lines on the left to those on the right: how far they
 * go on each side, and over an editor, where the band is the group's undo button as well, the button's name.
 */
function drawBands({ a, b, chunks, dom }: MergeView, labels: TextLabels): void {
  for (const band of dom.querySelectorAll<HTMLElement>(".ww-compare-band")) {
    const group = chunks[Number(band.dataset["chunk"])];
    if (group === undefined) continue;
    if (band instanceof HTMLButtonElement) nameUndo(band, group, b.state.doc, a.state.doc, labels);
    band.dataset["kind"] = kindOf(group);
    band.style.setProperty("--ww-was", `${heightOf(a, group.fromA, group.toA, group.endA)}px`);
    band.style.setProperty("--ww-now", `${heightOf(b, group.fromB, group.toB, group.endB)}px`);
  }
}

/** To read, select and copy: it takes the keyboard's focus, and no caret that asks to be written at. */
const toRead: Extension = [
  EditorState.readOnly.of(true),
  EditorView.editable.of(false),
  EditorView.contentAttributes.of({ tabindex: "0" }),
];

type Said = Pick<SideBySideInput, "labels" | "invalid" | "describedBy" | "testIds">;
const nowAttributes = ({ labels, invalid, describedBy, testIds }: Said): Extension =>
  attributes({ name: labels.nowSide, testId: testIds.now, invalid, describedBy });

/** The comparison as it is drawn, with room for two sides or for one text. */
interface Drawn {
  /** The text as it is now. */
  now: EditorView;
  /** The text is compared with another one from now on. */
  tellCompared: (text: string) => void;
  destroy: () => void;
}

interface DrawnFor {
  parent: HTMLElement;
  doc: string | Text;
  original: string | Text;
  language: CodeMirrorInput["language"];
  /** The editor whose text this is; without one it is only shown. */
  main: EditorView | undefined;
  /** What the text as it is now has besides: what a screen reader is told of it, and who hears of what is done in it. */
  now: Extension;
  movesPage: () => boolean;
  labels: () => TextLabels;
  testIds: SideBySideInput["testIds"];
  onPutBack: () => void;
}

/** What the text here has of the editor's, and what it has when there is none. Before the keys of every side: Undo is the editor's. */
const ofTheEditor = (main: EditorView | undefined): Extension =>
  main === undefined ? toRead : [historyOf(main), tells(() => main)];

/**
 * How often the sides are set level before anything else happens. The library does it by the lines' heights, and those
 * out of sight are only estimated, anew with every empty room put between them: in a dialog of some widths two
 * estimates answer each other, frame after frame, for as long as it is open.
 */
const MOST_IN_A_ROW = 8;

/** What it is compared with on the left, the text on the right, and between them a band for each group. */
function besideEachOther(input: DrawnFor): Drawn {
  const { parent, main, labels, testIds, onPutBack } = input;
  let frame = 0;
  // After the frame in which the library has put the bands where their groups are.
  const naming = () => {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(() => drawBands(merge, labels()));
  };
  let inARow = 0;
  const both: Extension = [
    // The empty room comes as a set of decorations, the only effect here that is one.
    EditorState.transactionFilter.of((tr) => {
      if (tr.docChanged) inARow = 0;
      else if (tr.effects.some((effect) => effect.value instanceof RangeSet) && ++inARow > MOST_IN_A_ROW) return [];
      return tr;
    }),
    // … and one it was about to measure for something else it does not see: asked once more, it sees every one.
    Prec.lowest(
      EditorView.updateListener.of(({ transactions, heightChanged, viewportChanged }) => {
        if (transactions.length === 0 && (heightChanged || viewportChanged)) merge.reconfigure({});
      }),
    ),
    shownText(input.language, input.movesPage),
    keymap.of(defaultKeymap),
    lineMarks({ removedLines: false }),
    EditorView.updateListener.of(naming),
  ];
  const merge = new MergeView({
    parent,
    a: {
      doc: input.original,
      extensions: [
        both,
        toRead,
        EditorView.contentAttributes.of({ "aria-label": labels().comparedSide, "data-testid": testIds.compared }),
      ],
    },
    b: { doc: input.doc, extensions: [ofTheEditor(main), both, input.now] },
    diffConfig: COMPARISON,
    gutter: false,
    revertControls: "a-to-b",
    renderRevertControl: () => {
      const band = main === undefined ? document.createElement("span") : undoButton(testIds.undo);
      band.classList.add("ww-compare-band");
      // The library puts a group back as soon as the mouse goes down on it, and for no key: the click does it here.
      band.addEventListener("mousedown", (event) => event.stopPropagation());
      return band;
    },
  });
  const { a, b, dom } = merge;
  dom.addEventListener("scroll", () => {
    inARow = 0;
  });
  if (main !== undefined) {
    dom.addEventListener("click", (event) => {
      const group = merge.chunks[Number(undoPressed(event)?.dataset["chunk"])];
      if (group === undefined) return;
      putBackIn(b, a.state.doc, group);
      onPutBack();
    });
    // On a button between the sides, or in the text that is only read.
    dom.addEventListener("keydown", (event) => undoBeside(b, event));
  }
  naming();
  // The library measures its lines when their room changes, but not right after it has drawn: a quick pull, a phone
  // turned round and a window made larger at once would leave the sides as they were. So it is told to, each time.
  // The first time, which is when they are drawn, they become level only then: what was in the middle is put there again.
  let level = false;
  const resized = new ResizeObserver(() => {
    inARow = 0;
    a.requestMeasure();
    b.requestMeasure();
    merge.reconfigure({});
    if (level) return;
    level = true;
    requestAnimationFrame(() => b.dispatch({ effects: inTheMiddle(b.state.selection.main.head) }));
  });
  resized.observe(parent);
  return {
    now: b,
    tellCompared: (text) => {
      const changes = replaced(a.state.doc, text);
      if (changes.length > 0) a.dispatch({ changes });
    },
    destroy: () => {
      resized.disconnect();
      cancelAnimationFrame(frame);
      merge.destroy();
    },
  };
}

/** Without the room for two sides: one text, what was there standing above what it became, and only what is around it. */
function aboveEachOther(input: DrawnFor): Drawn {
  const { parent, main, labels, testIds, onPutBack } = input;
  const now = new EditorView({
    parent,
    state: EditorState.create({
      doc: input.doc,
      extensions: [
        ofTheEditor(main),
        shownText(input.language, input.movesPage),
        keymap.of(defaultKeymap),
        changeMarks({
          original: input.original.toString(),
          labels,
          putsBack: main === undefined ? undefined : { testId: testIds.undo, onPutBack },
          folded: true,
        }),
        input.now,
      ],
    }),
  });
  return {
    now,
    tellCompared: (text) => {
      const effects = comparedAnew(now.state, text);
      if (effects.length > 0) now.dispatch({ effects });
    },
    destroy: () => now.destroy(),
  };
}

/** Narrower than this a side has room for few words: about 35 characters of each. */
const LEAST_FOR_TWO = 560;

export function useSideBySide(input: SideBySideInput) {
  const { editor, value, compareWith, missing, language, labels, invalid, describedBy, testIds } = input;
  const parent = useRef<HTMLDivElement>(null);
  const drawn = useRef<(Drawn & { said: Compartment }) | undefined>(undefined);
  /** Room for one text only; undefined until it is measured. */
  const [narrow, setNarrow] = useState<boolean | undefined>(undefined);
  /** What differs, of a text without an editor: that one counts for itself. */
  const [differences, setDifferences] = useState<Differences | undefined>(undefined);
  /** The person did something here: only then the page moves to show a place in the text. */
  const touched = useRef(false);
  /** The form there was before this one, with more room or less: where the caret was, and whether the keyboard was in it. */
  const before = useRef<{ caret: number; focused: boolean } | undefined>(undefined);
  const now = useCallback(() => drawn.current?.now, []);
  const { actions, bringBackButton, focusBringBack } = useDifferences(now, editor?.view);
  // Read when a side is made or a button named: other words are no new comparison.
  const latest = useRef(input);
  useEffect(() => {
    latest.current = input;
  });

  useLayoutEffect(() => {
    const sides = parent.current;
    if (sides === null) return undefined;
    const measured = () => setNarrow(sides.clientWidth < LEAST_FOR_TWO);
    measured();
    const observer = new ResizeObserver(measured);
    observer.observe(sides);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const main = editor?.view();
    const sides = parent.current;
    // The person went on elsewhere: texts that come after this are opened as the first ones are, and take nobody along.
    if (missing) {
      before.current = undefined;
      touched.current = false;
    }
    if (sides === null || missing || narrow === undefined || (editor !== undefined && main === undefined))
      return undefined;
    const said = new Compartment();
    const { value, compareWith } = latest.current;
    const counts = EditorView.updateListener.of(({ state, transactions }) => {
      setDifferences(news(differencesIn(state)));
      if (transactions.some(isPersons)) touched.current = true;
    });
    const comparison = (narrow ? aboveEachOther : besideEachOther)({
      parent: sides,
      doc: main?.state.doc ?? value,
      original: main === undefined ? compareWith : getOriginalDoc(main.state),
      language,
      main,
      now: [said.of(nowAttributes(latest.current)), main === undefined ? counts : []],
      movesPage: () => editor !== undefined || touched.current,
      labels: () => latest.current.labels,
      testIds: latest.current.testIds,
      onPutBack: focusBringBack,
    });
    const stop = editor?.follow(comparison.now);
    // It opens on the difference the editor is at, and otherwise on the first. In its other form it is where it was.
    const { state } = main ?? comparison.now;
    const group = before.current === undefined ? groupToShow(state) : undefined;
    const caret = group?.fromB ?? (main === undefined ? before.current?.caret : undefined);
    const selection = caret === undefined ? state.selection : EditorSelection.single(Math.min(caret, state.doc.length));
    comparison.now.dispatch({
      selection,
      effects: inTheMiddle(selection.main.head),
      ...(main === undefined ? { annotations: asData } : {}),
    });
    if (before.current?.focused === true) comparison.now.focus();
    drawn.current = { ...comparison, said };
    return () => {
      const { head } = comparison.now.state.selection.main;
      before.current = { caret: head, focused: sides.contains(document.activeElement) };
      stop?.();
      drawn.current = undefined;
      comparison.destroy();
    };
  }, [editor, missing, narrow, language, focusBringBack]);

  useEffect(() => {
    const view = drawn.current?.now;
    // Over an editor it is the editor that tells what is new.
    if (view === undefined || editor !== undefined) return;
    const changes = changesTo(view.state.doc, value);
    if (changes.length > 0) view.dispatch({ changes, annotations: asData });
  }, [editor, value]);
  useEffect(() => drawn.current?.tellCompared(compareWith), [compareWith]);
  useEffect(() => {
    const current = drawn.current;
    const effects = current?.said.reconfigure(nowAttributes({ labels, invalid, describedBy, testIds }));
    if (effects !== undefined) current?.now.dispatch({ effects });
  }, [labels, invalid, describedBy, testIds]);

  return { parent, narrow: narrow === true, differences, actions, bringBackButton };
}
