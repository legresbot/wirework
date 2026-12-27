/**
 * What ends an edit from OUTSIDE the customize bar asks first, as the bar does (doc/ADR/0026-customization-ux.md):
 * leaving the page — the menu, Back, a link — while the layout holds unsaved changes is held by the router until
 * the person answers; "Sign in as" goes through `guarded`. The question is the antd builder's own; `asText`: the edit
 * shows the page's structure as text.
 */
import { useEffect, useRef } from "react";
import { useBlocker } from "react-router";
import type { PageToolbarState } from "@wirework/builder";
import { DEFAULT_CUSTOMIZE_TEXTS, useDiscardGuard, type DiscardGuard } from "@wirework/antd-builder";

export interface LeaveGuard extends DiscardGuard {
  /** A step out of the page is held, until the person has answered. */
  asking: boolean;
}

export function useLeaveGuard(
  toolbar: Pick<PageToolbarState, "editing" | "pendingChanges" | "changedIn">,
  asText: boolean,
): LeaveGuard {
  const guard = useDiscardGuard(toolbar, DEFAULT_CUSTOMIZE_TEXTS, asText);
  const unsaved = toolbar.editing && toolbar.pendingChanges > 0;
  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) => unsaved && currentLocation.pathname !== nextLocation.pathname,
  );
  // Asked ONCE per navigation held: a render while the question is open asks nothing more.
  const { ask } = guard;
  const asked = useRef(false);
  useEffect(() => {
    if (blocker.state !== "blocked") {
      asked.current = false;
      return;
    }
    if (asked.current) return;
    asked.current = true;
    ask(blocker.proceed, blocker.reset);
  }, [blocker, ask]);
  return { ...guard, asking: blocker.state !== "unblocked" };
}
