/**
 * What the structure's text shows of its CHANGES (doc/ADR/0033-page-structure-as-text.md, "What changed"), as
 * CodeMirror extensions over the comparison of `@codemirror/merge`: every group of changed lines is marked by its
 * kind — changed, added, removed —, with a bar beside the line numbers, and has one button that puts it back as it
 * is saved. The looks are styles.css's, by the classes given here.
 */
import { isolateHistory } from "@codemirror/commands";
import { getChunks, getOriginalDoc, goToNextChunk, unifiedMergeView, type Chunk } from "@codemirror/merge";
import {
  RangeSet,
  RangeSetBuilder,
  type EditorState,
  type Extension,
  type Text,
  type TransactionSpec,
} from "@codemirror/state";
import { Decoration, EditorView, gutter, GutterMarker, ViewPlugin, type ViewUpdate } from "@codemirror/view";
import { compareTexts } from "./compare-texts";
import { filled, type CustomizeTexts } from "./customize-texts";

export type Labels = CustomizeTexts["labels"];
export type ChangeKind = "changed" | "added" | "removed";

/** What the comparison is made with, in the editor and side by side. */
export const COMPARISON = { override: compareTexts };

export const kindOf = ({ fromA, toA, fromB, toB }: Chunk): ChangeKind =>
  fromA === toA ? "added" : fromB === toB ? "removed" : "changed";

/** The groups of changed lines, from the first to the last. */
export const groupsIn = (state: EditorState): readonly Chunk[] => getChunks(state)?.chunks ?? [];

/** To the next group, and from the last to the first. */
export function showNextGroup(view: EditorView): void {
  goToNextChunk(view);
  // In the middle: what was removed stands above the line the caret is in.
  view.dispatch({ effects: EditorView.scrollIntoView(view.state.selection.main.head, { y: "center" }) });
  view.focus();
}

/* ---- the undo of one group ---- */

/** One group put back as it is saved — one step of its own for Undo, with the caret where it was. */
export function putBack(state: EditorState, saved: Text, { fromA, toA, endA, fromB, toB }: Chunk): TransactionSpec {
  const lines = saved.sliceString(fromA, endA);
  return {
    // A group's end is one past its last line's: the line break after it goes, or stays, with its lines.
    changes: {
      from: fromB,
      to: Math.min(toB, state.doc.length),
      insert: fromA < toA && toB <= state.doc.length ? `${lines}\n` : lines,
    },
    selection: { anchor: fromB },
    annotations: isolateHistory.of("full"),
    userEvent: "revert",
  };
}

const UNDO_WORDS = { changed: "undoChanged", added: "undoAdded", removed: "undoRemoved" } as const;
/** As much of the saved lines as a screen reader says with the button. */
const MOST_SAID = 300;

/** Which lines the button is about, in its name and its tip — and, for a screen reader, what was saved there. */
export function nameUndo(button: HTMLElement, group: Chunk, now: Text, saved: Text, labels: Labels): void {
  const kind = kindOf(group);
  const from = now.lineAt(group.fromB).number;
  const to = now.lineAt(group.endB).number;
  const lines = filled(from === to ? labels.atLine : labels.atLines, { from: String(from), to: String(to) });
  const name = filled(labels[UNDO_WORDS[kind]], { lines });
  const was = saved.sliceString(group.fromA, Math.min(group.endA, group.fromA + MOST_SAID)).trim();
  button.title = name;
  button.setAttribute("aria-label", name);
  button.setAttribute("aria-description", was);
  button.dataset["kind"] = kind;
}

const SVG = "http://www.w3.org/2000/svg";

/** A curved arrow, in the colour of the text around it. */
function undoIcon(): SVGElement {
  const icon = document.createElementNS(SVG, "svg");
  icon.setAttribute("viewBox", "0 0 16 16");
  icon.setAttribute("aria-hidden", "true");
  const path = document.createElementNS(SVG, "path");
  path.setAttribute("d", "M6 2.5 2.5 6 6 9.5M3 6h6.5a3.75 3.75 0 0 1 0 7.5H6");
  icon.append(path);
  return icon;
}

/** What it does is for whoever shows it to say: a press is heard on the element around all of them. */
export function undoButton(): HTMLButtonElement {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "ww-structure-undo";
  button.dataset["testid"] = "structure-undo";
  button.append(undoIcon());
  // The press leaves the caret where it is until the click has done its work.
  button.addEventListener("mousedown", (event) => event.preventDefault());
  return button;
}

/** The undo button a press was on. */
export const undoPressed = ({ target }: Event): HTMLElement | null =>
  target instanceof Element ? target.closest<HTMLElement>(".ww-structure-undo") : null;

/* ---- the lines, by their kind ---- */

class Bar extends GutterMarker {
  constructor(override readonly elementClass: string) {
    super();
  }
  override eq(other: Bar): boolean {
    return other.elementClass === this.elementClass;
  }
}

const marksFor = (kind: ChangeKind) => {
  const name = `ww-structure-${kind}`;
  return { line: Decoration.line({ class: name, attributes: { "data-change": kind } }), bar: new Bar(name) };
};
const MARKS = { changed: marksFor("changed"), added: marksFor("added"), removed: marksFor("removed") };

/** The changed lines in sight. */
function marksIn({ state, viewport }: EditorView) {
  const lines = new RangeSetBuilder<Decoration>();
  const bars = new RangeSetBuilder<GutterMarker>();
  const saved = getChunks(state)?.side === "a";
  for (const group of groupsIn(state)) {
    const [from, to] = saved ? [group.fromA, group.toA] : [group.fromB, group.toB];
    if (from > viewport.to) break;
    const { line, bar } = MARKS[kindOf(group)];
    for (let at = Math.max(from, viewport.from); at < Math.min(to, viewport.to + 1); at = state.doc.lineAt(at).to + 1) {
      lines.add(at, at, line);
      bars.add(at, at, bar);
    }
  }
  return { lines: lines.finish(), bars: bars.finish() };
}

const marks = ViewPlugin.fromClass(
  class {
    marks: ReturnType<typeof marksIn>;
    constructor(view: EditorView) {
      this.marks = marksIn(view);
    }
    update({ view, docChanged, viewportChanged, startState, state }: ViewUpdate) {
      if (docChanged || viewportChanged || groupsIn(startState) !== groupsIn(state)) this.marks = marksIn(view);
    }
  },
  { decorations: (plugin) => plugin.marks.lines },
);

/**
 * Every changed line by its kind, and the bar beside it; `@codemirror/merge` marks the characters inside. With
 * `removedLines` what stands between the lines is what was removed there, and has its bar too.
 */
export const lineMarks = ({ removedLines }: { removedLines: boolean }): Extension => [
  marks,
  gutter({
    class: "ww-structure-bars",
    markers: (view) => view.plugin(marks)?.marks.bars ?? RangeSet.empty,
    widgetMarker: () => (removedLines ? MARKS.removed.bar : null),
  }),
];

/* ---- all of it, for one text ---- */

/** The buttons in the text itself: made once for a group, they are named again whenever lines move. */
class UndoButtons {
  constructor(
    private readonly view: EditorView,
    private readonly labels: () => Labels,
  ) {
    view.contentDOM.addEventListener("click", this.press);
    this.name();
  }
  update() {
    this.name();
  }
  destroy() {
    this.view.contentDOM.removeEventListener("click", this.press);
  }
  private groupOf(button: HTMLElement): Chunk | undefined {
    const at = this.view.posAtDOM(button);
    return groupsIn(this.view.state).find((group) => group.fromB === at);
  }
  private readonly press = (event: Event) => {
    const button = undoPressed(event);
    const group = button === null ? undefined : this.groupOf(button);
    if (group === undefined) return;
    this.view.dispatch(putBack(this.view.state, getOriginalDoc(this.view.state), group));
    this.view.focus();
  };
  private readonly names = {
    key: this,
    read: () => undefined,
    write: () => {
      const { state, contentDOM } = this.view;
      for (const button of contentDOM.querySelectorAll<HTMLElement>(".ww-structure-undo")) {
        const group = this.groupOf(button);
        const lines = button.closest<HTMLElement>(".cm-deletedChunk");
        if (group === undefined || lines === null) continue;
        nameUndo(button, group, state.doc, getOriginalDoc(state), this.labels());
        lines.dataset["kind"] = kindOf(group);
        if (group.fromA < group.toA) lines.dataset["change"] = "removed";
      }
    },
  };
  private name() {
    this.view.requestMeasure(this.names);
  }
}

/** The changes of a text against the saved one, in the text itself: the lines removed stand where they were. */
export const changeMarks = (saved: string, labels: () => Labels): Extension => [
  unifiedMergeView({
    original: saved,
    diffConfig: COMPARISON,
    gutter: false,
    // A few lines are not a JSON of their own: read as one, their names would have the colour of a value.
    syntaxHighlightDeletions: false,
    // Asked for two buttons a group, it is given one: there is nothing to accept here.
    mergeControls: (type) => (type === "reject" ? undoButton() : document.createElement("span")),
  }),
  lineMarks({ removedLines: true }),
  ViewPlugin.define((view) => new UndoButtons(view, labels)),
];
