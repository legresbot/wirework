/**
 * The LEVELS of a page (doc/ADR/0009-containers.md): the page itself, then a level for each container on the way down to
 * the layout shown. What a person needs to know of one — which widget they are inside of, what the page calls it, and
 * whether it is still there — is read from the trees as they are shown, so a widget that was renamed in the same edit
 * goes by its new name, and one that was taken off the page is no level any more.
 */
import {
  chainSteps,
  layoutChain,
  layoutPart,
  layoutsOf,
  locateLayoutAt,
  MAX_LAYOUT_DEPTH,
  resolveCells,
  resolvePage,
  type LayoutPart,
  type ResolvedCell,
} from "@wirework/engine";
import { layoutIn } from "./page-cells";
import { chained, layersOf, plannedInput, type EditContext, type EditLocation } from "./page-edits";
import type { StructureInput } from "./page-structure";
import type { EditableTrees } from "./use-commit";

/** One layout of the page: its own, or the one inside a widget. */
export interface LayoutLevel {
  /** The chain of containers down to it; undefined for the page itself. */
  at: string | undefined;
  /** The widget it is inside of, as the layout above shows it; absent for the page itself. */
  cell?: ResolvedCell;
  /** Which of the widget's layouts it is, where the widget holds several: a tab, a panel. */
  part?: LayoutPart;
  /** The page is shown with another template of the widget than the one this layout is of: what is changed here is not seen there. */
  otherTemplate?: true;
}

/** What the cells of a layout are resolved with. */
export type LevelRules = Pick<EditContext, "registry"> & StructureInput["checks"];

/**
 * The levels down to `where.at`, the page first. It ends where the chain leads nowhere: at the last level there is. A
 * container is on the way only while the layout above SHOWS it — one that another version of the page has is not.
 */
export function levelsTo(where: EditLocation, source: EditableTrees, rules: LevelRules): readonly LayoutLevel[] {
  const { layoutEngines, page, at } = where;
  const levels: LayoutLevel[] = [{ at: undefined }];
  if (at === undefined) return levels;
  const layers = layersOf(where, source);
  for (const step of chainSteps(at)) {
    const above: EditLocation = { ...where, at: levels.at(-1)?.at };
    const placed = layoutIn(above, source)?.cells.find((cell) => cell.id === step.cell);
    const located = locateLayoutAt(layoutEngines, source.viewModels, layers, page, step.at);
    if (placed === undefined || located?.template === undefined) break;
    const [cell] = resolveCells([placed], { ...plannedInput(above, source), layoutEngines, ...rules });
    const part = layoutPart(cell?.viewModel, step.layoutPath);
    levels.push({
      at: step.at,
      ...(cell === undefined ? {} : { cell }),
      ...(part === undefined ? {} : { part }),
      ...(cell?.template === undefined || cell.template === located.container.template ? {} : { otherTemplate: true }),
    });
  }
  return levels;
}

/** The page with all that is inside its widgets, as whoever it is for sees it. */
export interface WholePage {
  /** The id of every widget on it, on whatever level. */
  cells: ReadonlySet<string>;
  /** Every layout, and every widget as it is resolved: what two pages are compared by. */
  says: unknown;
}

export function wholePage(where: EditLocation, source: EditableTrees, rules: LevelRules): WholePage {
  const ids = new Set<string>();
  const layoutAt = (at: string | undefined, depth: number): unknown => {
    if (depth > MAX_LAYOUT_DEPTH) return undefined;
    const input = plannedInput({ ...where, at }, source);
    const plan = resolvePage({ ...input, layoutEngines: where.layoutEngines, ...rules });
    if (plan.problem !== undefined) return plan.problem;
    const cells = plan.cells.map(({ definition, ...cell }) => {
      ids.add(cell.key);
      const held = definition === undefined ? [] : layoutsOf(definition, cell.viewModel);
      const inside = held.map(({ path }) => layoutAt(chained(at, layoutChain(cell.key, path)), depth + 1));
      return { cell, inside };
    });
    return { template: plan.template, cells };
  };
  const says = layoutAt(undefined, 0);
  return { cells: ids, says };
}
