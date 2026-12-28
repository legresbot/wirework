/**
 * ALL logic of the WHOLE PAGE's text beside its editor lives here (guidelines: render-only components): what the
 * editor is told of the text's places (doc/ADR/0033-page-structure-as-text.md) — the names people know, what is put
 * away, where it opens, where Find begins and where a problem is.
 */
import { useCallback, useMemo, useState, useSyncExternalStore } from "react";
import type { Catalog } from "@wirework/engine";
import type { PageStructureState } from "@wirework/builder";
import { storePathSchema, type ReadableStore } from "@wirework/schema";
import type { TextPath, TextPlaces } from "@wirework/text-editor/components";
import type { CustomizeTexts } from "./customize-texts";
import { suggestionsAt } from "./page-suggestions";
import { NOTHING_KNOWN, placeWords, storedWords } from "./page-words";
import { namesIn, putAwayFirst, putAwayWords, readPage, type NamingWords, type ReadPage } from "./read-page";
import type { StructureLabels } from "./structure-texts";
import type { CellTitle } from "./widget-words";

export interface WholePageInput {
  structure: PageStructureState;
  texts: CustomizeTexts;
  labels: StructureLabels;
  cellTitle: CellTitle;
  /** What the application has, for the words about the caret's place; without it the text alone says what it can. */
  catalog?: (() => Catalog) | undefined;
  /** Where the page's data is: what stands at a store path now is said with the path. */
  store?: ReadableStore | undefined;
  /** The caret is in another place of the text. */
  onCaret: NonNullable<TextPlaces["onCaret"]>;
}

/** That nobody knows the name at the caret is said once: under its line. */
const SAID_AT_LINE: Partial<StructureLabels> = { hasNo: "", noAction: "", noKind: "" };

const NO_PAGE: ReadPage = { value: {}, widgets: [], parts: [] };

/** Where the text is wrong: a place of it, or wherever it stops being JSON. What has no place is only said in the strip. */
function placeOfProblem(problem: PageStructureState["problem"]): TextPlaces["problemAt"] {
  if (problem?.kind === "in-page") return problem.at;
  return problem?.kind === "not-json" ? "syntax-error" : undefined;
}

/** What stands at a store path, and each time it changes; undefined at none. */
function useStored(store: ReadableStore | undefined, path: string | undefined): unknown {
  const listen = useCallback(
    (changed: () => void) =>
      store === undefined || path === undefined ? () => undefined : store.subscribe(path, changed),
    [store, path],
  );
  return useSyncExternalStore(listen, () => (path === undefined ? undefined : store?.get(path)));
}

export function useWholePage({ structure, texts, labels, cellTitle, catalog, store, onCaret }: WholePageInput) {
  const { text, version, opensAt, problem, problemInLine } = structure;
  // While somebody types, a text is no page now and then: until it is one again the names stay as they were.
  const [read, setRead] = useState(() => ({ text, page: readPage(text) ?? NO_PAGE }));
  if (read.text !== text) setRead({ text, page: readPage(text) ?? read.page });
  const { page } = read;
  const words = useMemo<NamingWords>(() => ({ texts, labels, cellTitle }), [texts, labels, cellTitle]);
  const names = useMemo(() => namesIn(page, words), [page, words]);
  const known = useMemo(() => catalog?.() ?? NOTHING_KNOWN, [catalog]);
  const [caret, setCaret] = useState<TextPath>([]);
  const caretAt = useCallback<typeof onCaret>(
    (at, byPerson) => {
      setCaret(at);
      onCaret(at, byPerson);
    },
    [onCaret],
  );
  const mistakeHere = problem?.kind === "in-page" && problem.at.join("\n") === caret.join("\n");
  const said = useMemo(
    () => placeWords(page, caret, { ...words, known, labels: mistakeHere ? { ...labels, ...SAID_AT_LINE } : labels }),
    [page, caret, words, known, labels, mistakeHere],
  );
  // Typed sign by sign it is no path now and then, and the store has no answer for one that is not.
  const path = storePathSchema.safeParse(said.stored).data;
  const stored = useStored(store, path);
  const places: TextPlaces = {
    names,
    foldedAtFirst: version === undefined ? [] : putAwayFirst(page, version),
    foldedAs: (inside) => putAwayWords(inside, page.widgets, labels),
    opensAt,
    findsFirstIn: version,
    problemAt: placeOfProblem(problem),
    onProblemLine: problemInLine,
    // Without the one and the other there is nothing to offer, and then the text has no list.
    suggest:
      catalog === undefined && store === undefined
        ? undefined
        : (written) => suggestionsAt(written, { page, known, store, labels }),
    onCaret: caretAt,
  };
  return {
    places,
    said,
    /** It says what a page is, as the switch does: once is enough where there is no room. */
    ofPage: said.says === labels.thePageIs,
    /** What stands now at the store path the caret is on. */
    stored: store === undefined || path === undefined ? undefined : storedWords(path, stored, labels),
  };
}
