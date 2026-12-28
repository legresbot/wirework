/**
 * What ends an edit from OUTSIDE the customize bar asks first, as the bar does (doc/ADR/0026-customization-ux.md):
 * a navigation — the menu, Back, a link — while there are unsaved changes is held by the router until the person
 * answers. Also one to the page that is shown: every navigation opens a visit anew (host/router.tsx). (The levels
 * inside a page never reach the router: host/inside-history.ts.) "Sign in as" goes through `guarded`, which ends the
 * edit once it is answered, so that the navigation that follows asks nothing more. The question is the antd builder's
 * own; `asText`: the edit shows the page's structure as text.
 */
import { useCallback, useEffect, useRef } from "react";
import { useBlocker } from "react-router";
import type { PageToolbarState } from "@wirework/builder";
import { DEFAULT_CUSTOMIZE_TEXTS, useDiscardGuard, type DiscardGuard } from "@wirework/antd-builder";

export interface LeaveGuard extends DiscardGuard {
  /** A step out of the page is held, until the person has answered. */
  asking: boolean;
}

export function useLeaveGuard(
  toolbar: Pick<PageToolbarState, "editing" | "pendingChanges" | "changedIn" | "cancel">,
  asText: boolean,
): LeaveGuard {
  const guard = useDiscardGuard(toolbar, DEFAULT_CUSTOMIZE_TEXTS, asText);
  const { editing, pendingChanges, cancel } = toolbar;
  const blocker = useBlocker(editing && pendingChanges > 0);
  // Asked ONCE per navigation held: a render while the question is open asks nothing more.
  const { ask, guarded } = guard;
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
  const ending = useCallback(
    (action: () => void) =>
      guarded(() => {
        if (editing) cancel();
        action();
      }),
    [guarded, editing, cancel],
  );
  return { ...guard, guarded: ending, asking: blocker.state !== "unblocked" };
}
