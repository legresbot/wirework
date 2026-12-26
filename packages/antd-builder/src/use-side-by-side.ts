/**
 * ALL logic of the comparison side by side lives here (guidelines: render-only components): the saved layout on the
 * left, to read, and on the right the text as it is now, to change (doc/ADR/0033-page-structure-as-text.md, "Side by
 * side"). `@codemirror/merge` lines the two up and scrolls them together; the marks and the undo of one group are the
 * ones of the editor (structure-marks.ts).
 *
 * There is ONE text, the editor's under the dialog. The right side repeats what is done there and tells it what is
 * done here; Undo is the editor's in both, so it takes back a change wherever it was made.
 */
import { useCallback, useEffect, useRef } from "react";
import { defaultKeymap, redo, undo } from "@codemirror/commands";
import { getOriginalDoc, MergeView } from "@codemirror/merge";
import { Compartment, EditorState, type Extension } from "@codemirror/state";
import { BlockType, EditorView, keymap } from "@codemirror/view";
import {
  COMPARISON,
  inTheMiddle,
  lineMarks,
  nameUndo,
  putBackIn,
  undoButton,
  undoPressed,
  type Labels,
} from "./structure-marks";
import { attributes, jsonText, replaced, tells, type CodeMirrorInput, type TextEditor } from "./use-code-mirror";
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

export function useSideBySide({ editor, saved, labels, invalid, describedBy }: SideBySideInput) {
  const parent = useRef<HTMLDivElement>(null);
  const drawn = useRef<{ merge: MergeView; said: Compartment } | undefined>(undefined);
  const now = useCallback(() => drawn.current?.merge.b, []);
  const { actions, bringBackButton, focusBringBack } = useDifferences(now, editor.view);
  // Read when a side is made or a button named: other words are no new comparison.
  const latest = useRef({ labels, invalid, describedBy });
  useEffect(() => {
    latest.current = { labels, invalid, describedBy };
  });

  useEffect(() => {
    const main = editor.view();
    if (parent.current === null || main === undefined) return undefined;
    let frame = 0;
    // After the frame in which the library has put the buttons where their groups are.
    const naming = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => nameButtons(merge, latest.current.labels));
    };
    const both: Extension = [
      jsonText,
      keymap.of(defaultKeymap),
      lineMarks({ removedLines: false }),
      EditorView.updateListener.of(naming),
    ];
    const said = new Compartment();
    const merge = new MergeView({
      parent: parent.current,
      a: {
        doc: getOriginalDoc(main.state),
        extensions: [
          both,
          EditorState.readOnly.of(true),
          EditorView.contentAttributes.of({
            "aria-label": latest.current.labels.savedSide,
            "data-testid": "structure-compare-saved",
          }),
        ],
      },
      b: {
        doc: main.state.doc,
        extensions: [
          // Before the keys of every side: Undo here is the editor's.
          historyOf(main),
          both,
          said.of(nowAttributes(latest.current)),
          tells(() => main),
        ],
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
    dom.addEventListener("click", (event) => {
      const group = merge.chunks[Number(undoPressed(event)?.dataset["chunk"])];
      if (group === undefined) return;
      putBackIn(b, a.state.doc, group);
      focusBringBack();
    });
    naming();
    const stop = editor.follow(b);
    // It opens on the first difference, and "Next" leads to the second.
    const [first] = merge.chunks;
    if (first !== undefined) b.dispatch({ selection: { anchor: first.fromB }, effects: inTheMiddle(first.fromB) });
    // The library measures its lines when their room changes, but not right after it has drawn: a quick pull, a phone
    // turned round and a window made larger at once would leave the sides as they were. So it is told to, each time.
    const resized = new ResizeObserver(() => {
      a.requestMeasure();
      b.requestMeasure();
      merge.reconfigure({});
    });
    resized.observe(parent.current);
    drawn.current = { merge, said };
    return () => {
      stop();
      resized.disconnect();
      cancelAnimationFrame(frame);
      drawn.current = undefined;
      merge.destroy();
    };
  }, [editor, focusBringBack]);

  // Somebody saved the page meanwhile: the left side is what is saved now.
  useEffect(() => {
    const side = drawn.current?.merge.a;
    if (side === undefined) return;
    const changes = replaced(side.state.doc, saved);
    if (changes.length > 0) side.dispatch({ changes });
  }, [saved]);
  useEffect(() => {
    const current = drawn.current;
    const effects = current?.said.reconfigure(nowAttributes({ labels, invalid, describedBy }));
    if (effects !== undefined) current?.merge.b.dispatch({ effects });
  }, [labels, invalid, describedBy]);

  return { parent, actions, bringBackButton };
}
