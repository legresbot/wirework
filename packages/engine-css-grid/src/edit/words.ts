/**
 * Everything edit mode SAYS, in one place: the sentence at the pointer, the labels on the outlines, the names of the
 * heads, the buttons and what is read out afterwards. Rows and columns are counted from 1 here, from 0 everywhere else.
 */
import type { Span } from "../schema";
import type { Fault } from "./board";
import type { RowPulled } from "./outcomes";
import { isSameSize, sizeOf as slotsOf, type Axis, type Size } from "./redraw";
import {
  FINEST,
  MOST,
  kindOf,
  leastOf,
  shareOf,
  short,
  type PulledLine,
  type Share,
  type SizeKind,
  type StaysWide,
} from "./tracks";

/** "Run, Status and Back" */
const inARow = (names: readonly string[]): string =>
  names.length < 2 ? names.join("") : `${names.slice(0, -1).join(", ")} and ${names.at(-1) ?? ""}`;

export const count = (number: number, one: string): string => `${number} ${one}${number === 1 ? "" : "s"}`;

/** "1 column wide, 3 rows tall" */
export const sizeWords = (span: Span): string => {
  const { rows, columns } = slotsOf(span);
  return `${count(columns, "column")} wide, ${count(rows, "row")} tall`;
};

const range = (one: string, first: number, last: number): string =>
  first === last ? `${one} ${first + 1}` : `${one}s ${first + 1} to ${last + 1}`;

/** "row 3, columns 1 to 2" */
export const placeWords = ({ r1, c1, r2, c2 }: Span): string => `${range("row", r1, r2)}, ${range("column", c1, c2)}`;

/** Where a line is: "between rows 1 and 2", "above row 1", "below row 6". */
export function lineWords(axis: Axis, line: number, tracks: number): string {
  const [before, after] = axis === "row" ? ["above", "below"] : ["left of", "right of"];
  if (line === 0) return `${before} ${axis} 1`;
  if (line === tracks) return `${after} ${axis} ${tracks}`;
  return `between ${axis}s ${line} and ${line + 1}`;
}

/* ---- the sentence at the pointer ---- */

export const NOTHING = "Let go here: nothing changes";
export const STAYS = "stays where it is";
export const STAYS_OFF = "stays off the grid";
export const GOES_OFF = "goes off the grid";
export const GOES_AWAY = "goes away";

/** "goes to row 3, column 1", and what it loses of its size there. */
export function goesTo(now: Span, was: Size | undefined): string {
  const { rows, columns } = slotsOf(now);
  const less = [
    ...(was !== undefined && columns < was.columns ? [`${count(columns, "column")} wide`] : []),
    ...(was !== undefined && rows < was.rows ? [`${count(rows, "row")} tall`] : []),
  ];
  return [`goes to row ${now.r1 + 1}, column ${now.c1 + 1}`, ...less].join(", ");
}

/** Two of unequal size give each other their size, too. */
export const swapsWith = (name: string, a: Span, b: Span): string =>
  isSameSize(slotsOf(a), slotsOf(b)) ? `swaps places with ${name}` : `swaps places and sizes with ${name}`;
export const takesPlaceOf = (name: string): string => `takes the place of ${name}`;
export const goesInto = (name: string): string => `goes into ${name}`;
export const getsRow = (line: number, rows: number): string => `gets a row of its own ${lineWords("row", line, rows)}`;

/* ---- the labels on the outlines: a name goes before most of them, and stays where there is no room for both ---- */

export const COMES_HERE = "comes here";
export const GOES_HERE = "goes here";
export const NEW_ROW = "New row here";
export const GONE_ROW = "This row goes with it";
export const ADD_HERE = { row: "Add a row here", column: "Add a column here" } as const;

/** "narrower and shorter" */
function sizedHow(was: Span, now: Span): string {
  const [before, after] = [slotsOf(was), slotsOf(now)];
  return [
    ...(after.columns < before.columns ? ["narrower"] : after.columns > before.columns ? ["wider"] : []),
    ...(after.rows < before.rows ? ["shorter"] : after.rows > before.rows ? ["taller"] : []),
  ].join(" and ");
}
/** What a change does to somebody who did not move: "gets narrower". */
export const changes = (was: Span, now: Span | undefined): string =>
  now === undefined ? GOES_OFF : `gets ${sizedHow(was, now)}`;

/* ---- the same for whoever hears the page: after the sentence, and once more when it has happened ---- */

export const othersChange = (name: string, was: Span, now: Span | undefined): string => `${name} ${changes(was, now)}.`;
export const othersChanged = (name: string, was: Span, now: Span | undefined): string =>
  now === undefined ? nowAt(name, now) : `${name} is ${sizedHow(was, now)}.`;
export const areaGoes = (name: string): string => `${name} ${GOES_AWAY}.`;
/** The rows nobody but the mover was in. */
export const rowsGo = (rows: readonly number[]): string => {
  const numbers = inARow(rows.map((row) => `${row + 1}`));
  return rows.length === 1 ? `Row ${numbers} goes with it.` : `Rows ${numbers} go with it.`;
};
export const rowsGone = (rows: readonly number[]): string =>
  rows.length === 1 ? "The row it left is gone." : "The rows it left are gone.";

/* ---- read out after a drop ---- */

export const nowAt = (name: string, span: Span | undefined): string =>
  span === undefined ? `${name} is off the grid.` : `${name}: ${placeWords(span)}.`;
export const changedPlaces = (a: string, b: string): string => `${a} and ${b} have changed places.`;

export const isGone = (name: string): string => `${name} is gone.`;

/* ---- areas drawn, and what goes into them ---- */

export const NEW_AREA = "New area";
const numberOf = (id: string): string => id.slice(id.indexOf("-") + 1);
/** "empty-2" is "Empty area 2" */
export const emptyArea = (id: string): string => `Empty area ${numberOf(id)}`;
/** The same where there is no room for it: "Empty 2" */
export const emptyBrief = (id: string): string => `Empty ${numberOf(id)}`;
export const emptySlot = (row: number, column: number): string => `Empty slot, row ${row + 1}, column ${column + 1}`;
/** Read out where Shift with an arrow has nothing to add or to take away. */
export const NO_FURTHER = "No further that way. Nothing changed.";
export const SLOT_TITLE = "Press it to put a widget here, or pull over the slots an area should cover";
export const CHOOSE = "Choose a widget…";
export const CHOOSE_BRIEF = "Choose…";
export const takeAway = (name: string): string => `Take ${name} away`;
export const PICK = {
  into: (name: string): string => `Put into ${name}`,
  here: "What goes here?",
  offGrid: "Off the grid",
  placed: "Move one here",
  more: (count: number): string => `${count} more`,
  none: "No widget on this page to move here.",
  keep: "Keep it as an empty area",
  goOn: "Or go on drawing: the area stays.",
} as const;
export const EMPTY_PAGE = "This page is empty. Press a slot, or pull over the slots an area should cover.";

/** What a list calls each widget: by its name — with the id, where two of one name would be told apart by nothing. */
export const distinctNames = (
  cellIds: readonly string[],
  nameOf: (id: string) => string,
): readonly { id: string; name: string }[] =>
  cellIds.map((id) => {
    const name = nameOf(id);
    const shared = cellIds.some((other) => other !== id && nameOf(other) === name);
    return { id, name: shared ? `${name} (${id})` : name };
  });

/* ---- the bar above the grid ---- */

export const LOOK = "What is shown while laying out";
export const GAP = "Gap";
export const GAP_UNIT = "Unit of the gap";
export const LOOKS = { page: "Whole page", names: "Only names" } as const;
export const NAMES_TITLE = "Hides the content, so that the whole page fits into the window";
export const HINT = {
  some: "Press a column's or row's head to set its size. Pull over empty slots to draw an area.",
  none: "Press a column's or row's head to set its size. + makes a row or a column.",
} as const;

/* ---- heads, "+" and the line between two heads ---- */

export const TRACK = { row: "Row", column: "Column" } as const;

/** "Column 1" */
export const trackName = (axis: Axis, index: number): string => `${TRACK[axis]} ${index + 1}`;

export const addTrack = (axis: Axis, line: number, tracks: number): string =>
  `Add a ${axis} ${lineWords(axis, line, tracks)}`;

export const PULL_TITLE = {
  row: "Pull it: how tall this row is",
  column: "Pull it: how the two columns share their width",
} as const;

/** What a size is called: "flexible", "fixed", "fits its content", "at least 120 px" — or as it is written. */
export function sizeWord(size: string): string {
  switch (kindOf(size)) {
    case "flexible":
      return "flexible";
    case "fixed":
      return "fixed";
    case "content":
      return "fits its content";
    case "least":
      return `at least ${leastOf(size) ?? 0} px`;
    case "written":
      return size;
  }
}

/** The size as short as it can be said: "2 fr", "200 px", "12rem", "content". A narrow head has room for this alone. */
export function sizeBrief(size: string): string {
  switch (kindOf(size)) {
    case "flexible":
      return `${short(shareOf(size) ?? 0)} fr`;
    case "fixed":
      return size.replace(/px$/, " px");
    case "content":
      return "content";
    case "least":
      return `≥ ${leastOf(size) ?? 0} px`;
    case "written":
      return size;
  }
}

/** Whether the kind's word leaves open how large it is, as long as nobody says the pixels. */
export const needsBrief = (size: string, pixels: number | undefined): boolean => {
  const kind = kindOf(size);
  return kind === "flexible" || (kind === "fixed" && pixels === undefined);
};

/** All a head knows, for its tooltip and for whoever hears it: "Column 1, flexible, 2 fr, 475 px". */
export const headName = (axis: Axis, index: number, size: string, pixels: number | undefined): string =>
  [
    trackName(axis, index),
    sizeWord(size),
    ...(needsBrief(size, pixels) ? [sizeBrief(size)] : []),
    ...(pixels === undefined ? [] : [`${pixels} px`]),
  ].join(", ");

/* ---- a head's menu ---- */

export const KIND = {
  column: {
    flexible: { name: "Flexible", note: "shares the free width" },
    fixed: { name: "Fixed", note: "always the same width" },
    content: { name: "As wide as its content", note: "the widest widget decides" },
    least: { name: "At least", note: "" },
    written: { name: "", note: "" },
  },
  row: {
    flexible: { name: "Flexible", note: "in step with the other flexible rows" },
    fixed: { name: "Fixed", note: "always the same height" },
    content: { name: "As tall as its content", note: "the tallest widget decides" },
    least: { name: "At least", note: "taller if the content needs it" },
    written: { name: "", note: "" },
  },
} as const satisfies Record<Axis, Record<SizeKind, { name: string; note: string }>>;

export const sizeOf = (axis: Axis, index: number): string =>
  `${axis === "row" ? "Height" : "Width"} of ${axis} ${index + 1}`;
export const unitOf = (axis: Axis, index: number): string => `Unit of ${axis} ${index + 1}`;
export const writtenAs = (size: string): string =>
  `Now: ${size}, written in the text editor. It stays until you choose.`;

/** The CSS words for "as its content", each with what it does. */
export const KEYWORDS = {
  auto: "auto: and wider where room is left",
  "min-content": "min-content: as narrow as its longest word",
  "max-content": "max-content: nothing in it wraps",
} as const;
export const CONTENT_HOW = "How it fits its content";

const TIMES: readonly (readonly [number, string])[] = [
  [1, "as"],
  [2, "twice as"],
  [3, "three times as"],
  [4, "four times as"],
  [1.5, "one and a half times as"],
  [1 / 2, "half as"],
  [1 / 3, "a third as"],
  [1 / 4, "a quarter as"],
];

const listed = (axis: Axis, tracks: readonly number[]): string =>
  tracks.length === 1
    ? `${axis} ${(tracks[0] ?? 0) + 1}`
    : tracks.length === 2
      ? `${axis}s ${tracks.map((track) => track + 1).join(" and ")}`
      : `each other flexible ${axis}`;

/** What a number of `fr` means here: "2 of 3 parts: twice as wide as column 2" — or, where that is no simple ratio, in pixels. */
export function shareWords(axis: Axis, { own, sum, others, times }: Share, pixels: number | undefined): string {
  const large = axis === "row" ? "tall" : "wide";
  if (others.length === 0) {
    return axis === "row"
      ? "The only flexible row: as tall as its content. The page has no free height to share."
      : ["The only flexible column: all the free width", ...(pixels === undefined ? [] : [`${pixels} px`])].join(", ");
  }
  const parts = `${short(own)} of ${short(sum)} ${sum === 1 ? "part" : "parts"}`;
  const how = TIMES.find(([ratio]) => times !== undefined && Math.abs(times - ratio) < 0.001)?.[1];
  const meaning =
    how !== undefined
      ? `${parts}: ${how} ${large} as ${listed(axis, others)}`
      : [parts, ...(pixels === undefined ? [] : [`${pixels} px`])].join(", ");
  return axis === "row" ? `${meaning}. The fullest of them sets the height.` : meaning;
}

/** Why what was typed was not taken: `typed` is the number, where it was one. */
export function refused(typed: number | undefined, least: number | undefined): string {
  if (typed !== undefined && typed > MOST) return `At most ${MOST}`;
  if (least === 0) return "A number, for example 8";
  if (least !== undefined) return `At least ${least}: below it a row cuts its content`;
  return typed === undefined || typed === 0 ? "A number above 0, for example 1.5" : `At least ${FINEST}`;
}

export const ADD_BESIDE = {
  row: { before: "Add a row above", after: "Add a row below" },
  column: { before: "Add a column to the left", after: "Add a column to the right" },
} as const;
export const removeTrack = (axis: Axis, index: number): string => `Remove ${axis} ${index + 1}`;
/** Read out afterwards: "Row 3 added.", "Column 2 removed.", "Column 1, fixed, 200 px." */
export const trackAdded = (axis: Axis, index: number): string => `${trackName(axis, index)} added.`;
export const trackRemoved = (axis: Axis, index: number): string => `${trackName(axis, index)} removed.`;
export const trackSized = (axis: Axis, index: number, size: string): string =>
  `${headName(axis, index, size, undefined)}.`;

/** Why a row or a column cannot go. */
export function onlyHere(axis: Axis, names: readonly string[]): string {
  if (names.length === 0) return `The grid needs a ${axis}.`;
  const named = names.length > 3 ? [...names.slice(0, 2), `${names.length - 2} more`] : names;
  return `Only here: ${inARow(named)}. Move ${names.length === 1 ? "it" : "them"} first.`;
}

/* ---- a line pulled, or a corner ---- */

const FITS = { row: "as tall as its content", column: "as wide as its content" } as const;

/** A size as it is saved, and in pixels where that does not say them: "3 fr, 420 px", "12.5rem, 200 px", "200 px". */
function sizeAndPixels(size: string, pixels: number): string {
  switch (kindOf(size)) {
    case "least":
      return sizeWord(size);
    default:
      return size.trim().endsWith("px") ? sizeBrief(size) : `${sizeBrief(size)}, ${pixels} px`;
  }
}

/** What the tag at the pointer says while a column's line is pulled: its title and its sentence. */
export function pulledColumnWords(
  line: number,
  { sizes, shares, changed }: PulledLine,
  pixels: readonly number[],
): [string, string] {
  const wide = (at: number) => Math.round(pixels[at] ?? 0);
  if (shares !== undefined) {
    return [
      `Column ${line} : Column ${line + 1} = ${shares[0]} : ${shares[1]}`,
      `${wide(line - 1)} px and ${wide(line)} px, both flexible`,
    ];
  }
  const index = changed ?? line;
  const size = sizes[index] ?? "";
  return kindOf(size) === "content"
    ? [trackName("column", index), FITS.column]
    : [`${trackName("column", index)}, fixed`, sizeAndPixels(size, wide(index))];
}

/**
 * How tall a pulled row is, and why it is not what the hand asks for: "200 px tall, no lower than its content". A flexible
 * one is measured without the widgets' bars, as whoever reads the page has it: here all of them are higher.
 */
function pulledHeight(index: number, pulled: RowPulled, tall = ""): string {
  const size = pulled.sizes[index] ?? "";
  const kind = kindOf(size);
  if (kind === "content") return FITS.row;
  const height = `${sizeAndPixels(size, pulled.pixels)}${tall}${pulled.hasBars ? " without the bars" : ""}`;
  if (pulled.wasAlone) return `${height}: no other row is flexible`;
  if (pulled.areEmpty === true) return `${height}: the other flexible rows are empty`;
  if (pulled.isOneShare === true) return `${height}, no lower than 1 fr`;
  if (pulled.isLower === true) return `${height}, already lower than its content`;
  return pulled.isLeast ? `${height}, no lower than its content` : height;
}

/** "Row 4 gets shorter": flexible rows are in step, and one that sets the height no longer lets the others go. */
const alongWith = ({ shorter, taller }: RowPulled): string[] =>
  (
    [
      [shorter, "shorter"],
      [taller, "taller"],
    ] as const
  ).flatMap(([rows, how]) =>
    rows.length === 0 ? [] : [`${listedRows(rows)} ${rows.length === 1 ? "gets" : "get"} ${how}`],
  );
const listedRows = (rows: readonly number[]): string =>
  `${rows.length === 1 ? "row" : "rows"} ${inARow(rows.map((row) => `${row + 1}`))}`;

export function pulledRowWords(index: number, pulled: RowPulled): [string, string] {
  const kind = kindOf(pulled.sizes[index] ?? "");
  const called = kind === "fixed" || kind === "flexible" ? `, ${kind}` : "";
  return [`${trackName("row", index)}${called}`, [pulledHeight(index, pulled), ...alongWith(pulled)].join("; ")];
}

/** Before a pulled corner has gone anywhere. */
export const BOTH_WAYS = "sideways: its width, down: its height";

const STAYS_WIDE: Readonly<Record<StaysWide, string>> = {
  left: "Width: pull the line on its left",
  whole: "Width: all of the page's",
  written: "Width: stays as the text editor wrote it",
};

/** What a corner's pull sideways does: "Column 2: 3 fr, 420 px wide" — with the column beside it, where that is the one that changes. */
export function widthWords(
  index: number,
  side: { sizes: readonly string[]; changed: number | undefined } | StaysWide,
  pixels: readonly number[],
): string {
  if (typeof side === "string") return STAYS_WIDE[side];
  const { sizes, changed } = side;
  const sized = (at: number, wide = "") =>
    kindOf(sizes[at] ?? "") === "content"
      ? FITS.column
      : `${sizeAndPixels(sizes[at] ?? "", Math.round(pixels[at] ?? 0))}${wide}`;
  const beside = changed === undefined || changed === index ? "" : `; column ${changed + 1}: ${sized(changed)}`;
  return `${trackName("column", index)}: ${sized(index, " wide")}${beside}`;
}

/** And down: "Row 3: at least 260 px tall". */
export function heightWords(index: number, pulled: RowPulled | "written"): string {
  if (pulled === "written") return "Height: stays as the text editor wrote it";
  return [`${trackName("row", index)}: ${pulledHeight(index, pulled, " tall")}`, ...alongWith(pulled)].join("; ");
}

/* ---- a page that changed under the hand, and a picture the browser would not take ---- */

/** Somebody else has saved the page while something was dragged. */
export const OVERTAKEN = "The page has changed. Nothing was dropped.";
export const REPAIRED = "The layout is put right.";

/** What is wrong, and the button that puts it right. */
export const faultWords = (fault: Fault, nameOf: (id: string) => string): { problem: string; repair: string } =>
  fault.kind === "shape"
    ? {
        problem: `${nameOf(fault.id)} does not fill a rectangle, so the browser takes no notice of the layout.`,
        repair: "Make it a rectangle",
      }
    : {
        problem: `Row ${fault.row + 1}, column ${fault.column + 1} is for "${fault.name}", which is no widget of this page.`,
        repair: "Empty it",
      };

/* ---- a widget's bar and its box ---- */

export const NOT_SHOWN = "hidden now";
export const MORE = "More";
export const TAKE_OFF = "Take off the grid";
export const BAR_TITLE = "Drag it: onto a widget to swap places, onto a line for a row of its own, onto an empty slot";
export const EDGE_TITLE = "Pull it: the widget takes the slots it is pulled over";
export const CORNER_TITLE = "Pull it: how wide and how tall the widget is";

/** What a widget's bar says to whoever hears it: "Run, row 3, columns 1 to 2". */
export const barName = (name: string, span: Span | undefined): string =>
  `${name}, ${span === undefined ? "off the grid" : placeWords(span)}`;

/* ---- a widget placed without dragging it ---- */

export const PLACING = {
  title: (name: string): string => `Place ${name}`,
  where: "Choose where it goes: with the arrows, or press the place.",
  arrow: { left: "←", up: "↑", down: "↓", right: "→" },
  step: { left: "Left", up: "Up", down: "Down", right: "Right" },
  size: { left: "Narrower", up: "Shorter", down: "Taller", right: "Wider" },
  put: { move: "Put it here", size: "Keep this size" },
  cancel: "Cancel",
  keys: "Arrows, Enter, Esc",
  kind: { move: "Move…", size: "Size…" },
  more: "More…",
} as const;
export const CANCELLED = "Cancelled. Nothing changed.";
export const MOVE = "Move…";
export const CHANGE_SIZE = "Change size…";

/* ---- the tray ---- */

export const TRAY = {
  title: "Off the grid",
  empty: "Off the grid: drop a widget here to take it out.",
  one: "Drag it onto the page, or press it. Until then it stands below the page.",
  many: "Drag onto the page, or press one. Until then they stand below the page.",
} as const;
