/**
 * What a text shows of its CHANGES against the one it is compared with, the ORIGINAL
 * (doc/ADR/0033-page-structure-as-text.md, "What changed"), as CodeMirror extensions over the comparison of
 * `@codemirror/merge`: every group of changed lines is marked by its kind — changed, added, removed —, with a bar
 * beside the line numbers, and has one button that puts it back as it was, where the text can be written in. The one
 * the caret is in is the CURRENT one: its bar is broader, and "Previous" and "Next" go on from it. The looks are
 * styles.css's, by the classes given here.
 */
import { isolateHistory, undoDepth } from "@codemirror/commands";
import { getChunks, getOriginalDoc, unifiedMergeView, type Chunk } from "@codemirror/merge";
import {
  RangeSet,
  RangeSetBuilder,
  EditorState,
  StateEffect,
  StateField,
  Transaction,
  type Extension,
  type Text,
  type TransactionSpec,
} from "@codemirror/state";
import {
  Decoration,
  EditorView,
  gutter,
  GutterMarker,
  keymap,
  runScopeHandlers,
  ViewPlugin,
  type Command,
  type ViewUpdate,
} from "@codemirror/view";
import { compareTexts } from "./compare-texts";
import { filled, type TextLabels } from "./labels";

export type ChangeKind = "changed" | "added" | "removed";

/** What the comparison is made with, in the editor and side by side. */
export const COMPARISON = { override: compareTexts };

export const kindOf = ({ fromA, toA, fromB, toB }: Chunk): ChangeKind =>
  fromA === toA ? "added" : fromB === toB ? "removed" : "changed";

/** The groups of changed lines, from the first to the last. */
export const groupsIn = (state: EditorState): readonly Chunk[] => getChunks(state)?.chunks ?? [];

/** The group the caret is in, by its place among them; -1 where it is in none. */
const currentIn = (state: EditorState): number => {
  const { head } = state.selection.main;
  return groupsIn(state).findIndex((group) => group.fromB <= head && head <= group.endB);
};

/** Where a text is opened: on the group the caret is in, and if it is in none, on the first. */
export const groupToShow = (state: EditorState): Chunk | undefined =>
  groupsIn(state)[currentIn(state)] ?? groupsIn(state)[0];

/** A group brought to the middle, by the line the caret is in: what was removed stands above it. */
export const inTheMiddle = (at: number): StateEffect<unknown> => EditorView.scrollIntoView(at, { y: "center" });

/** With less of the text in the window than this part of it, a difference is not seen with what is around it. */
const LEAST_IN_SIGHT = 1 / 3;

/** The editor, or the comparison, that stands in a page: the text with the buttons above it. */
const WHOLE = ".ww-text-editor, .ww-text-comparison";

/**
 * … and only the text moves for it, to the middle of what the window shows of it. The library moves the page as well,
 * and takes the button away that was just pressed. The page moves only where the window shows too little of the text:
 * then the text comes in whole, with the buttons above it — and not even then unless `movesPage` says so: a text that
 * opens somewhere down a page is not what the person came for.
 */
export const scrollsAlone = (movesPage: () => boolean): Extension =>
  EditorView.scrollHandler.of((view, { head }, { y }) => {
    const { node } = view.domAtPos(head);
    const line = (node instanceof Element ? node : node.parentElement)?.closest(".cm-line");
    if (y !== "center" || line === undefined || line === null) return false;
    // Side by side the two texts scroll as one, in the element around them.
    const text = view.dom.closest(".cm-mergeView") ?? view.scrollDOM;
    const inWindow = () => {
      const { top, bottom, height } = text.getBoundingClientRect();
      return { top, height, from: Math.max(top, 0), to: Math.min(bottom, window.innerHeight) };
    };
    let seen = inWindow();
    if (seen.top < 0 || seen.to - seen.from < seen.height * LEAST_IN_SIGHT) {
      if (movesPage()) {
        (view.dom.closest(WHOLE) ?? text).scrollIntoView({ block: "nearest", behavior: "instant" });
        seen = inWindow();
      } else {
        const { top, bottom, height } = text.getBoundingClientRect();
        seen = { top, height, from: top, to: bottom };
      }
    }
    const { top } = (line.previousElementSibling?.closest(REMOVED) ?? line).getBoundingClientRect();
    const { bottom } = line.getBoundingClientRect();
    // Of more lines than there is room for the first ones: the undo button is there.
    text.scrollTop += Math.min((top + bottom - seen.from - seen.to) / 2, top - seen.from);
    return true;
  });

/* ---- a place that is asked for beside the text ---- */

const markFound = StateEffect.define<number>();
const FOUND = Decoration.line({ class: "ww-text-found" });

/** The line somebody asked for, marked until the caret goes on or the text changes. */
export const foundLine: Extension = StateField.define<RangeSet<Decoration>>({
  create: () => RangeSet.empty,
  update: (marked, { effects, docChanged, selection }) => {
    const asked = effects.find((effect) => effect.is(markFound));
    if (asked !== undefined) return RangeSet.of([FOUND.range(asked.value)]);
    return docChanged || selection !== undefined ? RangeSet.empty : marked;
  },
  provide: (field) => EditorView.decorations.from(field),
});

/** The caret at the first place that says `words`, and its line marked. The keyboard stays where the person asked from. */
export function showWords(view: EditorView, words: string): void {
  const at = view.state.doc.toString().indexOf(words);
  if (at < 0) return;
  const line = view.state.doc.lineAt(at).from;
  view.dispatch({ selection: { anchor: at }, effects: [inTheMiddle(at), markFound.of(line)] });
}

/** The caret in the next group — from the last on to the first — or in the one before. The keyboard stays where it is. */
export function showGroup(view: EditorView, which: "previous" | "next"): void {
  const groups = groupsIn(view.state);
  const { head } = view.state.selection.main;
  const current = currentIn(view.state);
  const before = groups.filter((group, at) => at < current || (current < 0 && group.fromB < head)).length;
  const next = current < 0 ? before : before + 1;
  const group = which === "next" ? (groups[next] ?? groups[0]) : (groups[before - 1] ?? groups.at(-1));
  if (group === undefined) return;
  view.dispatch({ selection: { anchor: group.fromB }, effects: inTheMiddle(group.fromB) });
}

/* ---- the undo of one group ---- */

/** One group put back as it was — one step of its own for Undo. */
export function putBack(state: EditorState, original: Text, { fromA, toA, endA, fromB, toB }: Chunk): TransactionSpec {
  const lines = original.sliceString(fromA, endA);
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

/** The same done, with the caret there first: Undo leads to where it was before the step — here, where the lines come back. */
export function putBackIn(view: EditorView, original: Text, group: Chunk): void {
  view.dispatch({ selection: { anchor: group.fromB } });
  view.dispatch(putBack(view.state, original, group));
}

/** Where the keyboard is beside the text. The library finds the key there as it does in the text: also where Z is Я. */
const BESIDE = "beside";

/** The keys of Undo and Redo, in the text and beside it. */
export const undoKeys = (undo: Command, redo: Command): Extension =>
  keymap.of(
    [
      { key: "Mod-z", run: undo },
      { key: "Mod-y", mac: "Mod-Shift-z", run: redo },
      { linux: "Ctrl-Shift-z", run: redo },
    ].map((binding) => ({ ...binding, preventDefault: true, scope: `editor ${BESIDE}` })),
  );

/**
 * Undo and Redo pressed beside the text — on a button, on lines that are only looked at — are the text's. What had the
 * keyboard can go with the step; then the text has it.
 */
export function undoBeside(view: EditorView, event: KeyboardEvent): void {
  if (event.defaultPrevented || !runScopeHandlers(view, event, BESIDE)) return;
  event.preventDefault();
  if (document.activeElement === document.body) view.focus();
}

/** Of the steps Undo can take back, those that put a group back — each by how many there were with it. */
const putBacks = StateField.define<readonly number[]>({
  create: () => [],
  update: (steps, tr) => {
    if (!tr.docChanged || tr.isUserEvent("undo") || tr.isUserEvent("redo")) return steps;
    const depth = undoDepth(tr.state);
    // Fewer than before: the history is full and dropped its oldest, so the numbers mean other steps now.
    if (depth < undoDepth(tr.startState)) return [];
    // What came into the text from the page's data: no step of Undo, and none is another one for it.
    if (tr.annotation(Transaction.addToHistory) === false) return steps;
    const kept = steps.filter((step) => step < depth);
    return tr.isUserEvent("revert") ? [...kept, depth] : kept;
  },
});

/** What is said of a text's changes, beside it. */
export interface Differences {
  count: number;
  /** Which of them the caret is in, counted from one. */
  current: number | undefined;
  /** The last thing done was to put one back, and Undo brings it again. */
  undone: boolean;
}

export const differencesIn = (state: EditorState): Differences => {
  const current = currentIn(state);
  return {
    count: groupsIn(state).length,
    current: current < 0 ? undefined : current + 1,
    undone: state.field(putBacks, false)?.includes(undoDepth(state)) ?? false,
  };
};

const UNDO_WORDS = { changed: "undoChanged", added: "undoAdded", removed: "undoRemoved" } as const;
/** As much of the original's lines as a screen reader says with the button. */
const MOST_SAID = 300;

/** Which lines the button is about, in its name and its tip — and, for a screen reader, what was there. */
export function nameUndo(button: HTMLElement, group: Chunk, now: Text, original: Text, labels: TextLabels): void {
  const kind = kindOf(group);
  const from = now.lineAt(group.fromB).number;
  const to = now.lineAt(group.endB).number;
  const lines = filled(from === to ? labels.atLine : labels.atLines, { from: String(from), to: String(to) });
  const name = filled(labels[UNDO_WORDS[kind]], { lines });
  const was = original.sliceString(group.fromA, Math.min(group.endA, group.fromA + MOST_SAID)).trim();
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
export function undoButton(testId: string): HTMLButtonElement {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "ww-text-undo";
  button.dataset["testid"] = testId;
  button.append(undoIcon());
  // The press leaves the caret where it is until the click has done its work.
  button.addEventListener("mousedown", (event) => event.preventDefault());
  return button;
}

/** The undo button a press was on. */
export const undoPressed = ({ target }: Event): HTMLElement | null =>
  target instanceof Element ? target.closest<HTMLElement>(".ww-text-undo") : null;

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
  const name = `ww-text-${kind}`;
  const attributes = { "data-change": kind };
  return {
    line: Decoration.line({ class: name, attributes }),
    current: Decoration.line({ class: `${name} ww-text-current`, attributes }),
    bar: new Bar(name),
  };
};
const MARKS = { changed: marksFor("changed"), added: marksFor("added"), removed: marksFor("removed") };

/** The changed lines in sight. */
function marksIn({ state, viewport }: EditorView) {
  const lines = new RangeSetBuilder<Decoration>();
  const bars = new RangeSetBuilder<GutterMarker>();
  const isOriginal = getChunks(state)?.side === "a";
  const current = isOriginal ? -1 : currentIn(state);
  for (const [index, group] of groupsIn(state).entries()) {
    const [from, to] = isOriginal ? [group.fromA, group.toA] : [group.fromB, group.toB];
    if (from > viewport.to) break;
    const { bar, ...as } = MARKS[kindOf(group)];
    const line = index === current ? as.current : as.line;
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
    update({ view, docChanged, selectionSet, viewportChanged, startState, state }: ViewUpdate) {
      if (docChanged || selectionSet || viewportChanged || groupsIn(startState) !== groupsIn(state)) {
        this.marks = marksIn(view);
      }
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
    class: "ww-text-bars",
    markers: (view) => view.plugin(marks)?.marks.bars ?? RangeSet.empty,
    // Of what stands between the lines; the row that is there in place of unchanged lines is at no group.
    widgetMarker: ({ state }, _widget, { from }) =>
      removedLines && groupsIn(state).some((group) => group.fromB === from) ? MARKS.removed.bar : null,
  }),
];

/* ---- all of it, for one text ---- */

/** The undo of each group, where the text can be written in. */
export interface PutsBack {
  /** What a test finds the buttons by. */
  testId: string;
  /** A group was put back, and its button is gone: where the keyboard goes. */
  onPutBack: () => void;
}

export interface MarksInput {
  /** The text it is compared with. */
  original: string;
  labels: () => TextLabels;
  /** Without it the changes are only shown. */
  putsBack: PutsBack | undefined;
  /** Only the lines around a change are shown; the others are one row, which a press opens. */
  folded?: boolean;
}

/** So many lines are shown around a change: as far as a widget's name stands from the last line of its cell. */
const AROUND = 8;

/** What the library draws between the lines: what was removed there, and that there are lines put away. */
const REMOVED = ".cm-deletedChunk";
const PUT_AWAY = ".cm-collapsedLines";

const rowAt = ({ target }: Event, row: string): HTMLElement | null =>
  target instanceof Element ? target.closest<HTMLElement>(row) : null;

/**
 * What stands between the lines and is no text. What was removed has its undo button, made once for a group and named
 * again whenever lines move; its lines are only looked at, and copied: a press on them takes the keyboard out of the
 * text. What is put away is opened with a press or with the keyboard. No key pressed on either changes anything, but
 * for Undo and Redo.
 */
class BetweenTheLines {
  constructor(
    private readonly view: EditorView,
    private readonly input: MarksInput,
  ) {
    view.contentDOM.addEventListener("click", this.press);
    view.contentDOM.addEventListener("mousedown", this.leaveText);
    // Before CodeMirror, which takes a key on what is put away for one of the text's.
    view.contentDOM.addEventListener("keydown", this.keys, true);
    this.name();
  }
  update() {
    this.name();
  }
  destroy() {
    this.view.contentDOM.removeEventListener("click", this.press);
    this.view.contentDOM.removeEventListener("mousedown", this.leaveText);
    this.view.contentDOM.removeEventListener("keydown", this.keys, true);
  }
  private readonly leaveText = (event: MouseEvent) => {
    const lines = rowAt(event, REMOVED);
    if (lines === null || undoPressed(event) !== null) return;
    lines.tabIndex = -1;
    lines.focus({ preventScroll: true });
  };
  private readonly keys = (event: KeyboardEvent) => {
    const putAway = rowAt(event, PUT_AWAY);
    if (event.key === "Escape" || event.key === "Tab") return;
    if (putAway !== null) event.stopPropagation();
    if (putAway !== null && (event.key === "Enter" || event.key === " ")) {
      event.preventDefault();
      const at = this.view.posAtDOM(putAway);
      putAway.click();
      // To the first of them: the row the keyboard was on is gone.
      this.view.dispatch({ selection: { anchor: at } });
      this.view.focus();
    } else if (putAway !== null || rowAt(event, REMOVED) !== null) undoBeside(this.view, event);
  };
  private groupOf(element: HTMLElement): Chunk | undefined {
    const at = this.view.posAtDOM(element);
    return groupsIn(this.view.state).find((group) => group.fromB === at);
  }
  private readonly press = (event: Event) => {
    const button = undoPressed(event);
    const group = button === null ? undefined : this.groupOf(button);
    if (group === undefined) return;
    putBackIn(this.view, getOriginalDoc(this.view.state), group);
    this.input.putsBack?.onPutBack();
  };
  private readonly names = {
    key: this,
    read: () => undefined,
    write: () => {
      const { state, contentDOM } = this.view;
      const current = groupsIn(state)[currentIn(state)];
      for (const lines of contentDOM.querySelectorAll<HTMLElement>(REMOVED)) {
        const group = this.groupOf(lines);
        if (group === undefined) continue;
        const button = lines.querySelector<HTMLElement>(".ww-text-undo");
        if (button !== null) nameUndo(button, group, state.doc, getOriginalDoc(state), this.input.labels());
        lines.dataset["kind"] = kindOf(group);
        lines.classList.toggle("ww-text-current", group === current);
        if (group.fromA < group.toA) lines.dataset["change"] = "removed";
      }
      for (const row of contentDOM.querySelectorAll<HTMLElement>(PUT_AWAY)) row.tabIndex = 0;
    },
  };
  private name() {
    this.view.requestMeasure(this.names);
  }
}

/** The changes of a text against its original, in the text itself: the lines removed stand where they were. */
export const changeMarks = ({ putsBack, ...input }: MarksInput): Extension => [
  unifiedMergeView({
    original: input.original,
    diffConfig: COMPARISON,
    gutter: false,
    // A few lines are not a JSON of their own: read as one, their names would have the colour of a value.
    syntaxHighlightDeletions: false,
    ...(input.folded === true ? { collapseUnchanged: { margin: AROUND } } : {}),
    // Asked for two buttons a group, it is given one: there is nothing to accept here.
    mergeControls:
      putsBack !== undefined &&
      ((type) => (type === "reject" ? undoButton(putsBack.testId) : document.createElement("span"))),
  }),
  lineMarks({ removedLines: true }),
  putBacks,
  // The library's own words, by its own key for them.
  EditorState.phrases.of({ "$ unchanged lines": input.labels().unchangedLines }),
  ViewPlugin.define((view) => new BetweenTheLines(view, { putsBack, ...input })),
];
