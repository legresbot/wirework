/**
 * The bar's dialogs, whose code is asked for when the first of them opens (doc/ADR/0018-lazy-widgets.md,
 * customize-dialogs.tsx): what is shown while it is not there. A dialog asked for then takes the place of the one
 * before it — nobody saw that one, and two at once would open over each other when the code arrives. Code that did not
 * arrive is asked for again with the next dialog, and what the bar says of it can be closed.
 */
import { useEffect, useRef, useSyncExternalStore } from "react";
import { loadingOf } from "@wirework/react";
import { useDialogsAsked } from "./use-customize-ui";

/** What a dialog is opened by: `panel` is what it holds, undefined while it is closed. */
export interface DialogState {
  panel: unknown;
  close: () => void;
}

export interface LazyDialogs {
  /** Render them: one is open, or was once and closes the way it opened. */
  shown: boolean;
  /** Their code did not arrive. */
  failed: boolean;
  /** Not now, after all. */
  dismiss: () => void;
}

const neverChanges = () => () => undefined;

/** `component` is the lazy one that renders them all; `focusId`, where the keyboard is after `dismiss`. */
export function useLazyDialogs(
  component: unknown,
  states: readonly (DialogState | undefined)[],
  focusId: string,
): LazyDialogs {
  const asked = useDialogsAsked(states);
  const loading = loadingOf(component);
  const status = useSyncExternalStore(loading?.subscribe ?? neverChanges, () => loading?.snapshot().status ?? "ready");
  const open = states.filter((state) => state?.panel !== undefined);
  const shown = open.length > 0 || (asked && status === "ready");

  const wasOpen = useRef<ReadonlySet<number>>(new Set());
  useEffect(() => {
    const now = new Set(states.flatMap((state, at) => (state?.panel === undefined ? [] : [at])));
    const last = [...now].find((at) => !wasOpen.current.has(at));
    wasOpen.current = now;
    if (last === undefined || status === "ready") return;
    states.forEach((state, at) => {
      if (at !== last && now.has(at)) state?.close();
    });
    if (status === "failed") loading?.retry();
  });

  const dismiss = () => {
    open.forEach((state) => state?.close());
    document.getElementById(focusId)?.focus();
  };
  return { shown, failed: shown && status === "failed", dismiss };
}
