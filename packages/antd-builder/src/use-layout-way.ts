/**
 * ALL logic of the line that says where one is inside a widget (guidelines: render-only components): which names are
 * written out and which are folded, what a press on one does, and whether the strip under the line — which says how
 * many changes wait — is out of sight, so that the line says it.
 */
import { useCallback, useEffect, useState, type MouseEvent } from "react";
import type { LayoutCrumb, PageToolbarState } from "@wirework/builder";
import type { CustomizeUi } from "./use-customize-ui";

/** The names written out at most, the page's among them. */
const WRITTEN_OUT = 3;

/** Whether an element is scrolled away behind the line above it — nobody asks before `watched`. */
function useScrolledAway(id: string, behind: string, watched: boolean): boolean {
  const [away, setAway] = useState(false);
  useEffect(() => {
    const element = document.getElementById(id);
    if (!watched || element === null || typeof IntersectionObserver === "undefined") return undefined;
    const height = document.getElementById(behind)?.offsetHeight ?? 0;
    const observer = new IntersectionObserver((seen) => setAway(seen.at(-1)?.isIntersecting === false), {
      rootMargin: `-${height}px 0px 0px 0px`,
    });
    observer.observe(element);
    return () => {
      observer.disconnect();
      setAway(false);
    };
  }, [id, behind, watched]);
  return away;
}

export function useLayoutWay({ crumbs, goTo, keepsEdit, editing }: PageToolbarState, ui: CustomizeUi) {
  const { savingEdit, bannerId, wayId } = ui;
  const go = useCallback(
    (at: string | undefined) => {
      if (keepsEdit) goTo?.(at);
      else savingEdit(() => goTo?.(at));
    },
    [keepsEdit, goTo, savingEdit],
  );
  /** A name is a link to the page it is on: opened in another tab it is that page, from its start. A plain press stays here. */
  const follow = useCallback(
    (at: string | undefined) => (event: MouseEvent) => {
      if (event.ctrlKey || event.metaKey || event.shiftKey) return;
      event.preventDefault();
      go(at);
    },
    [go],
  );
  const folded: readonly LayoutCrumb[] = crumbs.length > WRITTEN_OUT ? crumbs.slice(1, 1 - WRITTEN_OUT) : [];
  const above = crumbs.at(-2);
  return {
    /** The layout one level up; undefined on the page itself. */
    above,
    back: useCallback(() => go(above?.at), [go, above?.at]),
    first: crumbs.slice(0, 1),
    /** The levels in the middle of a long way: behind the three dots. */
    folded,
    rest: crumbs.slice(1 + folded.length),
    here: crumbs.at(-1),
    go,
    follow,
    stripAway: useScrolledAway(bannerId, wayId, editing),
  };
}
