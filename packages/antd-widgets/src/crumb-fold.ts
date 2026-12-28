/**
 * WHICH CRUMBS ARE FOLDED when the line has no room for all of them — pure
 * arithmetic, no DOM. The outermost go first, because the way one step back is
 * what is pressed most; the last crumb and the choices are never folded, they
 * are cut instead. Each run of folded crumbs is one button ("…") in their
 * place, so the line still says in which order things stand.
 */

export interface CrumbSize {
  /** How wide the crumb is with its whole text — or as wide as it may get. */
  width: number;
  /** It stays whatever happens: where one is, and a choice. */
  stays: boolean;
  /** What it may be cut to before the others give way too; its width, for one that is not cut. */
  least: number;
}

export interface LineSizes {
  /** How wide the line may be. */
  room: number;
  /** What stands between two crumbs, its margins counted. */
  separator: number;
  /** The button of a folded run. */
  fold: number;
}

/** What the line needs with these crumbs folded: every shown crumb, a button per folded run, and what is between them. */
function needed(
  widths: readonly number[],
  folded: ReadonlySet<number>,
  { separator, fold }: Omit<LineSizes, "room">,
): number {
  let width = 0;
  let places = 0;
  widths.forEach((own, index) => {
    if (folded.has(index) && folded.has(index - 1)) return;
    width += folded.has(index) ? fold : own;
    places += 1;
  });
  return width + Math.max(0, places - 1) * separator;
}

/**
 * The positions of the crumbs to fold, outermost first — none when everything fits — and whether the line is still
 * too long with the last crumb cut to its least: only then are the choices cut as well.
 */
export function foldedLine(crumbs: readonly CrumbSize[], line: LineSizes): { folded: number[]; tight: boolean } {
  const folded = new Set<number>();
  const widths = crumbs.map((crumb) => crumb.width);
  for (const [index, crumb] of crumbs.entries()) {
    if (needed(widths, folded, line) <= line.room) break;
    if (!crumb.stays) folded.add(index);
  }
  const leasts = crumbs.map((crumb) => crumb.least);
  return { folded: [...folded], tight: needed(leasts, folded, line) > line.room };
}
