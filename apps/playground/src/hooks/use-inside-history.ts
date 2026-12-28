/**
 * The browser's history told where one is inside the page shown (host/inside-history.ts): Back leads one level up as the
 * page's own "Back to …" does, with the same rules — what is typed comes along, a text with a mistake stays.
 */
import { useEffect } from "react";
import type { InsideHistory, InsideVisit } from "../host/inside-history";

/** A page's visits are counted from one with every load of the application; in the browser's history they are told apart. */
const LOAD = Math.random().toString(36).slice(2);

export function useInsideHistory(
  inside: InsideHistory,
  { visit, at, enters, asking, goTo }: Omit<InsideVisit, "id"> & { visit: number },
): void {
  const id = `${LOAD}:${String(visit)}`;
  useEffect(() => inside.follow({ id, at, enters, asking, goTo }), [inside, id, at, enters, asking, goTo]);
  useEffect(() => () => inside.leave(id), [inside, id]);
}
