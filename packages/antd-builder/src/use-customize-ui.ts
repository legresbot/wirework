/**
 * What the customize bar does that is the SCREEN's, not the page's (doc/ADR/0026-customization-ux.md): it confirms
 * what succeeded for a moment (a toast), asks before anything is lost — unsaved changes, a deleted view — or before
 * a step that saves (use-save-guard.ts) —, copies a file's text to the clipboard, reads a dropped file, and keeps the
 * keyboard's place when the bar changes under it. The page's logic stays in @wirework/builder's hooks; this only
 * talks to the person.
 *
 * `useDiscardGuard` is exported on its own: what ends an edit from OUTSIDE the bar — the host's "Sign in as", its
 * router leaving the page — asks the same question with it.
 */
import { createElement, Fragment, useCallback, useEffect, useId, useRef, useState, type ReactNode } from "react";
import { message, Modal, type MenuProps, type ModalFuncProps } from "antd";
import { freeTemplateName, roleOf } from "@wirework/builder";
import type { PageStructureState, PageToolbarState, PageViewChoice, PageViewsState } from "@wirework/builder";
import { counted, filled, originalTexts, viewTitle, type CustomizeTexts } from "./customize-texts";
import type { Beside } from "@wirework/react";
import type { CustomizeSession } from "./edit-strip";
import {
  discardQuestion,
  KEEPS,
  newViewWords,
  saveWords,
  sayOutcome,
  useSaveGuard,
  type NewViewWords,
} from "./use-save-guard";
import { useTextGuard } from "./use-text-guard";
import { cellTitle as titleOfCell, TOAST, type CellTitle } from "./widget-words";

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

/** A question answered with "keep": `keep` at once, and `gone` when it has left the screen. The other answer goes on to something else. */
function whenKept(gone?: () => void, keep?: () => void): Pick<ModalFuncProps, "onCancel" | "afterClose"> {
  let kept = false;
  return {
    onCancel: () => {
      kept = true;
      keep?.();
    },
    afterClose: () => {
      if (kept) gone?.();
    },
  };
}

/**
 * The question asked before unsaved changes are lost — and, while there are any, the browser's own question before
 * the page is left or reloaded. `asText`: the edit shows the page's structure as text, so the question names no number
 * (see `counted`). `onKept` is called once the question is gone and everything stayed as it was.
 */
export function useDiscardGuard(
  toolbar: Pick<PageToolbarState, "editing" | "pendingChanges"> & Partial<Pick<PageToolbarState, "changedIn">>,
  texts: CustomizeTexts,
  asText = false,
  onKept?: () => void,
): DiscardGuard {
  const [modal, holder] = Modal.useModal();
  const { editing, pendingChanges, changedIn } = toolbar;
  const unsaved = editing ? pendingChanges : 0;

  useEffect(() => {
    if (unsaved === 0) return undefined;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [unsaved]);

  const ask = useCallback(
    (discard: () => void, keep?: () => void) => {
      if (unsaved === 0) {
        discard();
        return;
      }
      void modal.confirm({
        ...discardQuestion(asText ? undefined : unsaved, texts, changedIn),
        onOk: discard,
        ...whenKept(onKept, keep),
      });
    },
    [unsaved, asText, changedIn, modal, texts, onKept],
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
  /** The same for a button that goes away with what it does: the keyboard's focus goes on to another of the bar. */
  leaving: (action: () => void) => void;
  /**
   * Run an action that ends the edit only LATER (a dialog that replaces the page when submitted) — asking first,
   * and ending the edit when the person answers "Discard changes", so the answer is true at once.
   */
  endingEdit: (action: () => void) => void;
  /**
   * Run an action that KEEPS what was changed (a copy of the shown view takes it along) — asking first only when it
   * cannot: the page's structure as text has a problem, so the edit would end without it.
   */
  keepingEdit: (action: () => void) => void;
  /** Run an action that SAVES the edit before it goes on (a step up, in a host that keeps no edit over it) — asking first with changes unsaved. */
  savingEdit: (action: () => unknown) => void;
  /** Save, and say that it is saved and who sees it — or that it is not. */
  save: () => void;
  /** Undo and Redo, which hand the keyboard's focus to each other when there is no more of the one pressed. */
  undo: () => void;
  redo: () => void;
  /**
   * From the page's structure as text to the page, and then on to what the person wants there — asking first when
   * the text has a problem and is dropped, or takes away a widget whose settings are typed and not finished. From the
   * page itself: on at once.
   */
  leaveStructure: (then?: () => void) => void;
  /** Where a dialog that a button of the strip opens stands: at the button, and under all of the strip, however many lines it has. */
  underStrip: (button: HTMLElement) => Beside;
  /** Ask for the name of a copy of the shown view, offering one made from what the view is called on screen. */
  saveAs: () => void;
  /** What a new view, saved or imported, will mean for whom it is made. */
  newView: NewViewWords;
  /** Take what a step that writes at once answered — a view chosen, the page replaced —, and say it when it was refused. */
  settled: (outcome: unknown) => void;
  /** Delete the shown view, once the person has confirmed it — told, too, of the unsaved changes it ends. */
  confirmDelete: () => void;
  /** Give the page back as it was before the person changed it — asking first when anything of theirs goes with it. */
  confirmOriginal: () => void;
  /**
   * What a menu does with every entry chosen in it, given the id of its button: the keyboard comes back there once the
   * dialog or the question that the entry led to is gone.
   */
  chosenFrom: (buttonId: string) => NonNullable<MenuProps["onClick"]>;
  /** A dialog is gone from the screen: the keyboard goes back to the button it was opened from, unless it has a place. */
  dialogClosed: () => void;
  copy: (text: string) => void;
  /** A dropped or chosen file's text, handed to `take`; false keeps antd's upload from sending it anywhere. */
  readFile: (file: File, take: (text: string) => void) => false;
  /** The ids of where the keyboard goes: to the strip when an edit begins, back to Customize when it ends — or to the three dots, while that is locked —, to the arrow beside Customize after "Add a role…"; the arrow beside Save; Undo, Redo. */
  bannerId: string;
  /** Inside a widget: the line that says where one is, which has the keyboard on going in; and where it stands on the page. */
  wayId: string;
  wayStartId: string;
  editId: string;
  othersId: string;
  menuId: string;
  saveOthersId: string;
  undoId: string;
  redoId: string;
}

/** What takes the last change back and brings it again: the text's own, which knows what was typed, or the session's. */
export type EditHistory = Pick<PageStructureState, "undo" | "redo" | "canUndo" | "canRedo">;

/** Undo and Redo that never lose the keyboard: the one with nothing left to do is disabled, and hands on its focus. */
function useStepping(history: EditHistory | undefined) {
  const undoId = useId();
  const redoId = useId();
  /** The button pressed last, until its effect is on screen. */
  const pressed = useRef<{ own: string; other: string } | undefined>(undefined);
  const { undo: takeBack, redo: bringBack, canUndo, canRedo } = history ?? {};
  useEffect(() => {
    if (pressed.current === undefined) return;
    const { own, other } = pressed.current;
    pressed.current = undefined;
    const button = document.getElementById(own);
    if (button instanceof HTMLButtonElement && button.disabled) document.getElementById(other)?.focus();
  }, [canUndo, canRedo]);
  const undo = useCallback(() => {
    pressed.current = { own: undoId, other: redoId };
    takeBack?.();
  }, [takeBack, undoId, redoId]);
  const redo = useCallback(() => {
    pressed.current = { own: redoId, other: undoId };
    bringBack?.();
  }, [bringBack, undoId, redoId]);
  return { undo, redo, undoId, redoId };
}

/** The dialog a new widget is set up in. */
const NEW_WIDGET = '[role="dialog"][data-testid="widget-builder"]';

/**
 * Whether the focus went with its button — or is still in a question that was just answered, or on the entry of the menu
 * it came from. The dialog of a widget is none: there somebody is at work.
 */
function focusLost(): boolean {
  const focused = document.activeElement;
  return (
    focused === null || focused === document.body || focused.closest('[aria-modal="true"], [role="menuitem"]') !== null
  );
}

/** The focus to the first of these buttons that takes it: one that is there and not locked. */
function focusFirst(...ids: string[]): void {
  ids
    .map((id) => document.getElementById(id))
    .find((button) => button instanceof HTMLButtonElement && !button.disabled)
    ?.focus();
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
  history?: EditHistory,
  session?: Pick<CustomizeSession, "leaveCell" | "cells">,
  cellTitle: CellTitle = titleOfCell,
): CustomizeUi {
  const [toast, toastHolder] = message.useMessage();
  const [modal, modalHolder] = Modal.useModal();
  const editId = useId();
  const othersId = useId();
  const menuId = useId();
  const saveOthersId = useId();
  // What was opened from a menu cannot give the focus back to its entry, which is gone by then: the menu's button has it.
  const chosenIn = useRef(menuId);
  const chosenFrom = useCallback(
    (buttonId: string): NonNullable<MenuProps["onClick"]> =>
      ({ domEvent }) => {
        // The Enter that chooses an entry is that press alone: left alone it goes on to the button that the question it
        // opens puts the keyboard on — and answers it unread.
        domEvent.preventDefault();
        chosenIn.current = buttonId;
      },
    [],
  );
  const dialogClosed = useCallback(() => {
    if (focusLost()) focusFirst(chosenIn.current, menuId, editId);
  }, [menuId, editId]);
  const inText = structure?.open === true;
  const guard = useDiscardGuard(toolbar, texts, inText, dialogClosed);
  const saveGuard = useSaveGuard(toolbar, texts, inText);
  const stepping = useStepping(history);
  const { labels } = texts;

  // What succeeded is said once, when it happens — not again on a later render.
  const { target } = toolbar;
  const done = views?.done;
  const said = useRef(done?.seq ?? 0);
  const newView = newViewWords(toolbar, views, texts);
  // What else a new view changes is known while its dialog asks, and no more once the edit is over.
  const follows = useRef("");
  const making = views?.panel?.kind === "save-as" || views?.panel?.kind === "import";
  useEffect(() => {
    if (making) follows.current = newView.done;
  }, [making, newView.done]);
  useEffect(() => {
    if (done === undefined || done.seq === said.current) return;
    said.current = done.seq;
    // What is made, renamed, imported or deleted is the target's own — called what the list calls it.
    const role = roleOf(target);
    const view: PageViewChoice =
      role === undefined
        ? { kind: target === "user" ? "user" : "base", name: done.name }
        : { kind: "role", role, name: done.name };
    const words = filled(texts.done[done.kind], { name: viewTitle(view, texts) });
    const made = (done.kind === "save-as" || done.kind === "import") && follows.current !== "";
    void toast.success({ content: made ? `${words}. ${follows.current}` : words, className: TOAST });
  }, [done, target, toast, texts]);

  // The keyboard's place: Customize goes away when pressed and comes back when the edit ends — the focus goes to the
  // strip that replaced it, and back to Customize after Save or Discard, never to the page's top. Within an edit, "Text
  // editor" and "Visual editor" take each other's place: the focus stays with their banner. "Edit content" goes with the
  // page it was on: the focus goes to the line that says where one is now, Back the first after it, and the window shows
  // line and strip. Coming back, the page itself leads to the widget (useArrival, @wirework/react): the strip has the
  // focus until then, and nothing is scrolled to it. Who pressed Undo or Redo and was led elsewhere stays on the button.
  const bannerId = useId();
  const wayId = useId();
  const wayStartId = useId();
  const { editing } = toolbar;
  const mode = editing ? (inText ? "structure" : "page") : "view";
  const at = toolbar.crumbs.at(-1)?.at;
  const was = useRef({ mode, at });
  useEffect(() => {
    const { mode: wasMode, at: wasAt } = was.current;
    was.current = { mode, at };
    const inside = mode !== "view" && at !== undefined && (wasAt === undefined || at.startsWith(`${wasAt}/`));
    const banner = document.getElementById(bannerId);
    if (inside && banner?.contains(document.activeElement) !== true) {
      document.getElementById(wayId)?.focus({ preventScroll: true });
      document.getElementById(wayStartId)?.scrollIntoView({ block: "nearest" });
      return;
    }
    if (mode === wasMode && (at === wasAt || !focusLost())) return;
    if (mode === "view") document.getElementById(editId)?.focus();
    else banner?.focus({ preventScroll: at !== wasAt });
  }, [mode, at, bannerId, wayId, wayStartId, editId]);

  const { cancel } = toolbar;
  const { guarded } = guard;

  // "Back to the original" and "Show my page" go with what they did, and the focus with them: it goes on to Customize —
  // or, where that is locked, to the three dots.
  const keepPlace = useCallback(() => {
    if (focusLost()) focusFirst(editId, menuId);
  }, [editId, menuId]);
  const leaves = useRef(false);
  const leaving = useCallback(
    (action: () => void) =>
      guarded(() => {
        leaves.current = true;
        action();
      }),
    [guarded],
  );
  const customized = views?.customized;
  useEffect(() => {
    if (leaves.current) keepPlace();
    leaves.current = false;
  }, [customized, target, keepPlace]);

  const endingEdit = useCallback(
    (action: () => void) =>
      guarded(() => {
        if (editing) cancel();
        action();
      }),
    [guarded, editing, cancel],
  );

  const problem = structure?.problem;
  const goBack = structure?.goBack;
  const { unplaced } = toolbar;
  const leavingOut = useCallback(
    (action: () => void) => {
      if (!unplaced) return action();
      void modal.confirm({
        ...KEEPS,
        title: labels.unplacedTitle,
        content: labels.unplacedText,
        okText: labels.unplacedOk,
        cancelText: labels.keepEditing,
        onOk: action,
        ...whenKept(() => {
          // Back to what is being set up, for that is what it was about.
          if (focusLost()) document.querySelector<HTMLElement>(NEW_WIDGET)?.focus();
          dialogClosed();
        }),
      });
    },
    [unplaced, modal, labels, dialogClosed],
  );
  const underStrip = useCallback(
    (button: HTMLElement): Beside => {
      const { left, right, top, bottom } = button.getBoundingClientRect();
      const strip = document.getElementById(bannerId)?.getBoundingClientRect();
      return { left, right, top, bottom: Math.max(bottom, strip?.bottom ?? bottom) };
    },
    [bannerId],
  );
  const formLost = structure?.formLost;
  const { closingForm, leavingText } = useTextGuard({ modal, structure, cells: session?.cells, cellTitle, texts });
  const leaveCell = session?.leaveCell;
  const keepingEdit = useCallback(
    (action: () => void) => {
      if (problem !== undefined) return endingEdit(action);
      if (formLost !== undefined) return closingForm(() => leavingOut(action));
      // What is typed in a widget's form comes along; not finished, it comes first — on the page, where it stands.
      if (leaveCell?.() !== false) leavingOut(action);
      else if (inText) goBack?.();
    },
    [problem, endingEdit, formLost, closingForm, leaveCell, leavingOut, inText, goBack],
  );
  // A step to another layout that was not made — by the line above the strip, or by whatever else leads there — says why,
  // once. (A form that is not finished says it itself.)
  const { held, gone, goneTitle } = toolbar;
  const heldSaid = useRef(held);
  useEffect(() => {
    if (held === heldSaid.current) return;
    heldSaid.current = held;
    if (held?.because === "text") void toast.error({ content: labels.textHolds, className: TOAST });
    if (held?.because === "form-lost") closingForm(held.goOn);
    if (held?.because === "unplaced") leavingOut(held.goOn);
  }, [held, toast, labels, closingForm, leavingOut]);
  // The widget one was inside of is not on the page any more: one is led up, and told.
  const to = toolbar.crumbs.at(-1)?.label ?? "";
  const goneSaid = useRef(gone);
  useEffect(() => {
    if (gone === goneSaid.current) return;
    goneSaid.current = gone;
    if (goneTitle === undefined) return;
    void toast.info({ content: filled(labels.levelGone, { name: goneTitle, to }), className: TOAST });
  }, [gone, goneTitle, to, toast, labels]);

  const { guarded: savingFirst } = saveGuard;
  // A text the page cannot take cannot be saved: the question is whether to let it go, as the guard's own is where the
  // permission went.
  const savingEdit = useCallback(
    (action: () => unknown) => (problem === undefined ? closingForm(() => savingFirst(action)) : endingEdit(action)),
    [problem, closingForm, savingFirst, endingEdit],
  );
  const leaveStructure = useCallback(
    (then?: () => void) =>
      leavingText(() => {
        if (inText) goBack?.();
        then?.();
      }),
    [inText, goBack, leavingText],
  );

  const unsaved = toolbar.editing ? toolbar.pendingChanges : 0;
  const { save: commitEdit } = toolbar;
  const { saved } = saveWords(toolbar, texts);
  const latestSave = useRef(commitEdit);
  useEffect(() => {
    latestSave.current = commitEdit;
  }, [commitEdit]);
  const save = useCallback(
    () =>
      leavingOut(() =>
        closingForm(() => {
          const outcome = latestSave.current();
          if (unsaved > 0) sayOutcome(toast, outcome, saved, texts);
        }),
      ),
    [leavingOut, closingForm, unsaved, saved, texts, toast],
  );

  const name = views?.shown === undefined ? undefined : viewTitle(views.shown, texts);
  const openSaveAs = views?.openSaveAs;
  const setName = views?.setName;
  const taken = views?.views;
  const saveAs = useCallback(() => {
    if (openSaveAs === undefined || setName === undefined || name === undefined) return;
    openSaveAs();
    const names = (taken ?? []).map((view) => view.name);
    // A view's name has no dots (`templateNameProblem`); what the host calls one may ("2. Fassung").
    setName(freeTemplateName(filled(labels.copyName, { name }).replaceAll(".", ""), names));
  }, [openSaveAs, setName, taken, name, labels]);

  const { refused } = texts.problems;
  const settled = useCallback(
    (outcome: unknown) => {
      if (outcome === "refused") void toast.error({ content: refused, className: TOAST });
    },
    [toast, refused],
  );

  // A question may stand for a while: its answer acts on the page as it is by then — and on the view it named.
  const latest = useRef(views);
  useEffect(() => {
    latest.current = views;
  }, [views]);

  const asked = views?.canRemove === true ? views.shown?.name : undefined;
  const confirmDelete = useCallback(() => {
    if (asked === undefined || name === undefined) return;
    void modal.confirm({
      ...KEEPS,
      title: filled(labels.deleteTitle, { name }),
      content:
        unsaved === 0
          ? labels.deleteText
          : counted(inText ? undefined : unsaved, labels.deleteTextUnsaved, labels.deleteTextUnsavedMany),
      okText: labels.deleteOk,
      okButtonProps: { danger: true },
      cancelText: labels.keepIt,
      onOk: () => settled(latest.current?.remove(asked)),
      afterClose: keepPlace,
    });
  }, [asked, name, modal, labels, unsaved, inText, settled, keepPlace]);

  const confirmOriginal = useCallback(() => {
    if (customized === undefined) return;
    const { settings, unnamed, refused: unread } = customized;
    // What the question was made of changed while it stood — a version more, a setting, a page that is refused: more
    // could go than it said, so nothing does.
    const said = JSON.stringify(customized);
    const backToOriginal = () => {
      const now = latest.current;
      settled(JSON.stringify(now?.customized) === said ? now?.backToOriginal() : "refused");
    };
    // Only versions with a name, and they stay: another view is chosen, nothing is lost.
    if (unread === undefined && !settings && unnamed.length === 0) return leaving(backToOriginal);
    const elsewhere = unread?.here === false;
    void modal.confirm({
      ...KEEPS,
      title: elsewhere ? labels.deleteRefusedTitle : labels.originalTitle,
      content: originalTexts(customized, texts).map((sentence) => createElement("p", { key: sentence }, sentence)),
      okText: elsewhere ? labels.deleteRefused : labels.backToOriginal,
      okButtonProps: { danger: true },
      cancelText: elsewhere ? labels.keepIt : labels.originalKeep,
      onOk: backToOriginal,
      afterClose: keepPlace,
    });
  }, [customized, modal, labels, texts, leaving, settled, keepPlace]);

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
    guardHolder: createElement(Fragment, null, guard.holder, saveGuard.holder),
    guarded,
    leaving,
    endingEdit,
    keepingEdit,
    savingEdit,
    save,
    leaveStructure,
    underStrip,
    saveAs,
    newView,
    settled,
    confirmDelete,
    confirmOriginal,
    chosenFrom,
    dialogClosed,
    copy,
    readFile,
    bannerId,
    wayId,
    wayStartId,
    editId,
    othersId,
    menuId,
    saveOthersId,
    ...stepping,
  };
}
