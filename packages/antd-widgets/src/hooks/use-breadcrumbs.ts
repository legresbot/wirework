/**
 * ALL antd-breadcrumbs logic lives here (guidelines: render-only
 * components): the crumbs with their places filled, which one is where one
 * is, what a press or a pick says — and, in useCrumbFold, which crumbs are
 * folded while the line has no room for them.
 */
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type MouseEvent,
  type RefObject,
} from "react";
import type { Emit, ReadableStore } from "@wirework/schema";
import { usePort, useStorePath } from "@wirework/react";
import {
  breadcrumbsContract,
  crumbsOf,
  readOptions,
  valuesAfter,
  type BreadcrumbItem,
  type BreadcrumbValues,
  type Crumb,
  type OfferedOption,
} from "@wirework/widget-contracts";
import { foldedLine } from "../crumb-fold";
import type { BreadcrumbsEvents } from "../widgets/antd-breadcrumbs";

const NO_VALUES: BreadcrumbValues = {};

/** A click the browser should have for itself: a link opened in another tab or window. */
export const forTheBrowser = (event: Pick<MouseEvent, "metaKey" | "ctrlKey" | "shiftKey" | "altKey">): boolean =>
  event.metaKey || event.ctrlKey || event.shiftKey || event.altKey;

/** Why a choice has nothing to choose from. */
export type EmptyBecause = "loading" | "broken" | "nothing";

/** A place in the line: a crumb, or the button that stands for the crumbs folded there. */
export type LinePlace =
  | { kind: "crumb"; crumb: Crumb; current: boolean; folded: boolean }
  | { kind: "fold"; key: string; crumbs: readonly Crumb[] };

export function useBreadcrumbs(
  store: ReadableStore,
  emit: Emit<BreadcrumbsEvents>,
  paths: { values?: string | undefined; options?: string | undefined; items?: string | undefined },
  settings: { items: readonly BreadcrumbItem[]; placeholder: string },
) {
  const ports = breadcrumbsContract.io.inputs;
  // Validated by the contract's ports: a malformed value shows the default, never a crash.
  const values = usePort(store, paths.values, ports.values) ?? NO_VALUES;
  // Read option by option, not by the port: a list wrong at one place would else be as one that never comes.
  const list = useStorePath<unknown>(store, paths.options);
  const { options: offered, problems } = useMemo(() => readOptions(list), [list]);
  // Once per message, not once per refresh of the list (as use-table-cell.ts: nobody else is there to tell).
  const warned = useRef(new Set<string>());
  useEffect(() => {
    for (const { crumb, text } of problems) {
      const message = `breadcrumbs: "${paths.options}"${crumb === undefined ? "" : `, crumb "${crumb}"`}: ${text}`;
      if (warned.current.has(message)) continue;
      warned.current.add(message);
      // eslint-disable-next-line no-console -- what a store holds has no boot-time report to land in
      console.warn(message);
    }
  }, [problems, paths.options]);
  const items = usePort(store, paths.items, ports.items) ?? settings.items;
  const { placeholder } = settings;
  const crumbs = useMemo(() => crumbsOf(items, values, offered, placeholder), [items, values, offered, placeholder]);

  // Where one is: the last crumb — but a choice nothing was chosen at yet is only an offer to go further.
  const current = crumbs.filter((crumb) => crumb.choice?.value !== "").at(-1)?.key;
  const line = useRef<HTMLElement | null>(null);
  const holdLine = useCallback((shown: { nativeElement: HTMLElement } | null) => {
    line.current = shown?.nativeElement ?? null;
  }, []);
  const { folded, tight } = useCrumbFold(line, crumbs, current);
  const places = useMemo(() => placesOf(crumbs, folded, current), [crumbs, folded, current]);

  /** A crumb's link was pressed: the page is told — unless the browser answers it, by opening another tab. */
  const follow = useCallback(
    (crumb: Crumb, event?: MouseEvent) => {
      if (crumb.href === undefined || (event !== undefined && forTheBrowser(event))) return;
      event?.preventDefault();
      emit("selected", { key: crumb.key, href: crumb.href });
    },
    [emit],
  );

  /** The folded crumb followed last, until it is in the line. */
  const followed = useRef<string | undefined>(undefined);
  const followFolded = useCallback(
    (crumb: Crumb) => {
      followed.current = crumb.key;
      follow(crumb);
    },
    [follow],
  );
  // Where one goes behind the button often leaves nothing to fold. The button the keyboard was on is gone then, and
  // the keyboard goes to the crumb that was followed — unless something else has it by now.
  useLayoutEffect(() => {
    const { current: key } = followed;
    if (key === undefined || places.some((place) => place.kind === "crumb" && place.crumb.key === key && place.folded))
      return;
    followed.current = undefined;
    if (document.activeElement !== document.body) return;
    const shown = line.current?.querySelector<HTMLElement>(`[data-crumb="${CSS.escape(key)}"] :is(a, button)`);
    shown?.focus({ preventScroll: true });
  }, [places]);

  const choose = useCallback(
    (crumb: Crumb, option: OfferedOption) => {
      if (option.disabled) return;
      if (option.href !== undefined) emit("selected", { key: crumb.key, href: option.href, value: option.value });
      else
        emit("chosen", {
          key: crumb.key,
          value: option.value,
          values: valuesAfter(items, crumb.key, option.value, values),
        });
    },
    [emit, items, values],
  );

  /** What a choice with no options says: its list is on its way, it was no good, or there is nothing. */
  const emptyBecause = useCallback(
    (crumb: Crumb): EmptyBecause => {
      if (crumb.choice?.options === undefined) return paths.options === undefined ? "nothing" : "loading";
      return problems.some((problem) => problem.crumb === undefined || problem.crumb === crumb.key)
        ? "broken"
        : "nothing";
    },
    [paths.options, problems],
  );

  return { holdLine, tight, places, follow, followFolded, choose, emptyBecause };
}

/** The crumbs in order, with one button before each run of folded ones. */
function placesOf(crumbs: readonly Crumb[], folded: ReadonlySet<string>, current: string | undefined): LinePlace[] {
  const places: LinePlace[] = [];
  let run: Crumb[] | undefined;
  for (const crumb of crumbs) {
    const isFolded = folded.has(crumb.key);
    if (!isFolded) run = undefined;
    else if (run === undefined) {
      run = [crumb];
      places.push({ kind: "fold", key: `fold:${crumb.key}`, crumbs: run });
    } else run.push(crumb);
    places.push({ kind: "crumb", crumb, current: crumb.key === current, folded: isFolded });
  }
  return places;
}

/** The room the button of a folded run takes, px — as styles.css has it. */
const FOLD_WIDTH = 16;
/** A crumb that stays asks for no more room than this before others are folded for it: a longer text is cut. */
const STAYS_WIDTH = 240;
/** What is left of the last crumb before a choice is cut too — its least width in styles.css. */
const LAST_WIDTH = 80;

/**
 * Everything here is measured as it is laid out, never as it is drawn (getBoundingClientRect): a preview draws the line
 * smaller, and drawn widths counted against the laid out room fold and unfold it without end.
 */
const laidOutWidth = (element: Element): number => parseFloat(getComputedStyle(element).width) || 0;

/** How wide a crumb is with its whole text: a cut one lacks what its text has more than it shows. */
function wholeWidth(place: Element): number {
  const text = place.querySelector("[data-crumb-text]");
  const cut = text === null ? 0 : text.scrollWidth - text.clientWidth;
  return laidOutWidth(place) + Math.max(0, cut);
}

/** A separator with its margins, as the theme has it. */
function separatorWidth(list: Element): number {
  const between = [...list.children].find((child) => child.ariaHidden === "true" && child.clientWidth > 0);
  if (between === undefined) return 0;
  const { marginInlineStart, marginInlineEnd } = getComputedStyle(between);
  return laidOutWidth(between) + parseFloat(marginInlineStart) + parseFloat(marginInlineEnd);
}

/**
 * Which crumbs have no room, by key. Every crumb stays in the document, a
 * folded one out of sight and out of the flow (styles.css), so all of them
 * can be measured at any time — when the line gets narrower or wider, when
 * the crumbs change, when a font arrives.
 */
function useCrumbFold(
  line: RefObject<HTMLElement | null>,
  crumbs: readonly Crumb[],
  current: string | undefined,
): { folded: ReadonlySet<string>; tight: boolean } {
  const [folded, setFolded] = useState<ReadonlySet<string>>(new Set());
  const [tight, setTight] = useState(false);

  useLayoutEffect(() => {
    const list = line.current?.querySelector("ol");
    if (list === null || list === undefined) return undefined;
    const measure = () => {
      const sizes = crumbs.map((crumb) => {
        const place = list.querySelector(`[data-crumb="${CSS.escape(crumb.key)}"]`)?.closest("li");
        const stays = crumb.choice !== undefined || crumb.key === current;
        const whole = place === null || place === undefined ? 0 : wholeWidth(place);
        const width = stays ? Math.min(whole, STAYS_WIDTH) : whole;
        return { width, stays, least: crumb.key === current ? Math.min(width, LAST_WIDTH) : width };
      });
      const next = foldedLine(sizes, { room: list.clientWidth, separator: separatorWidth(list), fold: FOLD_WIDTH });
      const keys = next.folded.flatMap((index) => crumbs[index]?.key ?? []);
      setFolded((before) =>
        before.size === keys.length && keys.every((key) => before.has(key)) ? before : new Set(keys),
      );
      setTight(next.tight);
    };
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(list);
    for (const place of list.children) watch.observe(place);
    return () => watch.disconnect();
  }, [line, crumbs, current]);

  return { folded, tight };
}
