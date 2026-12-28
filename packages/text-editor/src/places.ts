/**
 * PLACES in a JSON text (doc/ADR/0034-text-editor-widgets.md): a value is found by its path, the keys and the numbers
 * that lead to it, wherever its lines are. What a caller knows of the values — what each is called, which are not looked
 * at first, which of them is wrong — is shown at the lines, and the caret says which value it is in. Nothing here knows
 * what the text is about.
 *
 * What is drawn at a place is no part of the text: a copy does not hold it, and nobody can type in it. While somebody
 * types it moves with its line; the caller, who is told the new text, says it anew.
 */
import { codeFolding, ensureSyntaxTree, foldedRanges, foldEffect, unfoldEffect } from "@codemirror/language";
import {
  Facet,
  StateEffect,
  StateField,
  type EditorState,
  type Extension,
  type Line,
  type Range,
} from "@codemirror/state";
import {
  Decoration,
  EditorView,
  ViewPlugin,
  WidgetType,
  type DecorationSet,
  type PluginValue,
  type ViewUpdate,
} from "@codemirror/view";

/** The keys and the numbers that lead to a value of a JSON text. */
export type TextPath = readonly (string | number)[];

/** A name drawn at the end of a place's first line. */
export interface PlaceName {
  at: TextPath;
  name: string;
  /** Said after it, with less weight. */
  note?: string | undefined;
  /** The place only mentions what has this name, and what is told of it stands elsewhere. */
  quiet?: boolean | undefined;
}

/** Something that could be written: a key, or a value as it is in JSON. */
export interface Suggestion {
  value: string | number | boolean | null;
  /** What it is, in a few words beside it. */
  says?: string | undefined;
}

/** What a caller knows of a JSON text's places. */
export interface TextPlaces {
  /** Drawn in the text and no part of it; Find knows them. */
  names?: readonly PlaceName[] | undefined;
  /** What is put away when the text opens, each in one line. */
  foldedAtFirst?: readonly TextPath[] | undefined;
  /** What stands in the place of lines that are put away, by the names among them; undefined for a mark. */
  foldedAs?: ((names: readonly PlaceName[]) => string | undefined) | undefined;
  /** Where the text opens; without it at its first difference, or at the top. */
  opensAt?: TextPath | undefined;
  /** Where Find looks before it looks at the rest of the text. */
  findsFirstIn?: TextPath | undefined;
  /** Where the editor's `problem` is, to be said there: a place, or wherever the text stops being JSON. */
  problemAt?: TextPath | "syntax-error" | undefined;
  /**
   * What could be written at the caret: offered while something is typed there, and when it is asked for (Ctrl+Space).
   * Undefined where the caller has nothing to offer.
   */
  suggest?:
    ((written: Pick<Written, "at" | "part" | "text" | "beside">) => readonly Suggestion[] | undefined) | undefined;
  /** The line the `problem` is said at, for whoever says elsewhere that there is one; undefined where it has no place. */
  onProblemLine?: ((line: number | undefined) => void) | undefined;
  /** The caret is in another place — put there by the person, or with the text. */
  onCaret?: ((at: TextPath, byPerson: boolean) => void) | undefined;
}

/** Where a value stands. */
interface Place {
  /** … with its key, where it has one. */
  start: number;
  from: number;
  to: number;
}

type Tree = NonNullable<ReturnType<typeof ensureSyntaxTree>>;
type SyntaxNode = Tree["topNode"];

/** As long as reading a text may take, in milliseconds: then nothing is drawn, and the text can be typed in. */
const LONGEST = 500;
const treeOf = (state: EditorState): Tree | null => ensureSyntaxTree(state, state.doc.length, LONGEST);

const keyOf = (path: TextPath): string => path.map((step) => `\n${step}`).join("");
const VALUES = new Set(["Object", "Array", "String", "Number", "True", "False", "Null"]);
const isValue = ({ name }: SyntaxNode): boolean => VALUES.has(name);

/** The value of a property, which has none yet while it is typed; the key's own node is a `PropertyName`. */
function valueOf(property: SyntaxNode): SyntaxNode | undefined {
  const last = property.lastChild;
  return last !== null && isValue(last) ? last : undefined;
}

function nameOf(state: EditorState, property: SyntaxNode): string | undefined {
  const name = property.getChild("PropertyName");
  if (name === null) return undefined;
  const said = state.sliceDoc(name.from, name.to);
  try {
    return String(JSON.parse(said));
  } catch {
    return said.replace(/^"|"$/g, "");
  }
}

/** What stands in an object or in a list, each with its key or its number. */
function* inside(state: EditorState, node: SyntaxNode): Generator<{ step: string | number; node: SyntaxNode }> {
  let index = 0;
  for (let child = node.firstChild; child !== null; child = child.nextSibling) {
    if (node.name === "Array" && isValue(child)) yield { step: index++, node: child };
    const step = child.name === "Property" ? nameOf(state, child) : undefined;
    if (step !== undefined) yield { step, node: child };
  }
}

const known = new WeakMap<Tree, ReadonlyMap<string, Place>>();

/** Every value of the text, by its path. Of a text that is not JSON yet, those that can be told. */
function placesIn(state: EditorState): ReadonlyMap<string, Place> {
  const tree = treeOf(state);
  if (tree === null) return new Map();
  const before = known.get(tree);
  if (before !== undefined) return before;
  const places = new Map<string, Place>();
  const visit = (value: SyntaxNode, at: string, start: number) => {
    places.set(at, { start, from: value.from, to: value.to });
    for (const { step, node } of inside(state, value)) {
      const key = at + keyOf([step]);
      const held = node.name === "Property" ? valueOf(node) : node;
      if (held === undefined) places.set(key, { start: node.from, from: node.from, to: node.to });
      else visit(held, key, node.from);
    }
  };
  const root = tree.topNode.firstChild;
  if (root !== null && isValue(root)) visit(root, "", root.from);
  known.set(tree, places);
  return places;
}

/** Where a value stands; undefined where the text has none at that path. */
export const placeAt = (state: EditorState, path: TextPath): Place | undefined => placesIn(state).get(keyOf(path));

/** The path of the value that a node is, or is in. */
function pathOf(state: EditorState, of: SyntaxNode): (string | number)[] {
  const path: (string | number)[] = [];
  for (let node: SyntaxNode | null = of; node !== null; node = node.parent) {
    const { parent } = node;
    if (node.name === "Property") {
      const name = nameOf(state, node);
      if (name !== undefined) path.unshift(name);
    } else if (parent?.name === "Array" && isValue(node)) path.unshift(valuesBefore(parent, node.from));
  }
  return path;
}

/** How many values a list has before a place. */
function valuesBefore(list: SyntaxNode, position: number): number {
  let count = 0;
  for (let one = list.firstChild; one !== null && one.from < position; one = one.nextSibling)
    if (isValue(one)) count += 1;
  return count;
}

/** What is being written at the caret: a key of an object, or a value, which need not be there yet. */
export interface Written {
  /** The object the key is for, or the value's own path. */
  at: TextPath;
  part: "key" | "value";
  /** What is written of it up to the caret, without the quotes. */
  text: string;
  /** Beside a key: the other keys its object has, as the text has them now. */
  beside: readonly string[];
  /** What it stands in, its quotes included: from here to there it is written anew. */
  from: number;
  to: number;
}

/** The object or the list that has its bracket, or a comma, right before a place. */
function aroundOf(tree: Tree, position: number): SyntaxNode | null {
  let node: SyntaxNode | null = tree.resolveInner(position, -1);
  while (node !== null && node.name !== "Object" && node.name !== "Array") node = node.parent;
  return node;
}

/** The keys of an object, but for the one that stands at a place. */
const keysBeside = (state: EditorState, object: SyntaxNode, at: number): string[] =>
  [...inside(state, object)].filter(({ node }) => node.from !== at).map(({ step }) => String(step));

/** What is being written at a place; undefined where nothing can be: behind a value, beside the text. */
export function writtenAt(state: EditorState, position: number): Written | undefined {
  const tree = treeOf(state);
  if (tree === null) return undefined;
  const line = state.doc.lineAt(position);
  const before = line.text.slice(0, position - line.from);
  const after = line.text.slice(position - line.from);
  // No string goes over the end of its line, so the line alone says whether the caret is in one.
  const inString = /^(?:[^"]|"(?:[^"\\]|\\.)*")*?"((?:[^"\\]|\\.)*)$/.exec(before)?.[1];
  const text = inString ?? /[\w.+-]*$/.exec(before)?.[0] ?? "";
  const from = position - text.length - (inString === undefined ? 0 : 1);
  // As far as a word goes: of a string without its end the rest of the line is not a part.
  const rest = /^[^\s",:{}[\]]*"?/.exec(after)?.[0] ?? "";
  const to = position + (inString === undefined ? rest.replace(/"$/, "") : rest).length;
  const told = state.sliceDoc(0, from).trimEnd();
  const around = aroundOf(tree, told.length);
  const written = { text, from, to, beside: [] };
  if (told.endsWith(":")) {
    const property = tree.resolveInner(told.length, -1);
    return { ...written, part: "value", at: pathOf(state, property) };
  }
  if (around === null || !/[[{,]$/.test(told)) return undefined;
  const at = pathOf(state, around);
  return around.name === "Object"
    ? { ...written, part: "key", at, beside: keysBeside(state, around, from) }
    : { ...written, part: "value", at: [...at, valuesBefore(around, from)] };
}

/**
 * Which value the caret is in. Before the first letter of a line, or behind its last, it is in what the line says: that
 * is where a press beside the text puts it.
 */
export function pathAt(state: EditorState, position: number): TextPath {
  const tree = treeOf(state);
  if (tree === null) return [];
  const { from, text } = state.doc.lineAt(position);
  const before = text.slice(0, position - from).replace(/[\s,]+$/, "");
  const at = from + (before === "" ? text.search(/\S|$/) : before.length);
  return pathOf(state, tree.resolveInner(text.trim() === "" ? position : at, before === "" ? 1 : -1));
}

/** Where a text stops being JSON: the first thing its reader did not expect. */
function syntaxErrorIn(state: EditorState): Place | undefined {
  let found: Place | undefined;
  treeOf(state)?.iterate({
    enter: ({ type, from, to }) => {
      if (type.isError && found === undefined) found = { start: from, from, to };
      return found === undefined;
    },
  });
  return found;
}

/* ---- what is drawn ---- */

/** How what a test finds is called: `<parts>-name`, `<parts>-problem-at-line`. */
const testIdsBegin = Facet.define<string, string>({ combine: ([parts]) => parts ?? "" });

class NameWidget extends WidgetType {
  constructor(readonly said: PlaceName) {
    super();
  }
  override eq({ said }: NameWidget): boolean {
    const { name, note, quiet } = this.said;
    return said.name === name && said.note === note && said.quiet === quiet;
  }
  override toDOM({ state }: EditorView): HTMLElement {
    const { name, note, quiet } = this.said;
    const drawn = document.createElement("span");
    drawn.className = quiet === true ? "ww-text-name ww-text-name-quiet" : "ww-text-name";
    drawn.dataset["testid"] = `${state.facet(testIdsBegin)}-name`;
    drawn.append(name);
    if (note === undefined) return drawn;
    const after = document.createElement("span");
    after.textContent = note;
    drawn.append(" ", after);
    return drawn;
  }
}

class ProblemWidget extends WidgetType {
  constructor(readonly words: string) {
    super();
  }
  override eq({ words }: ProblemWidget): boolean {
    return words === this.words;
  }
  override toDOM({ state }: EditorView): HTMLElement {
    const drawn = document.createElement("div");
    drawn.className = "ww-text-wrong-why";
    drawn.dataset["testid"] = `${state.facet(testIdsBegin)}-problem-at-line`;
    drawn.textContent = this.words;
    return drawn;
  }
}

const wrong = Decoration.mark({ class: "ww-text-wrong" });

/** What is wrong in the text, and where. */
interface PlacedProblem {
  words: string;
  at: TextPath | "syntax-error";
}

/** … as it stands in this text: what changes before it takes it along. */
type SaidProblem = Pick<Place, "start" | "to"> & { words: string };

function nameDecorations(state: EditorState, names: readonly PlaceName[]): DecorationSet {
  const drawn: Range<Decoration>[] = [];
  for (const said of names) {
    const place = placeAt(state, said.at);
    if (place === undefined) continue;
    drawn.push(Decoration.widget({ widget: new NameWidget(said), side: 1 }).range(state.doc.lineAt(place.start).to));
  }
  return Decoration.set(drawn, true);
}

const placeOfProblem = (state: EditorState, { at }: PlacedProblem): Place | undefined =>
  at === "syntax-error" ? syntaxErrorIn(state) : placeAt(state, at);

function saidIn(state: EditorState, problem: PlacedProblem | undefined): SaidProblem | undefined {
  const place = problem === undefined ? undefined : placeOfProblem(state, problem);
  return problem === undefined || place === undefined
    ? undefined
    : { start: place.start, to: place.to, words: problem.words };
}

/** Where a line ends as it is drawn: what is put away behind its first signs stands in it, with all its own lines. */
function drawnLineEnd(state: EditorState, line: Line): number {
  let end = line.to;
  for (let before = -1; before < end;) {
    before = end;
    foldedRanges(state).between(end, end, (_, to) => {
      end = Math.max(end, state.doc.lineAt(to).to);
    });
  }
  return end;
}

/**
 * The words stand between two lines, before the next one, and never at the end of their own: a block at the caret's own
 * place takes the line break after it out of the text when a browser's typing is read back.
 */
function problemDecorations(state: EditorState, problem: SaidProblem | undefined): DecorationSet {
  if (problem === undefined) return Decoration.none;
  const { start, words } = problem;
  const line = state.doc.lineAt(start);
  const to = Math.min(problem.to, line.to);
  const end = drawnLineEnd(state, line);
  const last = end === state.doc.length;
  const why = Decoration.widget({ widget: new ProblemWidget(words), side: last ? 2 : -1, block: true });
  const said = why.range(last ? end : end + 1);
  // Of a value with lines of its own the first one is marked; where something is missing there is nothing to mark.
  return Decoration.set(to > start ? [wrong.range(start, to), said] : [said], true);
}

const saidAnew = StateEffect.define<{ names?: readonly PlaceName[]; problem?: PlacedProblem | undefined }>();

const drawnNames = StateField.define<DecorationSet>({
  create: () => Decoration.none,
  update: (names, tr) => {
    let drawn = tr.docChanged ? names.map(tr.changes) : names;
    for (const effect of tr.effects)
      if (effect.is(saidAnew) && effect.value.names !== undefined)
        drawn = nameDecorations(tr.state, effect.value.names);
    return drawn;
  },
  provide: (field) => EditorView.decorations.from(field),
});

/** Apart from the names: what stands for lines that are put away is made of those, and here it is asked what is put away. */
const drawnProblem = StateField.define<{ said: SaidProblem | undefined; drawn: DecorationSet }>({
  create: () => ({ said: undefined, drawn: Decoration.none }),
  update: (before, tr) => {
    let { said } = before;
    if (tr.docChanged)
      said = said && { ...said, start: tr.changes.mapPos(said.start, 1), to: tr.changes.mapPos(said.to) };
    let putAway = false;
    for (const effect of tr.effects) {
      putAway ||= effect.is(foldEffect) || effect.is(unfoldEffect);
      if (effect.is(saidAnew) && "problem" in effect.value) said = saidIn(tr.state, effect.value.problem);
    }
    return said === before.said && !putAway ? before : { said, drawn: problemDecorations(tr.state, said) };
  },
  provide: (field) => EditorView.decorations.from(field, ({ drawn }) => drawn),
});

/** The names that are drawn, each with the line's end it stands at: from one place of the text to another. */
export function namesIn(state: EditorState, from = 0, to = state.doc.length): { at: number; said: PlaceName }[] {
  const names: { at: number; said: PlaceName }[] = [];
  state.field(drawnNames, false)?.between(from, to, (at, _, { spec }) => {
    const { widget } = spec as { widget: NameWidget };
    names.push({ at, said: widget.said });
  });
  return names;
}

export const tellNames = (names: readonly PlaceName[]): StateEffect<unknown> => saidAnew.of({ names });

/** The problem is said at its place, which is opened for it. */
export function tellProblem(state: EditorState, problem: PlacedProblem | undefined): StateEffect<unknown>[] {
  const at = problem === undefined ? undefined : placeOfProblem(state, problem)?.start;
  const effects: StateEffect<unknown>[] = [saidAnew.of({ problem })];
  if (at === undefined) return effects;
  foldedRanges(state).between(at, at, (from, to) => {
    if (from < at && at < to) effects.push(unfoldEffect.of({ from, to }));
  });
  return effects;
}

/** The number of the line the problem is said at. */
export function problemLine(state: EditorState): number | undefined {
  const said = state.field(drawnProblem, false)?.said;
  return said === undefined ? undefined : state.doc.lineAt(said.start).number;
}

/** What puts places away, each in one line: what is on one line already stays as it is. */
export function putAway(state: EditorState, paths: readonly TextPath[]): StateEffect<unknown>[] {
  return paths
    .flatMap((path) => placeAt(state, path) ?? [])
    .filter(({ from, to }) => state.doc.lineAt(from).to < to)
    .sort((one, other) => one.from - other.from)
    .map(({ from, to }) => foldEffect.of({ from: from + 1, to: to - 1 }));
}

/** What stands for lines that are put away: how the caller calls them, or a mark. A press brings them back. */
const foldsNamed = (foldedAs: () => TextPlaces["foldedAs"]): Extension =>
  codeFolding({
    preparePlaceholder: (state, { from, to }): string => {
      const names = namesIn(state, from + 1, to).map(({ said }) => said);
      return (names.length === 0 ? undefined : foldedAs()?.(names)) ?? "…";
    },
    placeholderDOM: (view, onclick, said: string) => {
      const drawn = document.createElement("span");
      drawn.className = "cm-foldPlaceholder";
      drawn.textContent = said;
      drawn.title = view.state.phrase("unfold");
      drawn.setAttribute("aria-label", `${said} — ${view.state.phrase("folded code")}`);
      drawn.addEventListener("click", onclick);
      return drawn;
    },
  });

/** How far a line's own beginning is from the edge: where it is too long for its room, its other lines begin there too. */
const hanging = ViewPlugin.fromClass(
  class implements PluginValue {
    lines: DecorationSet;
    constructor(view: EditorView) {
      this.lines = this.linesOf(view);
    }
    update({ docChanged, viewportChanged, view }: ViewUpdate) {
      if (docChanged || viewportChanged) this.lines = this.linesOf(view);
    }
    private linesOf({ state, visibleRanges }: EditorView): DecorationSet {
      const lines = new Map<number, Range<Decoration>>();
      for (const { from, to } of visibleRanges) {
        for (let line = state.doc.lineAt(from); ; line = state.doc.line(line.number + 1)) {
          const indent = line.text.search(/\S/);
          if (indent > 0) {
            const attributes = { style: `--ww-text-indent: ${indent + 2}ch` };
            lines.set(line.from, Decoration.line({ attributes }).range(line.from));
          }
          if (line.to >= to) break;
        }
      }
      return Decoration.set([...lines.values()], true);
    }
  },
  { decorations: (plugin) => plugin.lines },
);

/** What a text with places has beside the text itself. */
export const places = (told: () => TextPlaces | undefined, parts: string): Extension => [
  testIdsBegin.of(parts),
  drawnNames,
  drawnProblem,
  foldsNamed(() => told()?.foldedAs),
  hanging,
];
