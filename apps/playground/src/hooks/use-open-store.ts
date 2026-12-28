/** The store of the page that is open: the shell reads the session's roles there, and what its breadcrumbs offer. */
import { useMatches } from "react-router";
import { z } from "zod";
import type { ReadableStore } from "@wirework/schema";

/** A store as the shell reads it: something that answers `get` and `subscribe` — what a page visit holds (host/router.tsx). */
const storeSchema = z.custom<ReadableStore>(
  (store) =>
    typeof store === "object" &&
    store !== null &&
    "get" in store &&
    typeof store.get === "function" &&
    "subscribe" in store &&
    typeof store.subscribe === "function",
);

/** What a page route's loader returns has the visit's store: the application's state is read there. */
const visitStore = (data: unknown): ReadableStore | undefined =>
  z.object({ store: storeSchema }).safeParse(data).data?.store;

export const useOpenStore = (): ReadableStore | undefined =>
  useMatches()
    .map((match) => visitStore(match.loaderData))
    .filter((found) => found !== undefined)
    .at(-1);
