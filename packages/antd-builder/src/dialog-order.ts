/**
 * Two widget dialogs may be open at once — a widget is added while another is set up. The one used last is in front, and
 * what is meant for no field of the page, an Escape, is for that one alone.
 */
import { useCallback, useLayoutEffect, useState, useSyncExternalStore } from "react";

/** Those that are open, the one used last at the end. */
let open: readonly symbol[] = [];
const watching = new Set<() => void>();
const now = (next: readonly symbol[]) => {
  open = next;
  for (const changed of watching) changed();
};
const watch = (changed: () => void) => {
  watching.add(changed);
  return () => void watching.delete(changed);
};

export function useInFront() {
  const [me] = useState(() => Symbol("dialog"));
  const isInFront = useSyncExternalStore(
    watch,
    () => open.at(-1) === me,
    () => true,
  );
  const toFront = useCallback(() => {
    if (open.at(-1) !== me) now([...open.filter((one) => one !== me), me]);
  }, [me]);
  useLayoutEffect(() => {
    toFront();
    return () => now(open.filter((one) => one !== me));
  }, [me, toFront]);
  return { isInFront, toFront };
}
