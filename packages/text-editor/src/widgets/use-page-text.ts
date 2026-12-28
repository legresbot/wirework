/**
 * A text of the page's data as both widgets read it. The data can have something else in its place — a number, a list,
 * an object where a server sent JSON as it is —, and that is not the same as nothing: whoever took it for an empty text
 * would write over it. So the path is read as it is, and not through `usePort`, which gives the default for both.
 */
import type { ReadableStore } from "@wirework/schema";
import { useStorePath } from "@wirework/react";

export interface PageText {
  /** Undefined when there is nothing (null is nothing), and when it is no text. */
  text: string | undefined;
  /** There is something, and it is no text. */
  notText: boolean;
}

export function usePageText(store: ReadableStore, path: string | undefined): PageText {
  const found = useStorePath<unknown>(store, path);
  return typeof found === "string"
    ? { text: found, notText: false }
    : { text: undefined, notText: found !== undefined && found !== null };
}
