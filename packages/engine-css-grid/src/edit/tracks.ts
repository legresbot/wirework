/**
 * A track's SIZE, pure: what it is called in plain words, and the same length in another unit, so that choosing a unit
 * never changes what one sees.
 */
import { TRACK_KEYWORDS } from "../schema";

/** A size as a menu shows it: a number and a unit, or a keyword — undefined for a function it does not edit. */
export function trackParts(size: string): { number: string; unit: string } | { keyword: string } | undefined {
  const trimmed = size.trim();
  if ((TRACK_KEYWORDS as readonly string[]).includes(trimmed)) return { keyword: trimmed };
  const match = /^(\d+(?:\.\d+)?)(fr|px|rem|%)$/.exec(trimmed);
  return match === null || match[1] === undefined || match[2] === undefined
    ? undefined
    : { number: match[1], unit: match[2] };
}

/** What kind of size it is, for whoever does not read CSS. */
export type SizeKind = "flexible" | "fixed" | "content" | "least" | "written";

/** `minmax(120px, auto)`: at least so high, more where the content needs it — what pulling the line below such a row writes. */
const AT_LEAST = /^minmax\(\s*(\d+(?:\.\d+)?)px\s*,\s*auto\s*\)$/;

export const atLeast = (px: number): string => `minmax(${px}px, auto)`;
export const leastOf = (size: string): number | undefined => {
  const match = AT_LEAST.exec(size.trim());
  return match === null ? undefined : Number(match[1]);
};

export function kindOf(size: string): SizeKind {
  if (leastOf(size) !== undefined) return "least";
  const parts = trackParts(size);
  if (parts === undefined) return "written";
  if ("keyword" in parts) return "content";
  return parts.unit === "fr" ? "flexible" : "fixed";
}

/** What a number of a size may be: finer is seen by nobody, and no page is larger. */
export const FINEST = 0.01;
export const MOST = 10_000;

/** A number as one writes it: no more digits than it needs. */
export const short = (value: number, digits = 2): string => String(Number(value.toFixed(digits)));

/** What one rem and 100 % are, in pixels. */
export interface Units {
  rem: number;
  whole: number;
}

/** The share of a flexible size — the 2 of `2fr` —, undefined for any other. */
export const shareOf = (size: string): number | undefined => {
  const parts = trackParts(size);
  return parts !== undefined && "unit" in parts && parts.unit === "fr" ? Number(parts.number) : undefined;
};

/** The share in any size that has one, also in what the text editor wrote — the 2 of `minmax(0, 2fr)` —, else 0. */
const shareIn = (size: string): number => Number(/(\d+(?:\.\d+)?)fr\b/.exec(size)?.[1] ?? 0);

/** All the shares of a grid's columns or rows together: what one's share is a part of. */
export const sharesOf = (sizes: readonly string[]): number =>
  sizes.reduce((sum, size) => sum + (shareOf(size) ?? 0), 0);

/**
 * The share that keeps a track as large as it is beside the flexible ones there are, in quarters; 1 where it is the only
 * one. A row's is never less than 1: it would be lower than its own content.
 */
export function shareLike(sizes: readonly string[], pixels: readonly number[], index: number, least = 0.25): string {
  const other = sizes.findIndex((size, at) => at !== index && (shareOf(size) ?? 0) > 0 && (pixels[at] ?? 0) > 0);
  const own = pixels[index];
  if (other < 0 || own === undefined) return "1fr";
  const one = (pixels[other] ?? 0) / (shareOf(sizes[other] ?? "") ?? 1);
  return `${short(Math.max(least, Math.round((own / one) * 4) / 4))}fr`;
}

/** What a share MEANS among the others: of how many it is one, and how it compares where the others are all the same. */
export interface Share {
  own: number;
  sum: number;
  /** The other flexible rows or columns. */
  others: number[];
  /** So many times as large as each of the others; undefined where they differ among themselves. */
  times: number | undefined;
}

export function shareAmong(sizes: readonly string[], index: number): Share | undefined {
  const own = shareOf(sizes[index] ?? "");
  if (own === undefined) return undefined;
  const others = sizes.flatMap((size, at) => (at !== index && shareOf(size) !== undefined ? [at] : []));
  const [one] = others.map((at) => shareOf(sizes[at] ?? "") ?? 0);
  const alike = one !== undefined && one > 0 && others.every((at) => shareOf(sizes[at] ?? "") === one);
  return { own, sum: sharesOf(sizes), others, times: alike ? own / one : undefined };
}

/* ---- a line between two columns, or below a row, pulled ---- */

/** No column gets narrower than this by a pull. */
const NARROWEST = 24;
const PARTS = 12;
const ROW_STEP = 8;

const clamp = (value: number, least: number, most: number): number => Math.max(least, Math.min(value, most));

/**
 * Whether a new length does what the hand asks for: it is nearer to that than the length there `was`, and a pixel or more
 * is another. So a pull never goes against its direction, and back at its start it changes nothing.
 */
const follows = (length: number, was: number, wanted: number): boolean =>
  Math.abs(length - was) >= 1 && Math.abs(length - wanted) < Math.abs(was - wanted);

/** Shares written with the smallest whole numbers that say the same: 0.67, 1.33 and 1 are 2, 4 and 3. */
function smallest(shares: readonly number[]): number[] {
  const divisor = (a: number, b: number): number => (b === 0 ? a : divisor(b, a % b));
  for (let times = 1; times <= 120; times += 1) {
    const whole = shares.map((share) => share * times);
    if (whole.some((share) => Math.abs(share - Math.round(share)) > 1e-6 || share < 0.5)) continue;
    const rounded = whole.map(Math.round);
    const common = rounded.reduce(divisor);
    const least = rounded.map((share) => share / common);
    return Math.max(...least) > 99 ? [...shares] : least;
  }
  return [...shares];
}

/** Whether pulling the line before column `line` can change anything: not where both sides are as the text editor wrote them. */
export function canPullColumns(sizes: readonly string[], line: number): boolean {
  const [before, after] = [kindOf(sizes[line - 1] ?? ""), kindOf(sizes[line] ?? "")];
  const own = (kind: SizeKind) => kind === "fixed" || kind === "content";
  return (before === "flexible" && after === "flexible") || own(before) || own(after);
}

/** What a pull makes of a line between two columns: every column's size. How wide they get, the page says. */
export interface PulledLine {
  sizes: string[];
  /** Their shares, where both are flexible: the smallest numbers that say it. */
  shares: [number, number] | undefined;
  /** The column whose own size changed, where one is not flexible. */
  changed: number | undefined;
}

const hasOwnSize = (size: string | undefined): boolean => ["fixed", "content"].includes(kindOf(size ?? ""));

/**
 * A length pulled from what it `was` to what is `wanted`, as a size of its own: in the unit it has, in steps. One as large
 * as its content gets pixels. What no step brings nearer to the hand stays as it is written.
 */
function fixedAt(size: string, was: number, wanted: number, units: Units, least: number, most = Infinity): string {
  const parts = trackParts(size);
  const unit = parts !== undefined && "unit" in parts ? parts.unit : "px";
  const [one, step] = unit === "rem" ? [units.rem, 0.5] : unit === "%" ? [units.whole / 100, 1] : [1, 8];
  const inSteps = (pixels: number) => pixels / one / step;
  const value = clamp(Math.round(inSteps(wanted)), Math.ceil(inSteps(least)), Math.floor(inSteps(most))) * step;
  return follows(value * one, was, wanted) ? `${short(value)}${unit}` : size;
}

const withSize = (sizes: readonly string[], index: number, size: string): string[] =>
  sizes.map((was, at) => (at === index ? size : was));

/**
 * Two flexible columns with `parts` of twelve of their room for the first, in the smallest whole numbers for all of them.
 * Where no such numbers are, or they would change what the others get, the two divide what they had, with decimals: a share
 * the text editor wrote (`minmax(0, 1fr)`) stays as it is, and shares below 1 in all leave room free.
 */
function sharedAnew(sizes: readonly string[], left: number, right: number, parts: number): string[] {
  const own = (at: number) => shareOf(sizes[at] ?? "") ?? 0;
  const both = own(left) + own(right);
  const flexible = sizes.flatMap((size, at) => (shareIn(size) > 0 ? [at] : []));
  const shares = smallest(
    flexible.map((at) => (at === left ? both * parts : at === right ? both * (PARTS - parts) : own(at) * PARTS)),
  );
  const canBeWhole = flexible.every((at) => own(at) > 0) && sharesOf(sizes) >= 1 && shares.every(Number.isInteger);
  if (canBeWhole)
    return sizes.map((size, at) => (flexible.includes(at) ? `${shares[flexible.indexOf(at)] ?? 1}fr` : size));
  const first = Math.max(FINEST, Number(short((both * parts) / PARTS)));
  return withSize(withSize(sizes, left, `${short(first)}fr`), right, `${short(Math.max(FINEST, both - first), 4)}fr`);
}

/**
 * The line between two columns pulled by so many pixels. Two flexible ones share their room anew, in twelfths. Beside a
 * flexible one only the other changes, in its own unit and in steps; of two that are not flexible the left one. One as
 * wide as its content becomes fixed. What the text editor wrote (`minmax(…)`) stays: undefined where nothing else is there.
 */
export function pulledColumns(
  sizes: readonly string[],
  pixels: readonly number[],
  line: number,
  by: number,
  units: Units,
): PulledLine | undefined {
  const [left, right] = [line - 1, line];
  const [before, after, wide, wideAfter] = [sizes[left], sizes[right], pixels[left], pixels[right]];
  if (before === undefined || after === undefined || wide === undefined || wideAfter === undefined) return undefined;
  const room = wide + wideAfter;
  const [share, shareAfter] = [shareOf(before), shareOf(after)];

  if (share !== undefined && shareAfter !== undefined) {
    const least = Math.max(1, Math.ceil((NARROWEST / room) * PARTS));
    const parts = clamp(Math.round(((wide + by) / room) * PARTS), least, PARTS - least);
    // Two that are narrower than that already have nothing to share.
    const isNew = room >= 2 * NARROWEST && follows((room * parts) / PARTS, wide, wide + by);
    const [first = share, second = shareAfter] = smallest(isNew ? [parts, PARTS - parts] : [share, shareAfter]);
    return {
      sizes: isNew ? sharedAnew(sizes, left, right, parts) : [...sizes],
      shares: [first, second],
      changed: undefined,
    };
  }

  const changed =
    share === undefined && hasOwnSize(before)
      ? left
      : shareAfter === undefined && hasOwnSize(after)
        ? right
        : undefined;
  if (changed === undefined) return undefined;
  const besideFlexible = (changed === left ? shareAfter : share) !== undefined;
  const was = changed === left ? wide : wideAfter;
  const wanted = was + (changed === left ? by : -by);
  const most = besideFlexible ? room - NARROWEST : undefined;
  return {
    sizes: withSize(sizes, changed, fixedAt(sizes[changed] ?? "", was, wanted, units, NARROWEST, most)),
    shares: undefined,
    changed,
  };
}

/** Whether a column takes the room that is left: then the grid is as wide as its place, whatever the others are. */
const takesRoom = (size: string): boolean => /(?:fr|auto)\s*\)?$/.test(size.trim());

/**
 * Why a widget's right side stays where it is: it is the grid's own edge, and the grid as wide as its place — so its
 * width is set at the line on its `left`, or it has the `whole` of it —, or the text editor wrote the size (`written`).
 */
export type StaysWide = "left" | "whole" | "written";

/** The right side of a widget over the columns `first` to `last`, pulled by so many pixels: every column's size afterwards. */
export function pulledSide(
  sizes: readonly string[],
  pixels: readonly number[],
  { first, last }: { first: number; last: number },
  by: number,
  units: Units,
): { sizes: string[]; changed: number | undefined } | StaysWide {
  const own = sizes[last] ?? "";
  if (kindOf(own) === "written") return "written";
  if (last < sizes.length - 1) return pulledColumns(sizes, pixels, last + 1, by, units) ?? "written";
  if (sizes.some((size, at) => takesRoom(size) && (at !== last || kindOf(size) === "flexible"))) {
    return first === 0 ? "whole" : canPullColumns(sizes, first) ? "left" : "written";
  }
  const was = pixels[last] ?? 0;
  return { sizes: withSize(sizes, last, fixedAt(own, was, was + by, units, NARROWEST)), changed: last };
}

/* ---- a row ---- */

/** How tall every row gets with these sizes: only the page itself knows, for a row is as tall as what is in it. */
export type RowsLaid = (rows: readonly string[]) => readonly number[];

/** Whether the hand asks for less than the content of a row needs, which `was` no lower than that until now. */
const isBelow = (content: number, was: number, height: number): boolean => content <= was + 1 && height <= content - 1;

/** What a pull makes of a row: every row's size, and what one has to know about it beside its height. */
export interface PulledRow {
  sizes: string[];
  /** The hand asks for less than its content needs. */
  isLeast: boolean;
  /** It is lower than its content already, and the hand asks for less still. */
  isLower?: boolean;
  /** It was the only flexible one: with none to be in step with, its height is one it has at least. */
  wasAlone: boolean;
  /** The same where the other flexible ones have nothing in them: as tall as nothing is no height to be in step with. */
  areEmpty?: boolean;
  /** The hand asks for less than one share, and the others cannot get more of them. */
  isOneShare?: boolean;
}

/** How tall a row is by itself, with nothing of a widget that reaches over others which can give it the room. */
const ownHeight = (sizes: readonly string[], index: number, laid: RowsLaid): number =>
  laid(sizes.map((size, at) => (at === index ? "auto" : ["fixed", "written"].includes(kindOf(size)) ? size : "1fr")))[
    index
  ] ?? 0;

/** So many shares that what is in the row itself no longer decides how much one is. */
const MUCH = 1000;
/** So tall that nothing which reaches over the row needs any other for its room. */
const TALL = "10000px";
/** A row's share changes by the finest of these that one sees. */
const SHARE_STEPS = [0.1, 0.2, 0.5, 1, 2, 5, 10];

/**
 * The shares of the flexible rows with row `index` as tall as `height`, or as near as a share comes to it; `one` is how
 * tall one share is by the others. They keep theirs where they can: only one of the row's own that would be below 1 —
 * lower than its content, one day — makes all of them larger. That is not for what the text editor wrote, nor for a share
 * below 1: a larger one would make that row taller. There the pulled row has one share at least.
 */
function pulledShare(sizes: readonly string[], index: number, height: number, one: number, laid: RowsLaid): PulledRow {
  const others = sizes.flatMap((size, at) => (at !== index && shareIn(size) > 0 ? [at] : []));
  const isFree = others.every((at) => (shareOf(sizes[at] ?? "") ?? 0) >= 1);
  const withShare = (share: number): string[] => {
    if (!isFree) return withSize(sizes, index, `${short(share)}fr`);
    const all = [share, ...others.map((at) => shareIn(sizes[at] ?? ""))];
    const whole = smallest(all);
    const kept = Math.min(...all) >= 1 && Math.max(...whole) >= Math.max(...all) ? all : whole;
    const times = 1 / Math.min(1, ...kept);
    const shareAt = (at: number) => (kept[at === index ? 0 : others.indexOf(at) + 1] ?? 1) * times;
    return sizes.map((size, at) => (at === index || others.includes(at) ? `${short(shareAt(at))}fr` : size));
  };
  const tall = (rows: readonly string[]) => laid(rows)[index] ?? 0;

  const step = SHARE_STEPS.find((finest) => finest * one >= ROW_STEP / 2) ?? 10;
  const content = ownHeight(sizes, index, laid);
  const least = Math.max(isFree ? step : 1, Math.ceil(content / one / step - 0.01) * step);
  const nearest = (share: number) => Math.max(least, Math.round(share / step) * step);
  let share = nearest(height / one);
  // Where a widget reaches over two of them, how much one share is depends on how many there are.
  for (let tries = 0; tries < 4; tries += 1) {
    const next = nearest((height * share) / tall(withShare(share)));
    if (Math.abs(next - share) < step / 2) break;
    share = next;
  }
  const next = withShare(share);
  const pulled = follows(tall(next), tall(sizes), height) ? next : [...sizes];
  const isLeast = isBelow(content, tall(sizes), height);
  const isOneShare = !isLeast && !isFree && height <= one - 1 && shareOf(pulled[index] ?? "") === 1;
  return { sizes: pulled, isLeast, wasAlone: false, isOneShare };
}

/**
 * A row whose lower line is pulled to a height keeps the kind of size it has. Fixed stays fixed, in its own unit: never
 * lower than its content is for a reader — it would run over what is below —, unless it is already. Flexible stays in step
 * with the other flexible ones, if there is anything in them. Any other is at least so tall, or as tall as its content
 * where it is pulled above that. What the text editor wrote stays: undefined. `laid` is the page in edit mode, `read` as
 * whoever reads it has it.
 */
export function pulledRow(
  sizes: readonly string[],
  index: number,
  height: number,
  { laid, read, units }: { laid: RowsLaid; read: RowsLaid; units: Units },
): PulledRow | undefined {
  const size = sizes[index] ?? "";
  const kind = kindOf(size);
  if (kind === "written") return undefined;
  const was = laid(sizes)[index] ?? 0;
  if (kind === "fixed") {
    const content = ownHeight(sizes, index, read);
    const least = Math.min(content, was);
    // A row's percentage is a part of a height that follows from the rows themselves: pulled, it gets pixels.
    const inPixels = size.trim().endsWith("%");
    const fixed = fixedAt(inPixels ? "auto" : size, was, height, units, Math.max(1, least));
    return {
      sizes: withSize(sizes, index, inPixels && fixed === "auto" ? size : fixed),
      isLeast: least === content && height < least,
      isLower: content > was + 1 && height <= was - 1,
      wasAlone: false,
    };
  }

  const others = sizes.flatMap((other, at) => (at !== index && shareIn(other) > 0 ? [at] : []));
  const tallest = (rows: readonly number[]) => Math.max(0, ...others.map((at) => rows[at] ?? 0));
  // What the bars and the heads of edit mode give a row is nothing to be in step with: a reader has none of them.
  const isAlone = kind === "flexible" && tallest(read(withSize(sizes, index, TALL))) < 1;
  if (kind === "flexible" && !isAlone) {
    const one = (laid(withSize(sizes, index, `${MUCH}fr`))[index] ?? 0) / MUCH;
    return pulledShare(sizes, index, height, one, laid);
  }

  const content = laid(withSize(sizes, index, "auto"))[index] ?? 0;
  const wanted = Math.round(height / ROW_STEP) * ROW_STEP;
  const next = withSize(sizes, index, wanted > content ? atLeast(wanted) : isAlone ? size : "auto");
  const isLeast = isBelow(content, was, height);
  // A widget that reaches over it, or a row in `%`, can make it another height than the one it has at least.
  const isFurther = Math.abs((laid(next)[index] ?? 0) - height) > Math.abs(was - height);
  if (next[index] === size || isFurther || !follows(Math.max(wanted, content), was, height)) {
    return { sizes: [...sizes], isLeast, wasAlone: false };
  }
  return {
    sizes: next,
    isLeast,
    wasAlone: isAlone && others.length === 0,
    areEmpty: isAlone && others.length > 0,
  };
}

/** A length of so many pixels in another unit. */
export function inUnit(px: number, unit: string, { rem, whole }: Units): string {
  switch (unit) {
    case "px":
      return `${Math.round(px)}px`;
    case "rem":
      return `${short(px / rem)}rem`;
    case "%":
      return `${short(whole === 0 ? 0 : (px / whole) * 100, 1)}%`;
    default:
      return `1${unit}`;
  }
}
