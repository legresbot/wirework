/**
 * What the customize bar does that is the SCREEN's, not the page's (doc/ADR/0026-customization-ux.md): it confirms
 * what succeeded for a moment (a toast), asks before anything is lost — unsaved changes, a deleted view —, copies a
 * file's text to the clipboard, reads a dropped file, and keeps the keyboard's place when the bar changes under it.
 * The page's logic stays in @wirework/builder's hooks; this only talks to the person.
 *
 * `useDiscardGuard` is exported on its own: what ends an edit from OUTSIDE the bar — the host's "Sign in as", its
 * router leaving the page — asks the same question with it.
 */
import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from "react";
import { message, Modal } from "antd";
import type { PageStructureState, PageToolbarState, PageViewsState } from "@wirework/builder";
import { counted, filled, structureProblemText, type CustomizeTexts } from "./customize-texts";
import { TOAST } from "./widget-words";

/** The text onto the clipboard; false where the browser refuses (a page not served over https, a denied permission). */
async function writeClipboard(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

export interface DiscardGuard {
  /** Rendered once: where the question appears. */
  holder: ReactNode;
  /** Run an action that ENDS an edit — asking first when it would throw changes away. */
  guarded: (action: () => void) => void;
  /** Ask, and say what was answered: `discard` to go on, `keep` to stay (a router's blocked navigation). */
  ask: (discard: () => void, keep?: () => void) => void;
}

/**
 * The question asked before unsaved changes are lost — and, while there are any, the browser's own question before
 * the page is left or reloaded. `asText`: the edit shows the page's structure as text, so the question names no number
 * (see `counted`).
 */
export function useDiscardGuard(
  toolbar: Pick<PageToolbarState, "editing" | "pendingChanges">,
  texts: CustomizeTexts,
  asText = false,
): DiscardGuard {
  const [modal, holder] = Modal.useModal();
  const { editing, pendingChanges } = toolbar;
  const unsaved = editing ? pendingChanges : 0;

  useEffect(() => {
    if (unsaved === 0) return undefined;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [unsaved]);

  const { labels } = texts;
  const ask = useCallback(
    (discard: () => void, keep?: () => void) => {
      if (unsaved === 0) {
        discard();
        return;
      }
      void modal.confirm({
        title: counted(asText ? undefined : unsaved, labels.discardTitle, labels.discardTitleMany),
        content: labels.discardText,
        okText: labels.discardOk,
        okButtonProps: { danger: true },
        cancelText: labels.keepEditing,
        onOk: discard,
        ...(keep === undefined ? {} : { onCancel: keep }),
      });
    },
    [unsaved, asText, modal, labels],
  );
  const guarded = useCallback((action: () => void) => ask(action), [ask]);
  return { holder, guarded, ask };
}

export interface CustomizeUi {
  /** Rendered once each: where the toasts and the questions appear. */
  toastHolder: ReactNode;
  modalHolder: ReactNode;
  guardHolder: ReactNode;
  /** Run an action whose own hook ends the edit (another view, another audience) — asking first. */
  guarded: (action: () => void) => void;
  /**
   * Run an action that ends the edit only LATER (a dialog that replaces the page when submitted) — asking first,
   * and ending the edit when the person answers "Discard changes", so the answer is true at once.
   */
  endingEdit: (action: () => void) => void;
  /**
   * Run an action that KEEPS what was changed (a copy of the shown view, a step up the breadcrumb, which saves) —
   * asking first only when it cannot: the page's structure as text has a problem, so the edit would end without it.
   */
  keepingEdit: (action: () => void) => void;
  /** From the page's structure as text to the page — asking first when the text has a problem and is dropped, or drops the settings that stand open there. */
  leaveStructure: () => void;
  /** Delete the shown view, once the person has confirmed it — told, too, of the unsaved changes it ends. */
  confirmDelete: () => void;
  copy: (text: string) => void;
  /** A dropped or chosen file's text, handed to `take`; false keeps antd's upload from sending it anywhere. */
  readFile: (file: File, take: (text: string) => void) => false;
  /** The ids of where the keyboard goes when an edit begins (the banner) and when it ends (Edit layout). */
  bannerId: string;
  editId: string;
}

/**
 * Whether one of the bar's dialogs was opened yet: from then on they are all rendered, so that a dialog closes the
 * way it opened — and until then their code is not asked for (doc/ADR/0018-lazy-widgets.md).
 */
export function useDialogsAsked(states: readonly ({ panel: unknown } | undefined)[]): boolean {
  const opened = states.some((state) => state?.panel !== undefined);
  const [asked, setAsked] = useState(opened);
  if (opened && !asked) setAsked(true);
  return asked || opened;
}

export function useCustomizeUi(
  toolbar: PageToolbarState,
  views: PageViewsState | undefined,
  texts: CustomizeTexts,
  structure?: PageStructureState,
): CustomizeUi {
  const [toast, toastHolder] = message.useMessage();
  const [modal, modalHolder] = Modal.useModal();
  const asText = structure?.open === true;
  const guard = useDiscardGuard(toolbar, texts, asText);
  const { labels } = texts;

  // What succeeded is said once, when it happens — not again on a later render.
  const done = views?.done;
  const said = useRef(done?.seq ?? 0);
  useEffect(() => {
    if (done === undefined || done.seq === said.current) return;
    said.current = done.seq;
    void toast.success({ content: filled(texts.done[done.kind], { name: done.name }), className: TOAST });
  }, [done, toast, texts]);

  // The keyboard's place: Edit layout goes away when pressed and comes back when the edit ends — the focus goes to
  // the banner that replaced it, and back to Edit layout after Save or Discard, never to the page's top. Within an
  // edit, "Text editor" and "Visual editor" take each other's place: the focus stays with their banner.
  const bannerId = useId();
  const editId = useId();
  const { editing } = toolbar;
  const mode = editing ? (asText ? "structure" : "page") : "view";
  const wasMode = useRef(mode);
  useEffect(() => {
    if (mode === wasMode.current) return;
    wasMode.current = mode;
    document.getElementById(mode === "view" ? editId : bannerId)?.focus();
  }, [mode, bannerId, editId]);

  const { cancel } = toolbar;
  const { guarded } = guard;
  const endingEdit = useCallback(
    (action: () => void) =>
      guarded(() => {
        if (editing) cancel();
        action();
      }),
    [guarded, editing, cancel],
  );

  const problem = structure?.problem;
  const formLost = structure?.formLost;
  const goBack = structure?.goBack;
  const keepingEdit = useCallback(
    (action: () => void) => (problem === undefined ? action() : endingEdit(action)),
    [problem, endingEdit],
  );
  const leaveStructure = useCallback(() => {
    if (goBack === undefined) return;
    const lost =
      problem !== undefined
        ? {
            title: labels.dropTextTitle,
            content: structureProblemText(problem, texts),
            okText: labels.dropTextOk,
          }
        : formLost !== undefined
          ? {
              title: filled(labels.dropFormTitle, { cell: formLost }),
              content: labels.dropFormText,
              okText: labels.dropFormOk,
            }
          : undefined;
    if (lost === undefined) goBack();
    else
      void modal.confirm({
        ...lost,
        okButtonProps: { danger: true },
        cancelText: labels.keepEditing,
        onOk: goBack,
      });
  }, [goBack, problem, formLost, modal, labels, texts]);

  const unsaved = toolbar.editing ? toolbar.pendingChanges : 0;
  const name = views?.shown?.name;
  const remove = views?.remove;
  const confirmDelete = useCallback(() => {
    if (remove === undefined || name === undefined) return;
    void modal.confirm({
      title: filled(labels.deleteTitle, { name }),
      content:
        unsaved === 0
          ? labels.deleteText
          : counted(asText ? undefined : unsaved, labels.deleteTextUnsaved, labels.deleteTextUnsavedMany),
      okText: labels.deleteOk,
      okButtonProps: { danger: true },
      cancelText: labels.keepIt,
      onOk: remove,
    });
  }, [remove, name, modal, labels, unsaved, asText]);

  const copy = useCallback(
    (text: string) => {
      void writeClipboard(text).then((copied) =>
        copied
          ? toast.success({ content: texts.copied, className: TOAST })
          : toast.error({ content: labels.copyFailed, className: TOAST }),
      );
    },
    [toast, texts, labels],
  );

  const readFile = useCallback(
    (file: File, take: (text: string) => void): false => {
      file.text().then(take, () => void toast.error({ content: labels.readFailed, className: TOAST }));
      return false;
    },
    [toast, labels],
  );

  return {
    toastHolder,
    modalHolder,
    guardHolder: guard.holder,
    guarded,
    endingEdit,
    keepingEdit,
    leaveStructure,
    confirmDelete,
    copy,
    readFile,
    bannerId,
    editId,
  };
}
