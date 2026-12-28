/**
 * The logic of a crumb that is a CHOICE: whether its list is open — and where the keyboard is afterwards: on the crumb
 * again, whether something was picked, Escape pressed or Tab. What goes on in the open list is use-choice-list.ts.
 */
import { useCallback, useEffect, useId, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import type { Crumb, OfferedOption } from "@wirework/widget-contracts";

/**
 * The crumb an option with an address was just picked at. Going there may open the page — and this line on it — anew:
 * the keyboard was on a button that is no more, and would start at the top of the page. So the line that comes in its
 * place takes it back, if it comes soon and nothing else has taken the keyboard.
 */
let picked: { key: string; at: number } | undefined;
const COMES_SOON = 5000;

export type CrumbChoiceView = ReturnType<typeof useCrumbChoice>;

export function useCrumbChoice(crumb: Crumb, onChoose: (option: OfferedOption) => void) {
  const id = useId();
  const [open, setOpen] = useState(false);
  /** Which opening this is: opened again while it still fades away, the list starts over all the same. */
  const [opening, setOpening] = useState(0);
  const button = useRef<HTMLButtonElement | null>(null);
  const finger = useRef(false);
  const holdButton = useCallback((shown: HTMLButtonElement | null) => {
    button.current = shown;
  }, []);
  const opener = useCallback(() => button.current, []);
  const byFinger = useCallback(() => finger.current, []);

  useEffect(() => {
    if (picked?.key !== crumb.key) return;
    const soon = Date.now() - picked.at < COMES_SOON;
    picked = undefined;
    if (soon && document.activeElement === document.body) button.current?.focus({ preventScroll: true });
  }, [crumb.key]);

  const change = useCallback((next: boolean) => {
    setOpen(next);
    if (next) setOpening((before) => before + 1);
  }, []);
  /** Close, with the keyboard back on the crumb. */
  const leave = useCallback(() => {
    button.current?.focus({ preventScroll: true });
    setOpen(false);
  }, []);
  const choose = useCallback(
    (option: OfferedOption) => {
      if (option.disabled) return;
      leave();
      if (option.href !== undefined) picked = { key: crumb.key, at: Date.now() };
      onChoose(option);
    },
    [leave, onChoose, crumb.key],
  );

  const onButtonKeyDown = useCallback(
    (event: KeyboardEvent) => {
      finger.current = false;
      if (open && event.key === "Tab") {
        // Nothing is in the list, so the keyboard is still here: the browser goes on from the crumb. The dropdown
        // around the list would take this Tab for itself.
        setOpen(false);
        event.stopPropagation();
        return;
      }
      if (open || (event.key !== "ArrowDown" && event.key !== "ArrowUp")) return;
      event.preventDefault();
      change(true);
    },
    [open, change],
  );
  const onPointerDown = useCallback((event: PointerEvent) => {
    finger.current = event.pointerType === "touch";
  }, []);

  return {
    open,
    opening,
    change,
    listId: `${id}-list`,
    holdButton,
    onButtonKeyDown,
    onPointerDown,
    // For the open list: the crumb it hangs under, whether a finger opened it, and how it is left.
    opener,
    byFinger,
    leave,
    choose,
  };
}
