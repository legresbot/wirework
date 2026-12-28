/** What a CLICK came from: a mouse, a finger or a key. */
import { useCallback, useEffect, useRef, type MouseEvent } from "react";

/** A key's click counts no press. */
export const isKey = ({ detail }: MouseEvent<HTMLElement>): boolean => detail === 0;

export type IsFinger = (event: MouseEvent<HTMLElement>) => boolean;

/** Not every browser says of a click which pointer made it, so the press before it is remembered. */
export function usePress(): IsFinger {
  const last = useRef("");
  useEffect(() => {
    const remember = ({ pointerType }: PointerEvent) => void (last.current = pointerType);
    window.addEventListener("pointerdown", remember, { capture: true });
    return () => window.removeEventListener("pointerdown", remember, { capture: true });
  }, []);
  return useCallback((event) => !isKey(event) && last.current === "touch", []);
}
