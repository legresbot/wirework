/**
 * ALL logic of the comparison side by side lives here (guidelines: render-only components): the saved layout on the
 * left, to read, and on the right the text as it is now, to change (doc/ADR/0033-page-structure-as-text.md, "Side by
 * side"). `@codemirror/merge` lines the two up and scrolls them together; the marks and the undo of one group are the
 * ones of the editor (structure-marks.ts). Where two sides have no room — a phone held upright — there is one text, as
 * in the editor, with the saved lines above what they became and the lines that nothing happened to put away.
 *
 * There is ONE text, the editor's under the dialog. The one here repeats what is done there and tells it what is done
 * here; Undo is the editor's in both, so it takes back a change wherever it was made.
 */
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { defaultKeymap, redo, undo } from "@codemirror/commands";
import { getOriginalDoc, MergeView } from "@codemirror/merge";
import { Compartment, EditorSelection, EditorState, Prec, RangeSet, type Extension } from "@codemirror/state";
import { BlockType, EditorView, keymap } from "@codemirror/view";
import {
  changeMarks,
  COMPARISON,
  groupToShow,
  inTheMiddle,
  lineMarks,
  nameUndo,
  putBackIn,
  undoBeside,
  undoButton,
  undoPressed,
  type Labels,
} from "./structure-marks";
import {
  attributes,
  jsonText,
  replaced,
  savedAnew,
  tells,
  type CodeMirrorInput,
  type TextEditor,
} from "./use-code-mirror";
import { useDifferences } from "./use-differences";

export interface SideBySideInput extends Pick<CodeMirrorInput, "saved" | "labels" | "invalid" | "describedBy"> {
  /** The editor whose text this is. */
  editor: TextEditor;
}

/** Undo and Redo as the editor's own, for a side that keeps no history: from the keys, and from the browser's menu. */
const historyOf = (main: EditorView): Extension => [
  keymap.of([
    { key: "Mod-z", run: () => undo(main), preventDefault: true },
    { key: "Mod-y", mac: "Mod-Shift-z", run: () => redo(main), preventDefault: true },
    { linux: "Ctrl-Shift-z", run: () => redo(main), preventDefault: true },
  ]),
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

/** Each group's button between the sides: its name, and how far its lines go left and right, which draws the band. */
function nameButtons({ a, b, chunks, dom }: MergeView, labels: Labels): void {
  for (const button of dom.querySelectorAll<HTMLElement>(".ww-structure-undo")) {
    const group = chunks[Number(button.dataset["chunk"])];
    if (group === undefined) continue;
    nameUndo(button, group, b.state.doc, a.state.doc, labels);
    button.style.setProperty("--ww-saved", `${heightOf(a, group.fromA, group.toA, group.endA)}px`);
    button.style.setProperty("--ww-now", `${heightOf(b, group.fromB, group.toB, group.endB)}px`);
  }
}

const nowAttributes = ({ labels, invalid, describedBy }: Omit<SideBySideInput, "editor" | "saved">): Extension =>
  attributes({ name: labels.nowSide, testId: "structure-compare-now", invalid, describedBy });

/** The comparison as it is drawn, with room for two sides or for one text. */
interface Drawn {
  /** The text as it is now, to change. */
  now: EditorView;
  /** Somebody saved the page meanwhile. */
  tellSaved: (text: string) => void;
  destroy: () => void;
}

interface DrawnFor {
  parent: HTMLElement;
  /** The editor whose text this is. */
  main: EditorView;
  /** What a screen reader is told of the text. */
  said: Extension;
  labels: () => Labels;
  onPutBack: () => void;
}

/**
 * How often the sides are set level before anything else happens. The library does it by the lines' heights, and those
 * out of sight are only estimated, anew with every empty room put between them: in a dialog of some widths two
 * estimates answer each other, frame after frame, for as long as it is open.
 */
const MOST_IN_A_ROW = 8;

/** What is saved on the left, the text on the right, and between them a button for each group. */
function besideEachOther({ parent, main, said, labels, onPutBack }: DrawnFor): Drawn {
  let frame = 0;
  // After the frame in which the library has put the buttons where their groups are.
  const naming = () => {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(() => nameButtons(merge, labels()));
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
    jsonText,
    keymap.of(defaultKeymap),
    lineMarks({ removedLines: false }),
    EditorView.updateListener.of(naming),
  ];
  const merge = new MergeView({
    parent,
    a: {
      doc: getOriginalDoc(main.state),
      extensions: [
        both,
        // To read, select and copy: it takes the keyboard's focus, and no caret that asks to be written at.
        EditorState.readOnly.of(true),
        EditorView.editable.of(false),
        EditorView.contentAttributes.of({
          tabindex: "0",
          "aria-label": labels().savedSide,
          "data-testid": "structure-compare-saved",
        }),
      ],
    },
    b: {
      doc: main.state.doc,
      // Before the keys of every side: Undo here is the editor's.
      extensions: [historyOf(main), both, said, tells(() => main)],
    },
    diffConfig: COMPARISON,
    gutter: false,
    revertControls: "a-to-b",
    renderRevertControl: () => {
      const button = undoButton();
      // The library puts a group back as soon as the mouse goes down on it, and for no key: the click does it here.
      button.addEventListener("mousedown", (event) => event.stopPropagation());
      return button;
    },
  });
  const { a, b, dom } = merge;
  dom.addEventListener("scroll", () => {
    inARow = 0;
  });
  dom.addEventListener("click", (event) => {
    const group = merge.chunks[Number(undoPressed(event)?.dataset["chunk"])];
    if (group === undefined) return;
    putBackIn(b, a.state.doc, group);
    onPutBack();
  });
  // On a button between the sides, or in the text that is only read.
  dom.addEventListener("keydown", (event) => undoBeside(b, event));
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
    tellSaved: (text) => {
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

/** Without the room for two sides: one text, what is saved standing above what it became, and only what is around it. */
function aboveEachOther({ parent, main, said, labels, onPutBack }: DrawnFor): Drawn {
  const now = new EditorView({
    parent,
    state: EditorState.create({
      doc: main.state.doc,
      extensions: [
        historyOf(main),
        jsonText,
        keymap.of(defaultKeymap),
        changeMarks({ saved: getOriginalDoc(main.state).toString(), labels, onPutBack, folded: true }),
        said,
        tells(() => main),
      ],
    }),
  });
  return {
    now,
    tellSaved: (text) => {
      const effects = savedAnew(now.state, text);
      if (effects.length > 0) now.dispatch({ effects });
    },
    destroy: () => now.destroy(),
  };
}

/** Narrower than this a side has room for few words: about 35 characters of each. */
const LEAST_FOR_TWO = 560;

export function useSideBySide({ editor, saved, labels, invalid, describedBy }: SideBySideInput) {
  const parent = useRef<HTMLDivElement>(null);
  const drawn = useRef<(Drawn & { said: Compartment }) | undefined>(undefined);
  /** Room for one text only; undefined until it is measured. */
  const [narrow, setNarrow] = useState<boolean | undefined>(undefined);
  /** The form there was before this one, with more room or less: whether the keyboard was in it. */
  const before = useRef<{ focused: boolean } | undefined>(undefined);
  const now = useCallback(() => drawn.current?.now, []);
  const { actions, bringBackButton, focusBringBack } = useDifferences(now, editor.view);
  // Read when a side is made or a button named: other words are no new comparison.
  const latest = useRef({ labels, invalid, describedBy });
  useEffect(() => {
    latest.current = { labels, invalid, describedBy };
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
    const main = editor.view();
    const sides = parent.current;
    if (sides === null || main === undefined || narrow === undefined) return undefined;
    const said = new Compartment();
    const comparison = (narrow ? aboveEachOther : besideEachOther)({
      parent: sides,
      main,
      said: said.of(nowAttributes(latest.current)),
      labels: () => latest.current.labels,
      onPutBack: focusBringBack,
    });
    const stop = editor.follow(comparison.now);
    // It opens on the difference the editor is at, and otherwise on the first. In its other form it is where it was.
    const group = before.current === undefined ? groupToShow(main.state) : undefined;
    const selection = group === undefined ? main.state.selection : EditorSelection.single(group.fromB);
    comparison.now.dispatch({ selection, effects: inTheMiddle(selection.main.head) });
    if (before.current?.focused === true) comparison.now.focus();
    drawn.current = { ...comparison, said };
    return () => {
      before.current = { focused: sides.contains(document.activeElement) };
      stop();
      drawn.current = undefined;
      comparison.destroy();
    };
  }, [editor, narrow, focusBringBack]);

  useEffect(() => drawn.current?.tellSaved(saved), [saved]);
  useEffect(() => {
    const current = drawn.current;
    const effects = current?.said.reconfigure(nowAttributes({ labels, invalid, describedBy }));
    if (effects !== undefined) current?.now.dispatch({ effects });
  }, [labels, invalid, describedBy]);

  return { parent, narrow: narrow === true, actions, bringBackButton };
}
