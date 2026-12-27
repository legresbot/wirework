/**
 * The LEVELS of a page (doc/ADR/0009-containers.md): the page itself, then a level for each container on the way down to
 * the layout shown. What a person needs to know of one — which widget they are inside of, what the page calls it, and
 * whether it is still there — is read from the trees as they are shown, so a widget that was renamed in the same edit
 * goes by its new name, and one that was taken off the page is no level any more.
 */
import {
  chainSteps,
  layoutPart,
  locateLayoutAt,
  resolveCells,
  type LayoutPart,
  type ResolvedCell,
} from "@wirework/engine";
import { layoutIn } from "./page-cells";
import { layersOf, plannedInput, type EditContext, type EditLocation } from "./page-edits";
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
