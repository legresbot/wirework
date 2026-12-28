/**
 * The words around Save and Discard — and the question before a step that SAVES on its way
 * (doc/ADR/0026-customization-ux.md), for a host in which each layout is an edit of its own (`useLayoutNavigation`'s
 * `save`, doc/ADR/0009-containers.md): going into a widget or back up commits what was changed so far. The bar says
 * "Nothing is kept until you save", so with changes waiting the person is asked — and told once it is saved.
 *
 * Exported on its own: the bar's way back asks with it, and so does such a host's "Edit content" on the page.
 */
import { createElement, Fragment, useCallback, type ReactNode } from "react";
import { message, Modal, type ModalFuncProps } from "antd";
import type { MessageInstance } from "antd/es/message/interface";
import type { AudienceOption, LayoutCrumb, PageToolbarState, PageViewsState } from "@wirework/builder";
import { counted, filled, forAudience, placesText, type CustomizeTexts } from "./customize-texts";
import { TOAST } from "./widget-words";

/** Who the page is customized for, as the host lists them — or, for a role nobody listed, by the choice itself. */
export function audienceShown({ audience }: Pick<PageToolbarState, "audience">): AudienceOption {
  const listed = audience.options.find((option) => option.value === audience.value);
  return listed ?? { value: audience.value, kind: "role", role: audience.value.replace(/^role:/, "") };
}

/** What the toolbar says of an edit that Save's words depend on. A host's own toolbar may leave the last two out. */
type Saving = Pick<PageToolbarState, "audience"> & Partial<Pick<PageToolbarState, "reachesEveryone" | "alsoRoles">>;

/** A question before something is thrown away has the keyboard on the button that keeps it: one Enter too many loses nothing. */
export const KEEPS = { focusable: { autoFocusButton: "cancel" } } satisfies ModalFuncProps;

/**
 * The question before unsaved changes are thrown away, whoever asks it. `undefined`: how many is not said (see
 * `counted`). `places`: the layouts they are in, where that needs saying (the toolbar's `changedIn`).
 */
export function discardQuestion(
  unsaved: number | undefined,
  texts: CustomizeTexts,
  places: readonly LayoutCrumb[] = [],
): ModalFuncProps {
  const { labels } = texts;
  const title =
    places.length === 0
      ? counted(unsaved, labels.discardTitle, labels.discardTitleMany)
      : filled(counted(unsaved, labels.discardTitleIn, labels.discardTitleManyIn), {
          places: placesText(places, texts),
        });
  return {
    ...KEEPS,
    title,
    content: labels.discardText,
    okText: labels.discardOk,
    okButtonProps: { danger: true },
    cancelText: labels.keepEditing,
  };
}

/** The other roles an edit reaches, by name: as their sentence in `alsoRoles`, or nothing. */
function ofRoles(words: string, { alsoRoles = [] }: Saving): string | undefined {
  return alsoRoles.length === 0 ? undefined : filled(words, { roles: alsoRoles.join(", ") });
}
const sentences = (...said: (string | undefined)[]): string => said.filter(Boolean).join(" ");

/**
 * What Save says, before and after it: for whom — everyone too, where a role's edit changed what a widget reads or
 * does, and each other role whose part of the page was changed.
 */
export function saveWords(toolbar: Saving, texts: CustomizeTexts): { save: string; saved: string } {
  const audience = audienceShown(toolbar);
  const { alsoEveryone, alsoRoles } = texts;
  const words =
    audience.kind === "role" && toolbar.reachesEveryone === true
      ? alsoEveryone
      : { saveFor: forAudience(texts.saveFor, audience), saved: forAudience(texts.saved, audience) };
  const role = { role: audience.role ?? "" };
  const more = toolbar.alsoRoles?.length === 1 ? alsoRoles.saveForOne : alsoRoles.saveFor;
  return {
    save: sentences(filled(words.saveFor, role), ofRoles(more, toolbar)),
    saved: sentences(filled(words.saved, role), ofRoles(alsoRoles.saved, toolbar)),
  };
}

/** What is said of a new view: what follows from it, what else it changes — if it does —, and both once it is there. */
export interface NewViewWords {
  follows: string;
  also: string | undefined;
  done: string;
}

/** The words for a copy of what is on screen, or a file, made a view for whom the page is seen as. */
export function newViewWords(
  toolbar: Saving,
  views: Pick<PageViewsState, "copyReachesPage"> | undefined,
  texts: CustomizeTexts,
): NewViewWords {
  const audience = audienceShown(toolbar);
  const also =
    audience.kind === "role" && toolbar.reachesEveryone === true
      ? texts.alsoEveryone
      : views?.copyReachesPage === true
        ? texts.alsoPage
        : undefined;
  return {
    follows: forAudience(texts.newView, audience),
    also: sentences(also?.whoSees, ofRoles(texts.alsoRoles.whoSees, toolbar)) || undefined,
    done: sentences(forAudience(texts.newViewDone, audience), also?.savedAs, ofRoles(texts.alsoRoles.saved, toolbar)),
  };
}

/**
 * What became of the changes that were to be saved, said once: that they are, and who sees them — or, from a host that
 * tells (`usePageEditing().save`'s outcome), that they were refused, or came to nothing. A text with a problem and a
 * form that is not finished (`invalid`) say so themselves, where they stand. A host that says nothing is taken to have saved.
 */
export function sayOutcome(toast: MessageInstance, outcome: unknown, saved: string, { labels }: CustomizeTexts): void {
  if (outcome === "refused") void toast.error({ content: labels.notSaved, className: TOAST });
  else if (outcome === "unchanged") void toast.info({ content: labels.nothingSaved, className: TOAST });
  else if (outcome !== "invalid") void toast.success({ content: saved, className: TOAST });
}

export interface SaveGuard {
  /** Rendered once: where the question and its confirmation appear. */
  holder: ReactNode;
  /**
   * Run an action that SAVES the open edit before it does anything else — asking first when there is something to save.
   * What the action returns is taken for the save's outcome (`useLayoutNavigation`'s `editLayout` and `goTo` say it).
   * What cannot be saved any more (the toolbar's `editLock`) is not promised to be: the question is then whether to let
   * it go, and `cancel` ends the edit before the action.
   */
  guarded: (action: () => unknown) => void;
}

/** `asText`: the edit shows the page's structure as text, so the question before changes are let go names no number. */
export function useSaveGuard(
  toolbar: Pick<PageToolbarState, "editing" | "pendingChanges"> &
    Partial<Pick<PageToolbarState, "editLock" | "cancel" | "unplaced">> &
    Saving,
  texts: CustomizeTexts,
  asText = false,
): SaveGuard {
  const [modal, modalHolder] = Modal.useModal();
  const [toast, toastHolder] = message.useMessage();
  const { editLock, cancel, unplaced } = toolbar;
  const unsaved = toolbar.editing ? toolbar.pendingChanges : 0;
  // The words and not the audience, which is another object at every render: a host gives `guarded` to its page.
  const { save, saved } = saveWords(toolbar, texts);
  const guarded = useCallback(
    (action: () => unknown) => {
      if (unsaved === 0) {
        action();
        return;
      }
      if (editLock !== undefined && cancel !== undefined) {
        const discard = () => {
          cancel();
          action();
        };
        void modal.confirm({ ...discardQuestion(asText ? undefined : unsaved, texts), onOk: discard });
        return;
      }
      const { saveFirstTitle, saveFirstText, unplacedText, keepEditing } = texts.labels;
      void modal.confirm({
        title: saveFirstTitle,
        // A widget set up and not on the page is not among what is saved.
        content: unplaced === true ? `${saveFirstText} ${unplacedText}` : saveFirstText,
        okText: save,
        cancelText: keepEditing,
        onOk: () => sayOutcome(toast, action(), saved, texts),
      });
    },
    [unsaved, asText, unplaced, editLock, cancel, save, saved, texts, modal, toast],
  );
  return { holder: createElement(Fragment, null, modalHolder, toastHolder), guarded };
}
