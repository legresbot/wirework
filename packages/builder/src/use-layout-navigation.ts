/**
 * Moving between a page and the layouts INSIDE its containers
 * (doc/ADR/0009-containers.md) — the rules every host of the builder needs,
 * in one place: a container's "Edit content" opens the layout it holds and
 * a breadcrumb leads back, both WITHIN the one edit of the page — what is
 * typed in a widget's form, or changed in the page's text, is taken along —;
 * a container that was just added opens at once, so the next widget goes
 * inside it; and widgets are added to a layout inside a container on the
 * SHARED page only.
 *
 * The host keeps one piece of state — `at`, the chain of containers down to
 * the layout shown (`card-1`, `card-1/card-2`, `tabs-1/tabs.0.content`),
 * undefined for the page itself — and gives it to `usePageEditing`,
 * `usePageToolbar` and, as `addAt`, to `useBuilder`. This hook is given the
 * same state and says how it moves:
 *
 *   const [at, setAt] = useState<string | undefined>(undefined);
 *   const editing = usePageEditing({ …, at, onAt: setAt });
 *   const structure = usePageStructure(editing);
 *   const layout = useLayoutNavigation({ at, onAt: setAt, session: editing, structure,
 *     startEditing: editing.startEditing, target, addsToPage: page === "builder" });
 *   const builder = useBuilder({ …, at: layout.addAt, onAdded: layout.onAdded });
 *   <PageView onEditLayout={layout.editLayout} … />
 *   usePageToolbar({ …, at, place: structure.place, onGoTo: layout.goTo, held: layout.held })
 *
 * `goUp` is for whatever else leads back in the host — the browser's Back.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { chainSteps, layoutChain } from "@wirework/engine";
import type { EditTarget } from "./page-edits";
import type { PlacedWidget } from "./use-builder";
import type { usePageEditing } from "./use-page-editing";
import type { PageStructureState } from "./use-page-structure";

/** The open edit goes along from layout to layout. */
interface KeepsEdit {
  /** The edit session (`usePageEditing`): what is typed in the open widget's form becomes a change before the layout moves. */
  session: Pick<ReturnType<typeof usePageEditing>, "editing" | "leaveCell"> &
    Partial<Pick<ReturnType<typeof usePageEditing>, "unplaced">>;
  /** The page's structure as text, where the host has it: a text that was changed is taken along, and the next layout is shown as text, too. */
  structure?: Pick<PageStructureState, "open" | "problem" | "formLost" | "goBack" | "show"> | undefined;
  save?: undefined;
}

/** Each layout is an edit of its own: the open one is saved before another layout is shown. */
interface SavesFirst {
  /**
   * The host's "Save page": commit the open edit session, and whatever the
   * host does after a commit (loading the page again). Called before the
   * layout shown changes. What it answers (`usePageEditing().save`'s
   * outcome) is passed on by `goTo` and `editLayout`, for a host that says
   * what became of it; while it is `"refused"` or `"invalid"` nothing moves:
   * the edit is still open, with its changes.
   */
  save: () => unknown;
  /** The id a cell of the page shown has once it is saved (`usePageEditing().savedId`); its own when absent. */
  savedId?: ((cellId: string) => string) | undefined;
  session?: undefined;
  structure?: undefined;
}

export type LayoutNavigationInput = (KeepsEdit | SavesFirst) & {
  /** The layout shown: the page's own when undefined, else the one inside the containers chained here. */
  at: string | undefined;
  /** Show another layout — the host's state setter. */
  onAt: (at: string | undefined) => void;
  /** Open an edit session on the layout shown (`usePageEditing().startEditing`). */
  startEditing: () => void;
  /** Where edits go: widgets are added inside a container on the shared page (`"base"`) only. */
  target: EditTarget;
  /**
   * Whether the PAGE's own layout takes new widgets — a builder page. On any
   * other page widgets are added only inside a container (a page's own
   * layout is its configuration).
   */
  addsToPage: boolean;
  /** A widget was added: what the host does next (loading the page again). Before a container opens. */
  onChanged?: (() => void) | undefined;
};

/**
 * Why a step to another layout was not made, for a bar to say; a new object each time. `text`: the text has a mistake,
 * so what was changed in it cannot be taken along. `form`: what is typed in the open widget's form is not finished — the
 * form itself says so, and is shown. `form-lost`: the text takes away the widget whose form is not finished.
 * `unplaced`: a new widget is set up and not on the page yet, and its form goes with the layout. After these two `goOn`
 * makes the step all the same, without what was typed there.
 */
export type HeldMove = { because: "text" | "form" } | { because: Answered; goOn: () => void };
/** What a person may let go of, once asked. */
type Answered = "form-lost" | "unplaced";

export interface LayoutNavigation {
  /** Show the page (undefined) or the layout at a chain — a breadcrumb's step. `"invalid"`: it was not made (`held`). */
  goTo: (at: string | undefined) => unknown;
  /** One level up. Nothing on the page itself. */
  goUp: () => unknown;
  /** Why the last step was not made. */
  held: HeldMove | undefined;
  /** "Edit content" on a container: its layout opens IN EDIT MODE. */
  editLayout: (cellId: string, layoutPath: string) => unknown;
  /** For `useBuilder`'s `onAdded`: the page changed, and a container opens at once on its first layout. */
  onAdded: (placed: PlacedWidget) => void;
  /** Whether widgets can be added to the layout shown: offer the palette. */
  adding: boolean;
  /** Where a new widget goes — `useBuilder`'s `at`: the layout shown on the shared page, the page itself otherwise. */
  addAt: string | undefined;
}

/** A save that left the edit open: what was changed is in it, and nowhere else. */
const keepsOpen = (outcome: unknown) => outcome === "refused" || outcome === "invalid";

export function useLayoutNavigation({
  at,
  onAt,
  save,
  session,
  structure,
  startEditing,
  target,
  addsToPage,
  onChanged,
  ...input
}: LayoutNavigationInput): LayoutNavigation {
  const savedId = "savedId" in input ? input.savedId : undefined;
  const [held, setHeld] = useState<HeldMove | undefined>(undefined);
  // A move may wait for a question to be answered: what is taken along, or saved, is the page as it is by then.
  const latest = useRef({ save, savedId, session, structure });
  useEffect(() => {
    latest.current = { save, savedId, session, structure };
  }, [save, savedId, session, structure]);

  /** What is typed, or changed in the text, made changes of the edit; else why it cannot be. `letGo`: what was asked about already. */
  const carry = useCallback((letGo: readonly Answered[]): HeldMove["because"] | undefined => {
    const { session: edit, structure: text } = latest.current;
    if (edit?.editing !== true) return undefined;
    if (text?.problem !== undefined) return "text";
    if (edit.unplaced === true && !letGo.includes("unplaced")) return "unplaced";
    if (text?.formLost !== undefined) {
      if (!letGo.includes("form-lost")) return "form-lost";
    } else if (!edit.leaveCell()) {
      // The form stands on the page, under the text.
      if (text?.open === true) text.goBack();
      return "form";
    }
    if (text?.open === true) {
      text.goBack();
      text.show();
    }
    return undefined;
  }, []);
  /** Show another layout, with the edit or after it was saved; `then` is done once it is shown. */
  const move = useCallback(
    (next: string | undefined, then?: () => void): unknown => {
      const saving = latest.current.save;
      if (saving !== undefined) {
        const outcome = saving();
        if (keepsOpen(outcome)) return outcome;
        onAt(next);
        then?.();
        return outcome;
      }
      const go = (letGo: readonly Answered[]): unknown => {
        const because = carry(letGo);
        setHeld(
          because === undefined
            ? undefined
            : because === "form-lost" || because === "unplaced"
              ? { because, goOn: () => void go([...letGo, because]) }
              : { because },
        );
        if (because !== undefined) return "invalid";
        onAt(next);
        then?.();
        return undefined;
      };
      return go([]);
    },
    [onAt, carry],
  );
  const goTo = useCallback((next: string | undefined) => move(next), [move]);
  const goUp = useCallback(() => (at === undefined ? undefined : goTo(chainSteps(at).at(-2)?.at)), [at, goTo]);
  /** The chain to a layout inside a container of the layout shown now: one level further down. */
  const layoutIn = useCallback(
    (cellId: string, layoutPath: string) => [at, layoutChain(cellId, layoutPath)].filter(Boolean).join("/"),
    [at],
  );
  const editLayout = useCallback(
    (cellId: string, layoutPath: string) => {
      const { savedId: idOf, session: edit } = latest.current;
      return move(layoutIn(idOf?.(cellId) ?? cellId, layoutPath), () => {
        if (edit?.editing !== true) startEditing();
      });
    },
    [move, layoutIn, startEditing],
  );
  const onAdded = useCallback(
    (placed: PlacedWidget) => {
      onChanged?.();
      // A container: its first layout is shown as the page, in view mode, so what is meant for inside it is added next.
      const inside = placed.layouts[0];
      if (inside !== undefined) goTo(layoutIn(placed.id, inside));
    },
    [onChanged, goTo, layoutIn],
  );
  const shared = target === "base";
  return {
    goTo,
    goUp,
    held,
    editLayout,
    onAdded,
    adding: addsToPage || (at !== undefined && shared),
    addAt: shared ? at : undefined,
  };
}
