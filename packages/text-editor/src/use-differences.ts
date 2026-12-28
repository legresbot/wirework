/**
 * ALL logic of the buttons beside a text's changes lives here (guidelines: render-only components): to the difference
 * before and after, and back again what was undone last (doc/ADR/0033-page-structure-as-text.md, "What changed"). The
 * editor and the comparison side by side have the same ones; `shown` is the view they stand beside, `editor` the one
 * that remembers the steps, where there is one.
 *
 * The keyboard stays on a button that was pressed, so it can be pressed again: in the text the next Enter would write.
 */
import { useCallback, useMemo, useRef, type KeyboardEvent, type RefObject } from "react";
import { undo } from "@codemirror/commands";
import type { EditorView } from "@codemirror/view";
import { differencesIn, inTheMiddle, showGroup, undoBeside } from "./marks";

export interface DifferenceActions {
  showPrevious: () => void;
  showNext: () => void;
  /** Not there where nothing can be undone: beside a text that is only shown. */
  bringBack: (() => void) | undefined;
  /** Undo and Redo, pressed on one of the buttons, are the text's. */
  onKeyDown: (event: KeyboardEvent) => void;
}

export interface DifferencesState {
  actions: DifferenceActions;
  /** Where the keyboard goes when a difference was undone and its own button is gone. */
  bringBackButton: RefObject<HTMLButtonElement | null>;
  focusBringBack: () => void;
}

type View = () => EditorView | undefined;

export function useDifferences(shown: View, editor: View | undefined): DifferencesState {
  const bringBackButton = useRef<HTMLButtonElement>(null);
  const focusBringBack = useCallback(() => bringBackButton.current?.focus({ preventScroll: true }), []);
  const actions = useMemo<DifferenceActions>(() => {
    const show = (which: "previous" | "next") => () => {
      const view = shown();
      if (view !== undefined) showGroup(view, which);
    };
    return {
      showPrevious: show("previous"),
      showNext: show("next"),
      bringBack:
        editor === undefined
          ? undefined
          : () => {
              const [view, main] = [shown(), editor()];
              if (view === undefined || main === undefined || !differencesIn(main.state).undone) return;
              undo(main);
              view.dispatch({ effects: inTheMiddle(view.state.selection.main.head) });
            },
      onKeyDown: ({ nativeEvent }) => {
        const view = shown();
        if (view !== undefined) undoBeside(view, nativeEvent);
      },
    };
  }, [shown, editor]);
  return { actions, bringBackButton, focusBringBack };
}
