/**
 * FIND in a text (doc/ADR/0034-text-editor-widgets.md): CodeMirror's search, with a panel of ours that says how many
 * there are — or that there is nothing, where the library's stays as it is and says no word. It also knows the names
 * that are drawn at a text's places (places.ts), and begins in the part the caller says: what somebody looks for is in
 * the part they are changing, and the same words can stand in all the others.
 */
import {
  closeSearchPanel,
  getSearchQuery,
  openSearchPanel,
  replaceAll,
  replaceNext,
  search,
  searchKeymap,
  searchPanelOpen,
  SearchQuery,
  setSearchQuery,
} from "@codemirror/search";
import { StateEffect, StateField, Text, type EditorState, type Extension } from "@codemirror/state";
import {
  Decoration,
  EditorView,
  keymap,
  runScopeHandlers,
  type Command,
  type DecorationSet,
  type Panel,
} from "@codemirror/view";
import { filled, type TextLabels } from "./labels";
import { inTheMiddle } from "./marks";
import { namesIn, placeAt, type PlaceName, type TextPlaces } from "./places";

/** What is asked of whoever shows the text, each time it is needed. */
export interface FindInput {
  labels: () => TextLabels;
  places: () => TextPlaces | undefined;
  /** How the ids of the panel's parts begin. */
  parts: string;
}

/** Something found: in the text, or a name drawn at the end of a line — where `from` and `to` are the same. */
interface Match {
  from: number;
  to: number;
}

const isName = ({ from, to }: Match): boolean => from === to;
/** A name as it is drawn. */
const drawnName = ({ name, note }: PlaceName): string => (note === undefined ? name : `${name} ${note}`);

/** Everything that is found, by where it stands; none of a pattern that is not finished. */
function matchesIn(state: EditorState): Match[] {
  const query = getSearchQuery(state);
  if (!query.valid) return [];
  const found: Match[] = [];
  const inText = query.getCursor(state);
  for (let next = inText.next(); next.done !== true; next = inText.next()) {
    const { from, to } = next.value;
    if (from < to) found.push({ from, to });
  }
  for (const { at, said } of namesIn(state)) {
    if (query.getCursor(Text.of([drawnName(said)])).next().done !== true) found.push({ from: at, to: at });
  }
  return found.sort((one, other) => one.from - other.from || one.to - other.to);
}

/** The name somebody was led to: the caret at the end of its line does not say so by itself. */
const ledToName = StateEffect.define<number>();
const currentName = StateField.define<number | undefined>({
  create: () => undefined,
  update: (at, tr) => {
    for (const effect of tr.effects) if (effect.is(ledToName)) return effect.value;
    return tr.docChanged || tr.selection !== undefined ? undefined : at;
  },
});

const isCurrent =
  (state: EditorState) =>
  (match: Match): boolean => {
    const { from, to } = state.selection.main;
    return isName(match) ? state.field(currentName) === match.from : match.from === from && match.to === to;
  };

const lineOfName = Decoration.line({ class: "ww-text-found" });
const lineOfThisName = Decoration.line({ class: "ww-text-found ww-text-found-this" });

/** What is found while the panel is open, and the names among it as they are drawn then. */
interface Found {
  matches: readonly Match[];
  names: DecorationSet;
}
const NOTHING: Found = { matches: [], names: Decoration.none };

const found = StateField.define<Found>({
  create: () => NOTHING,
  update: (was, { state, docChanged, selection, effects }) => {
    if (!docChanged && selection === undefined && effects.length === 0) return was;
    if (!searchPanelOpen(state)) return NOTHING;
    const matches = matchesIn(state);
    const isThis = isCurrent(state);
    const names = matches
      .filter(isName)
      .map((match) => (isThis(match) ? lineOfThisName : lineOfName).range(state.doc.lineAt(match.from).from));
    return { matches, names: Decoration.set(names, true) };
  },
  provide: (field) => EditorView.decorations.from(field, ({ names }) => names),
});

/** What is found, those in the part that comes first before all others. */
function inOrder(state: EditorState, { places }: FindInput): { matches: readonly Match[]; inPart: number } {
  const matches = searchPanelOpen(state) ? state.field(found).matches : matchesIn(state);
  const first = places()?.findsFirstIn;
  const part = first === undefined ? undefined : placeAt(state, first);
  if (part === undefined) return { matches, inPart: matches.length };
  const isIn = ({ from }: Match) => part.start <= from && from <= part.to;
  const before = matches.filter(isIn);
  return { matches: [...before, ...matches.filter((match) => !isIn(match))], inPart: before.length };
}

/** To the next one, or to the one before; from the last on to the first. From elsewhere: on from the caret, in the part that comes first. */
const go =
  (input: FindInput, by: 1 | -1): Command =>
  (view) => {
    const { state } = view;
    if (!getSearchQuery(state).valid) return openSearchPanel(view);
    const { matches, inPart } = inOrder(state, input);
    if (matches.length === 0) return true;
    let to = matches.findIndex(isCurrent(state));
    if (to >= 0) to = (to + by + matches.length) % matches.length;
    else {
      const { from, to: end } = state.selection.main;
      const nearest = matches.slice(0, inPart);
      to =
        by > 0
          ? nearest.findIndex((match) => match.from >= end)
          : nearest.filter((match) => match.to <= from).length - 1;
      if (to < 0) to = by > 0 ? 0 : Math.max(inPart, 1) - 1;
    }
    const match = matches[to];
    if (match === undefined) return true;
    view.dispatch({
      selection: { anchor: match.from, head: match.to },
      effects: [inTheMiddle(match.from), ...(isName(match) ? [ledToName.of(match.from)] : [])],
      userEvent: "select.search",
    });
    return true;
  };

/** What stands there is replaced, and the next one is gone to. From a name, which is no text, it only goes on. */
const replaceThis =
  (input: FindInput): Command =>
  (view) =>
    inOrder(view.state, input).matches.some(isCurrent(view.state)) ? replaceNext(view) : go(input, 1)(view);

/* ---- the panel ---- */

type Attributes = Partial<Record<"name" | "type" | "aria-label" | "placeholder" | "main-field" | "role", string>>;

function element<Tag extends keyof HTMLElementTagNameMap>(
  tag: Tag,
  className: string,
  attributes: Attributes = {},
  ...children: (Node | string)[]
): HTMLElementTagNameMap[Tag] {
  const made = document.createElement(tag);
  made.className = className;
  for (const [name, value] of Object.entries(attributes)) made.setAttribute(name, value);
  made.append(...children);
  return made;
}

function findPanel(view: EditorView, input: FindInput): Panel {
  const { parts } = input;
  const labels = input.labels();
  const field = (name: string, label: string) =>
    element("input", "cm-textfield", { name, type: "text", "aria-label": label, placeholder: label });
  const box = (name: string) => element("input", "", { name, type: "checkbox" });
  const button = (name: string, label: string, run: Command) => {
    const made = element("button", "cm-button", { name, type: "button" }, label);
    made.addEventListener("click", () => run(view));
    return made;
  };
  const what = field("search", labels.find);
  what.setAttribute("main-field", "true");
  const instead = field("replace", labels.replace);
  const [matchCase, pattern, wholeWords] = [box("case"), box("re"), box("word")];
  const count = element("span", "ww-text-find-count", { role: "status" });
  const close = button("close", "×", closeSearchPanel);
  close.setAttribute("aria-label", labels.closeFind);
  close.title = labels.closeFind;
  // Seen only where the panel is narrow: what replaces takes half of it there, and most people only look for something.
  const more = button("more", labels.showReplace, (view) => {
    const open = dom.classList.toggle("ww-text-find-replaces");
    more.setAttribute("aria-expanded", String(open));
    if (open) instead.focus();
    view.requestMeasure();
    return true;
  });
  more.setAttribute("aria-expanded", "false");
  const next = go(input, 1);
  const previous = go(input, -1);
  const replace = replaceThis(input);
  const labelled = (made: HTMLInputElement, label: string) => element("label", "", {}, made, label);
  const dom = element(
    "div",
    "cm-search ww-text-find",
    {},
    what,
    button("next", labels.findNext, next),
    button("prev", labels.findPrevious, previous),
    count,
    more,
    labelled(matchCase, labels.matchCase),
    labelled(pattern, labels.pattern),
    labelled(wholeWords, labels.wholeWords),
    instead,
    button("replace", labels.replace, replace),
    button("replaceAll", labels.replaceAll, replaceAll),
    close,
  );
  dom.dataset["testid"] = `${parts}-find`;
  count.dataset["testid"] = `${parts}-find-count`;

  const queried = () =>
    new SearchQuery({
      search: what.value,
      replace: instead.value,
      caseSensitive: matchCase.checked,
      regexp: pattern.checked,
      wholeWord: wholeWords.checked,
    });
  const ask = () => {
    const query = queried();
    if (!query.eq(getSearchQuery(view.state))) view.dispatch({ effects: setSearchQuery.of(query) });
  };
  const show = (query: SearchQuery) => {
    if (query.eq(queried())) return;
    what.value = query.search;
    instead.value = query.replace;
    matchCase.checked = query.caseSensitive;
    pattern.checked = query.regexp;
    wholeWords.checked = query.wholeWord;
  };
  const say = (state: EditorState) => {
    const { matches } = inOrder(state, input);
    const at = matches.findIndex(isCurrent(state));
    const facts = { count: String(matches.length), current: String(at + 1) };
    const words = matches.length === 0 ? labels.foundNothing : at < 0 ? labels.foundCount : labels.foundAt;
    const said = getSearchQuery(state).search === "" ? "" : filled(words, facts);
    if (count.textContent !== said) count.textContent = said;
    count.classList.toggle("ww-text-find-nothing", said !== "" && matches.length === 0);
  };

  dom.addEventListener("input", ask);
  dom.addEventListener("keydown", (event) => {
    if (runScopeHandlers(view, event, "search-panel")) event.preventDefault();
    else if (event.key === "Enter" && (event.target === what || event.target === instead)) {
      event.preventDefault();
      // What was typed last, too: a field of ours that somebody filled in for them says nothing.
      ask();
      (event.target === instead ? replace : event.shiftKey ? previous : next)(view);
    }
  });
  show(getSearchQuery(view.state));
  say(view.state);
  return {
    dom,
    top: true,
    mount: () => {
      what.focus();
      what.select();
    },
    update: ({ state }) => {
      show(getSearchQuery(state));
      say(state);
    },
  };
}

/** The keys of the library's search that lead from one to the next: ours do, which know the names. */
const LEAD = new Set(["F3", "Mod-g"]);

/** Find in a text: with its keys, and with `openSearchPanel` for a button. */
export const find = (input: FindInput): Extension => [
  search({
    top: true,
    createPanel: (view) => findPanel(view, input),
    scrollToMatch: ({ from }) => inTheMiddle(from),
  }),
  currentName,
  found,
  keymap.of([
    ...[...LEAD].map((key) => ({
      key,
      run: go(input, 1),
      shift: go(input, -1),
      scope: "editor search-panel",
      preventDefault: true,
    })),
    ...searchKeymap.filter(({ key }) => key === undefined || !LEAD.has(key)),
  ]),
];
