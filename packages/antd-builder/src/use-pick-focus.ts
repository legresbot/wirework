/**
 * The keyboard's place while a widget is added (doc/ADR/0026-customization-ux.md "Adding a widget"). After a pick the
 * catalog closes and the picked card goes with it, so the focus would fall to the top of the page. It goes to the
 * chosen widget's card instead — step 2, where the person's next move is. And the card itself takes it when it was
 * asked for: it stands under the button that brought it. While a placed widget is set up: back to it with the form.
 */
import { useCallback, useEffect, useEffectEvent, useLayoutEffect, useRef, useState, type FocusEvent } from "react";

export function usePickFocus(select: (type: string) => void) {
  const chosenRef = useRef<HTMLDivElement>(null);
  /** Counted, not a flag: the same widget picked again moves the focus again. */
  const [picks, setPicks] = useState(0);
  const pick = useCallback(
    (type: string) => {
      select(type);
      setPicks((count) => count + 1);
    },
    [select],
  );
  useEffect(() => {
    if (picks > 0) chosenRef.current?.focus();
  }, [picks]);
  return { chosenRef, pick };
}

/**
 * A form that opened from a button of the page gives the focus back to it when it goes with the focus inside — closed,
 * applied —, so the keyboard is at the widget it was about. Another place the person went to meanwhile keeps it.
 * `opener` is that button where the focus says it no longer: a list that closed as the form came.
 *
 * What it returns is the `onFocus` of the element the form is in, for React tells it of the focus in a dialog on the
 * body, too, which that element does not contain.
 */
export function useFocusBack(opener?: HTMLElement) {
  const inside = useRef<Element>(null);
  useLayoutEffect(() => {
    const from = opener ?? document.activeElement;
    return () => {
      if (from instanceof HTMLElement && inside.current === document.activeElement) from.focus();
    };
  }, [opener]);
  return useCallback((event: FocusEvent) => {
    inside.current = event.target;
  }, []);
}

/**
 * What is `asked` for takes the focus each time and comes into sight: the card that adds a widget, which opens its
 * catalog — unless a widget is chosen already —, or what an open form still needs.
 */
export function useAskedFocus<T extends HTMLElement = HTMLDivElement>(asked: object | undefined, browse?: () => void) {
  const ref = useRef<T>(null);
  const show = useEffectEvent(() => {
    browse?.();
    ref.current?.focus({ preventScroll: true });
    ref.current?.scrollIntoView({ block: "nearest" });
  });
  useEffect(() => {
    if (asked !== undefined) show();
  }, [asked]);
  return ref;
}
