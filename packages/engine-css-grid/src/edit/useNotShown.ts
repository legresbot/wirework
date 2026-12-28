/**
 * The widgets whose condition does not hold right now, for "Only names", where nothing of a widget is seen that could say
 * so. The core says it on the page itself (`data-when`), so it is read there, and again whenever it changes.
 */
import { useEffect, useState } from "react";
import type { Look } from "../useCssGridView";
import type { Places } from "./measure";

const NOBODY: ReadonlySet<string> = new Set();
/** A widget of the grid itself, not one of a grid inside a widget. */
const NOT_SHOWN = ':scope > .ww-css-grid-item > .ww-cell[data-when="false"]';

export function useNotShown({ grid }: Places, look: Look): ReadonlySet<string> {
  const [cells, setCells] = useState(NOBODY);
  useEffect(() => {
    if (look !== "names") return;
    const read = () => {
      const found = [...grid.querySelectorAll<HTMLElement>(NOT_SHOWN)].map((cell) => cell.dataset["cell"] ?? "");
      setCells((now) => ([...now].join(" ") === found.join(" ") ? now : new Set(found)));
    };
    read();
    const watched = new MutationObserver(read);
    watched.observe(grid, { subtree: true, childList: true, attributeFilter: ["data-when"] });
    return () => watched.disconnect();
  }, [grid, look]);
  return look === "names" ? cells : NOBODY;
}
