/**
 * ALL the logic of the dialog a widget is added and set up in, besides its frame (use-dialog-frame.ts): the keyboard's
 * place in it, Enter and Escape, and the question before what was typed is lost. It is no modal: the page behind it is
 * seen and used while it is open, so the keyboard may leave it. What is pressed INSIDE it is its own — and an Escape on
 * the page, where nothing else has one.
 */
import { useCallback, useContext, useEffect, useEffectEvent, type FocusEvent, type KeyboardEvent } from "react";
import { Modal } from "antd";
import { useInFront } from "./dialog-order";
import { PageUnseen } from "./page-unseen";
import { useDialogFrame, type DialogFrameInput } from "./use-dialog-frame";
import { useFocusBack } from "./use-pick-focus";
import { KEEPS } from "./use-save-guard";

/** What takes the keyboard first when the dialog comes, or something else comes into it. */
const FIELDS = 'input:not([disabled]), textarea:not([disabled]), [role="combobox"]:not([disabled])';
const PRIMARY = ".ww-widget-dialog-foot .ant-btn-primary:not([disabled])";

/** A text or a number typed in one line: Enter there is "done" — in a list to pick from it picks. */
const isPlainField = (target: EventTarget): boolean =>
  target instanceof HTMLInputElement &&
  ["text", "number", "search"].includes(target.type) &&
  target.getAttribute("role") !== "combobox";

/** Where an Enter is a new line, and one that is held is many of them. */
const isManyLines = (target: EventTarget | null): boolean =>
  target instanceof HTMLTextAreaElement || (target instanceof HTMLElement && target.isContentEditable);

/**
 * One press of Enter is one step. Held a little long, a key says itself again and again — and by then the keyboard is in
 * what that step brought: the form of the widget just chosen, where Enter adds it; the field one goes on in after a
 * question; the button that opened the dialog, where it opens again. So while a dialog is there, and after it until the
 * key is let go, what an Enter repeats is nobody's.
 */
function useOneStepAPress() {
  useEffect(() => {
    const listening = new AbortController();
    const options = { capture: true, signal: listening.signal };
    let isLeft = false;
    window.addEventListener(
      "keydown",
      (event) => {
        if (!event.repeat) {
          if (isLeft) listening.abort();
        } else if (event.key === "Enter" && !isManyLines(event.target)) {
          event.preventDefault();
          event.stopImmediatePropagation();
        }
      },
      options,
    );
    window.addEventListener("keyup", () => (isLeft ? listening.abort() : undefined), options);
    return () => {
      isLeft = true;
    };
  }, []);
}

/** What answers an Escape itself: a field, a list or a menu that is open, another dialog. */
const ANSWERS =
  'input, textarea, select, [contenteditable="true"], [role="combobox"], [role="menu"], [role="listbox"], [role="dialog"], [aria-expanded="true"], .ant-dropdown-open';
/** A question holds the whole window, also while the keyboard is not in it. One that was answered may still be there, unseen. */
const isAsking = (): boolean =>
  [...document.querySelectorAll('[aria-modal="true"]')].some(
    // Where nothing says what is seen (jsdom), it is taken for one that is.
    (question) => !("checkVisibility" in question) || question.checkVisibility(),
  );
const isAnswered = (): boolean => isAsking() || document.activeElement?.closest(ANSWERS) != null;

export interface CloseQuestion {
  title: string;
  content: string;
  close: string;
  stay: string;
}

/** With another `content`, or `asked` for something else, the keyboard goes to its first field. */
export interface WidgetDialogInput extends DialogFrameInput {
  opener?: HTMLElement | undefined;
  /** Something was typed that closing would lose: it is asked about first. */
  touched: boolean;
  question: CloseQuestion;
  onClose: () => void;
  /** Enter in a plain field: what the button at the foot does. */
  onEnter?: (() => void) | undefined;
}

export function useWidgetDialog({ opener, touched, question, onClose, onEnter, ...shown }: WidgetDialogInput) {
  const { asked, content } = shown;
  const frame = useDialogFrame(shown);
  const noteFocus = useFocusBack(opener);
  const { isInFront, toFront } = useInFront();
  useOneStepAPress();
  const isUnseen = useContext(PageUnseen);
  const [modal, questionHolder] = Modal.useModal();

  /** The keyboard goes to the first field — under a finger to the dialog itself: its keyboard would cover the sheet. */
  const enter = useEffectEvent(() => {
    const dialog = frame.dialogRef.current;
    const field = dialog?.querySelector<HTMLElement>(`.ww-widget-dialog-body :is(${FIELDS})`);
    const first = frame.isSheet ? undefined : (field ?? dialog?.querySelector<HTMLElement>(PRIMARY));
    (first ?? dialog)?.focus({ preventScroll: true });
  });
  useEffect(() => enter(), [asked, content]);

  const close = useCallback(() => {
    if (!touched) {
      onClose();
      return;
    }
    let isLeft = false;
    void modal.confirm({
      ...KEEPS,
      title: question.title,
      content: question.content,
      okText: question.close,
      cancelText: question.stay,
      // Without a way out of its own: the answer is acted on at once.
      transitionName: "",
      maskTransitionName: "",
      onOk: () => {
        isLeft = true;
      },
      // The question holds the keyboard until it is gone, and gives it back to the dialog: only then can that hand it on.
      afterClose: () => {
        if (isLeft) onClose();
      },
    });
  }, [touched, question, modal, onClose]);

  const onKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    // A list that is open in the dialog takes its own Escape and Enter; and so does a word that is being composed.
    if (event.defaultPrevented || event.nativeEvent.isComposing) return;
    if (event.key === "Escape") {
      event.stopPropagation();
      close();
    } else if (event.key === "Enter" && onEnter !== undefined && isPlainField(event.target)) {
      event.preventDefault();
      onEnter();
    }
  };

  const onFocus = (event: FocusEvent<HTMLElement>) => {
    noteFocus(event);
    toFront();
  };

  const onPageEscape = useEffectEvent((event: globalThis.KeyboardEvent) => {
    if (event.defaultPrevented || event.isComposing || isUnseen || !isInFront) return;
    event.preventDefault();
    close();
  });
  useEffect(() => {
    const listening = new AbortController();
    const { signal } = listening;
    let isForUs = false;
    // Whose it is, is asked before anybody has heard it: a question or a list it closes is gone afterwards.
    window.addEventListener("keydown", ({ key }) => void (isForUs = key === "Escape" && !isAnswered()), {
      signal,
      capture: true,
    });
    window.addEventListener("keydown", (event) => (isForUs ? onPageEscape(event) : undefined), { signal });
    return () => listening.abort();
  }, []);

  return { ...frame, isUnseen, isInFront, toFront, onFocus, close, onKeyDown, questionHolder };
}

export type WidgetDialogState = ReturnType<typeof useWidgetDialog>;
