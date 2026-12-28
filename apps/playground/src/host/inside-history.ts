/**
 * The browser's Back and Forward INSIDE a page (doc/ADR/0009-containers.md): each level one goes down into a widget is
 * an entry of the browser's history, so Back leads one level up — where the page's own "Back to …" leads — and leaves
 * the page only from the page itself.
 *
 * The router must not hear of these entries: every navigation it knows of opens a page VISIT anew (host/router.tsx),
 * also one to the page that is shown, and the open edit would be gone with the old one. So this stands before it. It
 * is created first, listens in the capture phase, and keeps to itself what moves within one page. What the router does
 * hear of always leads to a page's own entry, never to a level inside it. An entry carries on the count the router
 * keeps in the history (`idx`), so that the router, which takes back a step it has to ask about first, takes back as
 * many entries as were gone.
 *
 * It is this host's: the packages know no history, only the step up (`useLayoutNavigation`'s `goUp` and `goTo`).
 */
import { chainSteps } from "@wirework/engine";

/** What an entry inside a page says of itself, beside what the router keeps there. */
interface Level {
  /** The visit that made it: of another one — before a reload, in the tab this one was copied from — nothing is open any more. */
  visit: string;
  /** How far down it is: 1 for the first widget. */
  depth: number;
  /** The layout, as the chain of containers down to it. */
  at: string;
}

interface Entry {
  /** The router's count; undefined for an entry that is not the router's. */
  index: number | undefined;
  /** The count of the page's own entry, under all its levels. */
  page: number | undefined;
  level: Level | undefined;
}

/** What the page shown says of where one is in it. */
export interface InsideVisit {
  id: string;
  /** The layout shown; undefined on the page itself. */
  at: string | undefined;
  /** Whether Forward leads inside again: not once the edit is over. */
  enters: boolean;
  /** Whether a question about leaving the page is open: nothing moves until it is answered. */
  asking: boolean;
  /** Show another layout of the page. `"invalid"`: one stays where one is. */
  goTo: (at: string | undefined) => unknown;
}

export interface InsideHistory {
  /** Once the browser is at a page's own entry: at once — or, loaded again inside a widget, one step later. */
  ready: () => Promise<void>;
  /** The router moved: the entry it made is the one to go on from. */
  look: () => void;
  /** Where one is now, or what is open changed: the history follows. */
  follow: (visit: InsideVisit) => void;
  /** The visit is over. */
  leave: (id: string) => void;
  /** Listen no more. */
  stop: () => void;
}

/** The key in an entry's state. */
const LEVEL = "inside";
/** How long the first step may take: an entry whose page fell out of the history has none to go back to. */
const PATIENCE_MS = 1000;

const levelIn = (value: unknown): Level | undefined => {
  if (typeof value !== "object" || value === null) return undefined;
  const { visit, depth, at } = value as Partial<Record<keyof Level, unknown>>;
  return typeof visit === "string" && typeof depth === "number" && typeof at === "string"
    ? { visit, depth, at }
    : undefined;
};

export function createInsideHistory(window: Window): InsideHistory {
  const { history } = window;
  const state = (): Record<string, unknown> => (history.state as Record<string, unknown> | null) ?? {};
  const read = (): Entry => {
    const { idx, [LEVEL]: inside } = state();
    const index = typeof idx === "number" ? idx : undefined;
    const level = levelIn(inside);
    return { index, level, page: index === undefined ? undefined : index - (level?.depth ?? 0) };
  };

  /** The entry one was at last. */
  let last = read();
  let visit: InsideVisit | undefined;
  /** The page's own entry of that visit. */
  let page: number | undefined;
  /** A step of this module's own is on its way: to the entry with this count. */
  let expected: number | undefined;
  /** … or to the page's own entry of another page, which the router then hears of. */
  let passing = false;
  let settled: (() => void) | undefined;

  const depthOf = (entry: Entry) => entry.level?.depth ?? 0;
  /**
   * Where the window stands after a step within the page is the page's to say: on the way in at the line that says where
   * one is, on the way back at the widget. The browser keeps to itself where it stood at an entry — until one is at the
   * page's own again: from another page, or from the question about leaving it, it is found where it was left, as before.
   */
  const scrolls = history.scrollRestoration;
  const arrive = (entry: Entry) => {
    last = entry;
    if (depthOf(entry) === 0 && history.scrollRestoration !== scrolls) history.scrollRestoration = scrolls;
  };
  /** Go back (or forth) within the page, without anybody hearing of it. */
  const step = (by: number) => {
    if (last.index === undefined || by === 0) return;
    expected = last.index + by;
    history.go(by);
  };

  /** The history made to say where one is: an entry for each level, and no more. */
  const settle = () => {
    if (expected !== undefined || passing) return;
    if (visit === undefined || last.page !== page) return;
    if (visit.asking) return;
    const { id, at } = visit;
    const levels = at === undefined ? [] : chainSteps(at).map((level) => level.at);
    const depth = depthOf(last);
    if (depth > levels.length) return step(levels.length - depth);
    const entry = (down: number): Level => ({ visit: id, depth: down, at: levels[down - 1] ?? "" });
    const written = (down: number) => ({
      ...state(),
      ...(page === undefined ? {} : { idx: page + down }),
      [LEVEL]: entry(down),
    });
    // As far down, but in another widget: Undo may lead from one to the other.
    if (depth > 0 && (last.level?.at !== levels[depth - 1] || last.level?.visit !== id))
      history.replaceState(written(depth), "");
    // (An entry made takes this from the one before it.)
    if (depth < levels.length) history.scrollRestoration = "manual";
    for (let down = depth + 1; down <= levels.length; down += 1) history.pushState(written(down), "");
    last = read();
  };

  /** A step within the page that the person made. */
  const lead = (from: Entry, to: Entry) => {
    // The page is being opened: once it is (`follow`), the history goes back to its own entry.
    if (visit === undefined || to.page !== page) return;
    if (visit.asking) return step((from.index ?? 0) - (to.index ?? 0));
    const levels = visit.at === undefined ? [] : chainSteps(visit.at).map((level) => level.at);
    const depth = depthOf(to);
    const { level } = to;
    const wanted =
      depth < levels.length
        ? { at: levels[depth - 1] }
        : depth > levels.length && level?.visit === visit.id && visit.enters
          ? { at: level.at }
          : undefined;
    // The page moves, and says so (`follow`) — or does not, and the history goes back to where one is.
    if (wanted === undefined || visit.goTo(wanted.at) === "invalid") settle();
  };

  const onPop = (event: PopStateEvent) => {
    const to = read();
    if (to.page === undefined || to.page !== last.page) {
      passing = depthOf(to) > 0;
      if (!passing) return arrive(to);
      // Into another page, at a level inside it: on to that page's own entry, which the router hears of.
      event.stopImmediatePropagation();
      history.go(-depthOf(to));
      return;
    }
    event.stopImmediatePropagation();
    const from = last;
    arrive(to);
    if (expected === undefined) return lead(from, to);
    if (to.index === expected) expected = undefined;
    settled?.();
    settle();
  };
  window.addEventListener("popstate", onPop, { capture: true });

  return {
    ready: () => {
      const depth = depthOf(last);
      if (depth === 0) return Promise.resolve();
      return new Promise((resolve) => {
        const done = () => {
          window.clearTimeout(patience);
          settled = undefined;
          resolve();
        };
        const patience = window.setTimeout(() => {
          expected = undefined;
          history.replaceState({ ...state(), [LEVEL]: undefined }, "");
          last = read();
          done();
        }, PATIENCE_MS);
        settled = done;
        step(-depth);
      });
    },
    look: () => {
      if (!passing) arrive(read());
    },
    follow: (next) => {
      if (visit?.id !== next.id) page = last.page;
      visit = next;
      settle();
    },
    leave: (id) => {
      if (visit?.id === id) visit = undefined;
    },
    stop: () => window.removeEventListener("popstate", onPop, { capture: true }),
  };
}
