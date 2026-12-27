/**
 * What a LANGUAGE is to the editor: how its text is coloured and folded, and what is wrong with one. A new language is a
 * name in `TEXT_LANGUAGES` (contracts.ts), which every page downloads, and its entry here, which only a page with an
 * editor does — the compiler asks for it.
 */
import { json } from "@codemirror/lang-json";
import type { Extension } from "@codemirror/state";
import type { TextLanguage } from "./contracts";
import { DEFAULT_TEXT_LABELS, filled, type TextLabels } from "./labels";

interface Language {
  /** As it is written in a sentence. */
  name: string;
  support: Extension;
  /** What is wrong with a text, as its own reader says it; undefined where nothing is. */
  fault: (text: string) => string | undefined;
}

const LANGUAGES: Record<TextLanguage, Language> = {
  json: {
    name: "JSON",
    support: json(),
    fault: (text) => {
      // A field nobody has filled in is not a wrong one.
      if (text.trim() === "") return undefined;
      try {
        JSON.parse(text);
        return undefined;
      } catch (error) {
        return error instanceof Error ? error.message : String(error);
      }
    },
  },
  text: { name: "text", support: [], fault: () => undefined },
};

export const supportOf = (language: TextLanguage): Extension => LANGUAGES[language].support;

/** What is wrong with a text in its language, in words — undefined where nothing is. */
export function textProblem(
  text: string,
  language: TextLanguage,
  { notValid }: Pick<TextLabels, "notValid"> = DEFAULT_TEXT_LABELS,
): string | undefined {
  const { name, fault } = LANGUAGES[language];
  const detail = fault(text);
  return detail === undefined ? undefined : filled(notValid, { language: name, detail });
}
