/**
 * ALL the logic of the dialog's FRAME: where it stands, how it is dragged by its title and pulled at its corner — by the
 * pointer, a finger or the arrow keys —, and the size it keeps. It stands in a room of its own, which the stylesheet
 * leaves between the host's bar at the top of the window and its edges, so it can never be under either. On a narrow
 * window it is a sheet at the bottom: then it is where the stylesheet has it, and the page is brought above it instead.
 */
import {
  useEffectEvent,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type CSSProperties,
  type KeyboardEvent,
  type PointerEvent,
} from "react";
import type { Beside } from "@wirework/react";
import {
  loadSize,
  pulled,
  saveSize,
  scrollFor,
  spotBeside,
  spotUnder,
  widthOf,
  within,
  WIDTHS,
  type DialogView,
  type KeptSize,
  type Size,
  type Spot,
} from "./dialog-place";

/** The same width as in the stylesheet: up to here it is a sheet. */
const NARROW_WINDOW = "(max-width: 37.5rem)";
const onWindow = (changed: () => void) => {
  const query = window.matchMedia(NARROW_WINDOW);
  query.addEventListener("change", changed);
  return () => query.removeEventListener("change", changed);
};
const isNarrowWindow = () => window.matchMedia(NARROW_WINDOW).matches;

/** One press of an arrow key on the corner, in pixels. */
const STEP = 16;
const ARROWS: ReadonlyMap<string, Size> = new Map([
  ["ArrowRight", { width: STEP, height: 0 }],
  ["ArrowLeft", { width: -STEP, height: 0 }],
  ["ArrowDown", { width: 0, height: STEP }],
  ["ArrowUp", { width: 0, height: -STEP }],
]);

const sizeOf = (element: HTMLElement): Size => ({ width: element.offsetWidth, height: element.offsetHeight });

/** Under a button it is held to what is left below it (`style`): how large it is without that. */
function ownSizeOf(element: HTMLElement): Size {
  const held = element.style.maxHeight;
  element.style.maxHeight = "";
  const size = sizeOf(element);
  element.style.maxHeight = held;
  return size;
}

/** The same place, in the room's own pixels. */
const inRoom = (about: Beside, room: DOMRect): Beside => ({
  left: about.left - room.left,
  right: about.right - room.left,
  top: about.top - room.top,
  bottom: about.bottom - room.top,
});

export interface DialogFrameInput {
  /** What the dialog is about, in the window; it is read when the dialog opens and when it grows. */
  about: () => Beside | undefined;
  /** What it was opened for: for another thing it finds its place anew, wherever it was dragged. */
  asked?: unknown;
  /** It is about no place: it stands under the button that opened it. */
  under?: boolean;
  view: DialogView;
  /** What stands in it: another one may be of quite another height, and then it finds its place anew. */
  content: string;
}

export function useDialogFrame({ about, asked, under = false, view, content }: DialogFrameInput) {
  const roomRef = useRef<HTMLDivElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const isSheet = useSyncExternalStore(onWindow, isNarrowWindow, () => false);
  const [kept, setKept] = useState<KeptSize>(loadSize);
  const [spot, setSpot] = useState<Spot>({ left: 0, top: 0 });
  /**
   * No higher than this: under a button what is left below it, and so while a widget is chosen, for that list gets longer
   * and shorter with every letter — and, held to that, as high when it is dragged away.
   */
  const [most, setMost] = useState<string | undefined>(undefined);
  /** Dragged somewhere, it stays there — for as long as it is about the same. */
  const moved = useRef(false);
  const opened = useRef(asked);
  const whereAbout = useEffectEvent(about);

  const side = widthOf(view);
  const width = kept[side] ?? WIDTHS[side];

  useLayoutEffect(() => {
    if (opened.current !== asked) moved.current = false;
    opened.current = asked;
    if (roomRef.current === null || dialogRef.current === null || isSheet) return undefined;
    const [bounds, box] = [roomRef.current, dialogRef.current];
    const [beside, ground] = [whereAbout(), bounds.getBoundingClientRect()];
    const place = beside && inRoom(beside, ground);
    const own = ownSizeOf(box);
    const first = spotBeside(place, own, sizeOf(bounds));
    /** Where it stays however high it gets; undefined: it is moved into its room when it grows. */
    const fixed = (size: Size, room: Size): Spot | undefined => {
      if (moved.current) return undefined;
      const below = under && place !== undefined ? spotUnder(place, size, room) : undefined;
      return below ?? (view === "choose" ? within(first, own, room) : undefined);
    };
    const settle = () => {
      const [size, room] = [sizeOf(box), sizeOf(bounds)];
      const stays = fixed(size, room);
      if (!moved.current) setMost(stays && `calc(100% - ${stays.top}px)`);
      setSpot((now) => stays ?? within(now, size, room));
    };
    if (moved.current) setMost(undefined);
    else setSpot(first);
    settle();
    // The window made smaller, or a field that came: it is brought back into the room, and otherwise left where it is.
    const watch = new ResizeObserver(settle);
    watch.observe(bounds);
    watch.observe(box);
    return () => watch.disconnect();
  }, [asked, isSheet, under, side, view, content]);

  // The sheet comes over the lower part of the page: what it is about is brought above it, once.
  const shown = useRef<unknown>(undefined);
  useLayoutEffect(() => {
    const beside = isSheet && !under && shown.current !== asked ? whereAbout() : undefined;
    if (beside === undefined || dialogRef.current === null || roomRef.current === null) return;
    shown.current = asked;
    // What stays at the window's top, as the stylesheet knows it.
    const top = Number.parseFloat(getComputedStyle(roomRef.current).scrollMarginTop) || 0;
    window.scrollBy({ top: scrollFor(beside, { top, bottom: window.innerHeight - dialogRef.current.offsetHeight }) });
  }, [asked, isSheet, under]);

  /** A drag that goes on until the pointer is let go: `along` gets how far it went. */
  const dragged = (event: PointerEvent<HTMLElement>, along: (by: Spot) => void, done?: () => void) => {
    if (event.button !== 0 || isSheet) return;
    event.preventDefault();
    const { pointerId, clientX, clientY } = event;
    const held: HTMLElement = event.currentTarget;
    held.setPointerCapture?.(pointerId);
    const listening = new AbortController();
    const { signal } = listening;
    const end = () => {
      listening.abort();
      done?.();
    };
    held.addEventListener(
      "pointermove",
      (move) => along({ left: move.clientX - clientX, top: move.clientY - clientY }),
      { signal },
    );
    held.addEventListener("pointerup", end, { signal });
    held.addEventListener("pointercancel", end, { signal });
  };

  const onTitlePress = (event: PointerEvent<HTMLElement>) => {
    // Its buttons are pressed, not dragged.
    if (event.target instanceof Element && event.target.closest("button") !== null) return;
    const from = spot;
    const box = dialogRef.current;
    const isHeld = box !== null && ownSizeOf(box).height > box.offsetHeight;
    const height = isHeld ? `min(100%, ${box.offsetHeight}px)` : undefined;
    dragged(event, (by) => {
      if (roomRef.current === null || dialogRef.current === null) return;
      moved.current = true;
      setMost((held) => held && height);
      setSpot(
        within(
          { left: from.left + by.left, top: from.top + by.top },
          sizeOf(dialogRef.current),
          sizeOf(roomRef.current),
        ),
      );
    });
  };

  /** A height of the person's own is more than what it was held to. */
  const pull = (next: KeptSize) => {
    if (moved.current && next[view] !== kept[view]) setMost(undefined);
    setKept(next);
  };
  const onCornerPress = (event: PointerEvent<HTMLElement>) => {
    if (dialogRef.current === null || roomRef.current === null) return;
    const [from, room] = [sizeOf(dialogRef.current), sizeOf(roomRef.current)];
    let last: KeptSize | undefined;
    dragged(
      event,
      (by) => {
        last = pulled(kept, view, from, { width: by.left, height: by.top }, room);
        pull(last);
      },
      () => {
        if (last !== undefined) saveSize(last);
      },
    );
  };
  const onCornerKey = (event: KeyboardEvent<HTMLElement>) => {
    const by = ARROWS.get(event.key);
    if (by === undefined || dialogRef.current === null || roomRef.current === null) return;
    event.preventDefault();
    const next = pulled(kept, view, sizeOf(dialogRef.current), by, sizeOf(roomRef.current));
    pull(next);
    saveSize(next);
  };
  /** As large as what is in it again. */
  const onCornerReset = () => {
    if (moved.current) setMost(undefined);
    setKept({});
    saveSize({});
  };

  // Where it stands and how large it is are only known while it is there.
  const style: CSSProperties | undefined = isSheet
    ? undefined
    : { ...spot, width, height: kept[view], maxHeight: most };
  return {
    roomRef,
    dialogRef,
    isSheet,
    style,
    onTitlePress,
    corner: { onPointerDown: onCornerPress, onKeyDown: onCornerKey, onDoubleClick: onCornerReset },
  };
}
