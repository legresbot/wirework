/**
 * The keyboard's place while a widget is added (doc/ADR/0026-customization-ux.md "Adding a widget"). After a pick the
 * catalog closes and the picked card goes with it, so the focus would fall to the top of the page. It goes to the
 * chosen widget's card instead — step 2, where the person's next move is. And the card itself takes it when it was
 * asked for: it stands under the button that brought it.
 */
import { useCallback, useEffect, useEffectEvent, useRef, useState } from "react";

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
