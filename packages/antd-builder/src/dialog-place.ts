/**
 * WHERE THE WIDGET DIALOG STANDS, AND HOW LARGE IT IS (doc/ADR/0026-customization-ux.md "Adding a widget") — pure
 * arithmetic: beside what it is about, covering as little of it as the window allows, and never outside its room. The
 * size a person gave it is kept in the browser and read back as data: anybody may have written there.
 */
import { z } from "zod";
import type { Beside } from "@wirework/react";

export interface Size {
  width: number;
  height: number;
}
export interface Spot {
  left: number;
  top: number;
}

/** Between the dialog and what it stands beside, in pixels. */
export const APART = 12;
/** Under a button it is worth standing only where so much of it can be seen: its title, its foot, and a field between. */
const LEAST_UNDER = 240;

const between = (least: number, value: number, most: number): number => Math.max(least, Math.min(value, most));

/** The spot brought into the room: where the dialog is larger than that, its top left corner stays in sight. */
export const within = ({ left, top }: Spot, size: Size, room: Size): Spot => ({
  left: between(0, left, room.width - size.width),
  top: between(0, top, room.height - size.height),
});

const shared = (from: number, to: number, start: number, length: number): number =>
  Math.max(0, Math.min(to, start + length) - Math.max(from, start));

/** How much of what it is about the dialog would cover, in square pixels. */
const covered = (about: Beside, { left, top }: Spot, { width, height }: Size): number =>
  shared(about.left, about.right, left, width) * shared(about.top, about.bottom, top, height);

/**
 * Right of what it is about, left of it, below or above — the first of these that covers the least. All in the room's
 * own pixels. About nothing in particular, it stands in the middle, a little below the top.
 */
export function spotBeside(about: Beside | undefined, size: Size, room: Size): Spot {
  if (about === undefined) return within({ left: (room.width - size.width) / 2, top: room.height / 10 }, size, room);
  const spots = [
    { left: about.right + APART, top: about.top },
    { left: about.left - APART - size.width, top: about.top },
    { left: about.left, top: about.bottom + APART },
    { left: about.left, top: about.top - APART - size.height },
  ].map((spot) => within(spot, size, room));
  const least = Math.min(...spots.map((spot) => covered(about, spot, size)));
  return spots.find((spot) => covered(about, spot, size) === least) ?? { left: 0, top: 0 };
}

/** Under the button that opened it, as a menu is, and no higher than what is left there; undefined: too little is. */
export function spotUnder(button: Beside, size: Size, room: Size): Spot | undefined {
  const top = Math.max(0, button.bottom + APART);
  return room.height - top < LEAST_UNDER
    ? undefined
    : { left: within({ left: button.left, top }, size, room).left, top };
}

/**
 * How far a page is scrolled for a sheet that comes over its lower part, so that what is left of the window is from
 * `top` to `bottom`: until the place it is about stands there — or, where that is higher than what is left, its beginning.
 */
export const scrollFor = (about: Beside, left: { top: number; bottom: number }): number =>
  between(0, about.bottom + APART - left.bottom, Math.max(0, about.top - APART - left.top));

/* ---- its size ---- */

/** What it shows: the choice of a widget, what is asked first, or the steps with everything. */
export type DialogView = "choose" | "first" | "more";

/** What a person made of it: a width, and another while more options are open; and a height for each thing it shows. */
export type KeptSize = Partial<Record<"narrow" | "wide" | DialogView, number | undefined>>;

export const widthOf = (view: DialogView): "narrow" | "wide" => (view === "more" ? "wide" : "narrow");

/** How wide it is before anybody changed that. */
export const WIDTHS = { narrow: 400, wide: 660 } as const;
/** Smaller, nothing in it can be read. */
export const LEAST: Size = { width: 300, height: 220 };

/** A size asked for, brought between the least and what the room has. */
export const sized = ({ width, height }: Size, room: Size): Size => ({
  width: between(LEAST.width, Math.round(width), Math.max(LEAST.width, room.width)),
  height: between(LEAST.height, Math.round(height), Math.max(LEAST.height, room.height)),
});

/** A pull along one side is never quite straight: so little of the other is none. */
const SLIP = 8;

/** What is kept after its corner was pulled this far from this size: only the side that was pulled is the person's. */
export function pulled(kept: KeptSize, view: DialogView, from: Size, by: Size, room: Size): KeptSize {
  const { width, height } = sized({ width: from.width + by.width, height: from.height + by.height }, room);
  return {
    ...kept,
    ...(Math.abs(by.width) < SLIP ? {} : { [widthOf(view)]: width }),
    ...(Math.abs(by.height) < SLIP ? {} : { [view]: height }),
  };
}

const length = z.number().finite().positive().optional();
const keptSchema = z.object({ narrow: length, wide: length, choose: length, first: length, more: length });

/** Anything that is no size is no size. */
export function readSize(text: string | null): KeptSize {
  if (text === null) return {};
  try {
    return keptSchema.safeParse(JSON.parse(text)).data ?? {};
  } catch {
    return {};
  }
}

const KEY = "wirework:widget-dialog";

/** Nothing where there is no storage: a private window, blocked site data. */
export function loadSize(): KeptSize {
  try {
    return readSize(globalThis.localStorage.getItem(KEY));
  } catch {
    return {};
  }
}

export function saveSize(size: KeptSize): void {
  try {
    globalThis.localStorage.setItem(KEY, JSON.stringify(size));
  } catch {
    // Storage refused: it is as large as ever the next time.
  }
}
