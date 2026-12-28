/**
 * The logic of the OPEN LIST of a crumb that is a choice: what was typed to find an option, which option the keyboard
 * is at, and where the keyboard goes when the list is there. Its state lives as long as one opening does. The crumb
 * itself — open or not, the keyboard afterwards — is use-crumb-choice.ts.
 *
 * The keyboard stays in ONE element while the list is open — the search box, or the list itself where there is none —
 * and that element says which option it is at (`aria-activedescendant`), as a combobox does.
 */
import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent, type MouseEvent } from "react";
import type { InputRef } from "antd";
import type { Crumb, OfferedOption } from "@wirework/widget-contracts";
import { forTheBrowser } from "./use-breadcrumbs";
import type { CrumbChoiceView } from "./use-crumb-choice";

/** From this many options on there is a box to search them. */
const SEARCH_FROM = 8;

const plain = (text: string): string => text.toLocaleLowerCase();

/** The options that hold every word typed, in the label or the value. */
export function foundOptions(options: readonly OfferedOption[], query: string): readonly OfferedOption[] {
  const words = plain(query).split(/\s+/).filter(Boolean);
  if (words.length === 0) return options;
  return options.filter((option) => words.every((word) => plain(`${option.text} ${option.value}`).includes(word)));
}

export interface OptionGroup {
  /** The caption; undefined for the options that name none. */
  name: string | undefined;
  options: readonly OfferedOption[];
}

/** The options under their captions, a caption where its first option stands. */
export function groupedOptions(options: readonly OfferedOption[]): OptionGroup[] {
  const groups = new Map<string | undefined, OfferedOption[]>();
  for (const option of options) groups.set(option.group, [...(groups.get(option.group) ?? []), option]);
  return [...groups].map(([name, members]) => ({ name, options: members }));
}

/** What the open list is given of the crumb it hangs under. */
export type ChoiceOpening = Pick<CrumbChoiceView, "listId" | "opener" | "byFinger" | "leave" | "choose">;

export type ChoiceListView = ReturnType<typeof useChoiceList>;

export function useChoiceList(crumb: Crumb, { listId, opener, byFinger, leave, choose }: ChoiceOpening) {
  const [query, setQuery] = useState("");
  /** The option the keyboard is at, by its value. */
  const [at, setAt] = useState<string | undefined>(crumb.choice?.value);
  /** The keyboard or the pointer has been at an option: until then the chosen one is only shown as chosen. */
  const [moved, setMoved] = useState(false);
  const box = useRef<InputRef | null>(null);
  const list = useRef<HTMLDivElement | null>(null);
  const holdBox = useCallback((shown: InputRef | null) => {
    box.current = shown;
  }, []);
  const holdList = useCallback((shown: HTMLDivElement | null) => {
    list.current = shown;
  }, []);

  const options = crumb.choice?.options;
  const chosen = crumb.choice?.value ?? "";
  const offered = options?.length ?? 0;
  const searches = offered >= SEARCH_FROM;
  // The list may be another one while it is open: with no box to see it in, what was typed looks for nothing.
  const typed = searches ? query : "";
  // In the order they are SHOWN: under their captions — what the arrow keys walk through.
  const groups = useMemo(() => groupedOptions(foundOptions(options ?? [], typed)), [options, typed]);
  // An id is made of an option's place in the list: its value may be anything.
  const positions = useMemo(() => new Map(options?.map((option, index) => [option.value, index])), [options]);
  const usable = useMemo(() => groups.flatMap((group) => group.options).filter((option) => !option.disabled), [groups]);
  // The first one while the keyboard was nowhere, or where it was is not among what was found.
  const active = usable.find((option) => option.value === at) ?? usable[0];

  const moveTo = useCallback((value: string | undefined) => {
    setAt(value);
    setMoved(true);
  }, []);

  const onKeyDown = useCallback(
    (event: KeyboardEvent) => {
      const step = (by: number) => {
        const from = active === undefined ? -1 : usable.indexOf(active);
        moveTo(usable[(from + by + usable.length) % Math.max(1, usable.length)]?.value);
      };
      const typing = event.target instanceof HTMLInputElement;
      if (event.key === "ArrowDown") step(1);
      else if (event.key === "ArrowUp") step(-1);
      else if (event.key === "Home" && !typing) moveTo(usable[0]?.value);
      else if (event.key === "End" && !typing) moveTo(usable.at(-1)?.value);
      else if (event.key === "Enter" || (event.key === " " && !typing)) {
        // A key that ends a word being composed (Japanese, Chinese) picks nothing.
        if (event.nativeEvent.isComposing) return;
        if (active !== undefined) choose(active);
      } else if (event.key === "Escape") leave();
      else if (event.key === "Tab") {
        // From the crumb the browser itself goes on to what follows it.
        leave();
        event.stopPropagation();
        return;
      } else {
        // Without a box to type in, a letter goes to the next option that starts with it.
        if (typing || event.key.length !== 1 || event.metaKey || event.ctrlKey || event.altKey) return;
        const from = active === undefined ? 0 : usable.indexOf(active) + 1;
        const next = [...usable.slice(from), ...usable.slice(0, from)].find((option) =>
          plain(option.text).startsWith(plain(event.key)),
        );
        if (next !== undefined) moveTo(next.value);
      }
      event.preventDefault();
      // The dropdown around the list listens for Escape and Tab too, and would answer them a second time.
      event.stopPropagation();
    },
    [active, usable, choose, leave, moveTo],
  );

  const onOptionClick = useCallback(
    (option: OfferedOption, event: MouseEvent) => {
      // An option with an address is a real link: opened in another tab it is the browser's.
      if (option.href !== undefined && forTheBrowser(event)) return;
      event.preventDefault();
      choose(option);
    },
    [choose],
  );
  /**
   * The list is there: the keyboard goes to its search box — or to the list itself where there is none, and where a
   * finger opened it: a box in focus would bring up the keyboard of a phone over the options. While there is nothing in
   * the list the keyboard waits on the crumb. So again when the options arrive, or are others, while the list is open.
   */
  const filled = offered > 0;
  useEffect(() => {
    // Somewhere else by now: left where it is.
    if (![document.body, opener(), list.current].includes(document.activeElement as HTMLElement)) return;
    const inside = searches && !byFinger() ? (box.current ?? list.current) : list.current;
    (filled ? inside : opener())?.focus({ preventScroll: true });
  }, [filled, searches, opener, byFinger]);

  // The option the keyboard is at stays in view. Only the list scrolls, never the page behind it.
  const activeValue = active?.value;
  useEffect(() => {
    const shown = list.current;
    const line = shown?.querySelector<HTMLElement>('[data-active="true"]');
    if (activeValue === undefined || shown === null || line === null || line === undefined) return;
    const above = line.offsetTop - shown.scrollTop;
    if (above < 0) shown.scrollTop = line.offsetTop;
    else if (above + line.offsetHeight > shown.clientHeight) {
      shown.scrollTop = line.offsetTop + line.offsetHeight - shown.clientHeight;
    }
  }, [activeValue]);

  return {
    query: typed,
    search: setQuery,
    searches,
    groups,
    chosen,
    active: activeValue,
    moved,
    /** The ids that tie the crumb, the box and the options together for a screen reader. */
    listId,
    optionId: (value: string) => `${listId}-${positions.get(value)}`,
    holdBox,
    holdList,
    setAt: moveTo,
    onKeyDown,
    onOptionClick,
  };
}
