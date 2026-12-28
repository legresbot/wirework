/**
 * A key that stands TWICE in one object of a JSON text (doc/ADR/0033-page-structure-as-text.md, "The whole page").
 * `JSON.parse` takes the last of the two without a word: what the other one says would be lost.
 */
import type { FilePath } from "@wirework/engine";

/** What a JSON text is made of, as far as keys go: its strings — a key has its colon with it — and its brackets and commas. */
const SIGNS = /"[^"\\]*(?:\\.[^"\\]*)*"(\s*:)?|[[\]{},]/g;

/** Where the first one stands that is there already, in a text that is JSON; undefined when every key is alone. */
export function keyTwice(json: string): FilePath | undefined {
  /** The objects and lists around a place: which of its keys an object had, and where in it the place is. */
  const around: { keys?: Set<string>; step: string | number }[] = [];
  for (const [sign, colon] of json.matchAll(SIGNS)) {
    const inner = around.at(-1);
    if (sign === "{") around.push({ keys: new Set(), step: "" });
    else if (sign === "[") around.push({ step: 0 });
    else if (sign === "}" || sign === "]") around.pop();
    else if (inner === undefined) continue;
    else if (sign === ",") inner.step = typeof inner.step === "number" ? inner.step + 1 : inner.step;
    else if (colon !== undefined && inner.keys !== undefined) {
      const key = String(JSON.parse(sign.slice(0, -colon.length)));
      inner.step = key;
      if (inner.keys.has(key)) return around.map(({ step }) => step);
      inner.keys.add(key);
    }
  }
  return undefined;
}
