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

/** `minmax(120px, auto)`: at least so high, more where the content needs it — what pulling a row's line writes. */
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

/** What a pull makes of a line between two columns: every column's size, and how the two are afterwards. */
export interface PulledLine {
  sizes: string[];
  /** The two on both sides of the line, in pixels. */
  pixels: [number, number];
  /** Their shares, where both are flexible: the smallest numbers that say it. */
  shares: [number, number] | undefined;
  /** The column whose own size changed, where one is not flexible. */
  changed: number | undefined;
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
    const sum = share + shareAfter;
    const shares = sizes.map((size, at) =>
      at === left ? (sum * parts) / PARTS : at === right ? (sum * (PARTS - parts)) / PARTS : (shareOf(size) ?? 0),
    );
    const flexible = sizes.flatMap((size, at) => (shareOf(size) === undefined ? [] : [at]));
    // Shares below 1 in all leave room free: written larger they would not.
    const written = sharesOf(sizes) < 1 ? shares : smallest(flexible.map((at) => shares[at] ?? 0));
    const shareAt = (at: number) => (sharesOf(sizes) < 1 ? shares[at] : written[flexible.indexOf(at)]) ?? 0;
    const pair = smallest([parts, PARTS - parts]);
    return {
      sizes: sizes.map((size, at) => (flexible.includes(at) ? `${short(shareAt(at))}fr` : size)),
      pixels: [Math.round((room * parts) / PARTS), Math.round((room * (PARTS - parts)) / PARTS)],
      shares: [pair[0] ?? parts, pair[1] ?? PARTS - parts],
      changed: undefined,
    };
  }

  const own = (at: number) => ["fixed", "content"].includes(kindOf(sizes[at] ?? ""));
  const changed = share === undefined && own(left) ? left : shareAfter === undefined && own(right) ? right : undefined;
  if (changed === undefined) return undefined;
  const size = sizes[changed] ?? "";
  const parts = trackParts(size);
  const unit = parts !== undefined && "unit" in parts ? parts.unit : "px";
  const [one, step] = unit === "rem" ? [units.rem, 0.5] : unit === "%" ? [units.whole / 100, 1] : [1, 8];
  const besideFlexible = (changed === left ? shareAfter : share) !== undefined;
  const wanted = (pixels[changed] ?? 0) + (changed === left ? by : -by);
  const most = besideFlexible ? room - NARROWEST : Infinity;
  const steps = clamp(
    Math.round(wanted / one / step),
    Math.ceil(NARROWEST / one / step),
    Math.floor(most / one / step),
  );
  const value = steps * step;
  const now = Math.round(value * one);
  const other = besideFlexible ? Math.round(room - now) : Math.round(changed === left ? wideAfter : wide);
  return {
    sizes: sizes.map((was, at) => (at === changed ? `${short(value)}${unit}` : was)),
    pixels: changed === left ? [now, other] : [other, now],
    shares: undefined,
    changed,
  };
}

/** A row whose lower line is pulled to a height: at least so tall — never cut —, or as tall as its content where it is pulled above that. */
export function pulledRow(height: number, content: number): { size: string; pixels: number } {
  const wanted = Math.round(height / ROW_STEP) * ROW_STEP;
  return wanted <= content ? { size: "auto", pixels: content } : { size: atLeast(wanted), pixels: wanted };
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
