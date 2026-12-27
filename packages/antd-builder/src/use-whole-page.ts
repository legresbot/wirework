/**
 * ALL logic of the WHOLE PAGE's text beside its editor lives here (guidelines: render-only components): what the
 * editor is told of the text's places (doc/ADR/0033-page-structure-as-text.md) — the names people know, what is put
 * away, where it opens, where Find begins and where a problem is.
 */
import { useMemo, useState } from "react";
import type { PageStructureState } from "@wirework/builder";
import type { TextPlaces } from "@wirework/text-editor/components";
import type { CustomizeTexts } from "./customize-texts";
import { namesIn, putAwayFirst, putAwayWords, readPage, type NamingWords, type ReadPage } from "./read-page";
import type { StructureLabels } from "./structure-texts";
import type { CellTitle } from "./widget-words";

export interface WholePageInput {
  structure: PageStructureState;
  texts: CustomizeTexts;
  labels: StructureLabels;
  cellTitle: CellTitle;
  /** The caret is in another place of the text. */
  onCaret: NonNullable<TextPlaces["onCaret"]>;
}

const NO_PAGE: ReadPage = { value: {}, widgets: [], parts: [] };

/** Where the text is wrong: a place of it, or wherever it stops being JSON. What has no place is only said in the strip. */
function placeOfProblem(problem: PageStructureState["problem"]): TextPlaces["problemAt"] {
  if (problem?.kind === "in-page") return problem.at;
  return problem?.kind === "not-json" ? "syntax-error" : undefined;
}

export function useWholePage({ structure, texts, labels, cellTitle, onCaret }: WholePageInput) {
  const { text, version, opensAt, problem } = structure;
  // While somebody types, a text is no page now and then: until it is one again the names stay as they were.
  const [read, setRead] = useState(() => ({ text, page: readPage(text) ?? NO_PAGE }));
  if (read.text !== text) setRead({ text, page: readPage(text) ?? read.page });
  const { page } = read;
  const words = useMemo<NamingWords>(() => ({ texts, labels, cellTitle }), [texts, labels, cellTitle]);
  const names = useMemo(() => namesIn(page, words), [page, words]);
  const places: TextPlaces = {
    names,
    foldedAtFirst: version === undefined ? [] : putAwayFirst(page, version),
    foldedAs: (inside) => putAwayWords(inside, page.widgets, labels),
    opensAt,
    findsFirstIn: version,
    problemAt: placeOfProblem(problem),
    onCaret,
  };
  return { places };
}
