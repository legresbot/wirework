/**
 * The page's STRUCTURE as text, as pure functions (doc/ADR/0033-page-structure-as-text.md): the shown layout — its
 * engine, its cells and where each stands — written as JSON, and such a text read back as an edit of the open
 * session. Nothing here writes: what comes back is an `Op`, like every other edit, or the reason there is none.
 *
 * The text is checked for what a person can get wrong in it: it is JSON, the layout's own engine takes it, finds no
 * fault it did not find before and has a place for every word of it, and no cell shows a problem that it did not show
 * before. In a user's OWN view the cells are held to what the page gives the person there — by the rule the page itself
 * is shown by and a view file is imported by (the engine's given.ts, doc/ADR/0019-security.md): the text has none of
 * its own.
 */
import { isPlainObject, type CellBase, type PageViewModel } from "@wirework/schema";
import {
  cellProblemMessage,
  errorText,
  resolvePage,
  resolveTemplate,
  type ResolveInput,
  type ResolvedPage,
} from "@wirework/engine";
import type { StructureProblem } from "./locks";
import { givenHere, plannedInput, replaceLayoutOp, type EditContext, type EditLocation, type Op } from "./page-edits";
import type { SavedLayout } from "./session-changes";
import type { EditableTrees } from "./use-commit";
import type { ChangeNote } from "./use-edit-history";

/** A layout as the text a person reads and edits. */
export const structureText = (template: PageViewModel): string => JSON.stringify(template, null, 2);

/** What a text is: the edit it makes — `same` when it says what the layout already is — or why it is none. */
export type StructureReading = { op: Op; same: boolean; problem?: undefined } | { problem: StructureProblem };

export interface StructureInput {
  /** What every op of the session is made from. */
  ctx: EditContext;
  /** The trees as the session shows them: what the text is an edit of. */
  shown: EditableTrees;
  /** Those before the session's first change and after each: what a cell it took out, and the text puts back, comes back with. */
  past: readonly EditableTrees[];
  /** The trees without the layout's changes: what is wrong there already may come back. */
  saved: EditableTrees;
  /** The shown layout, resolved. */
  plan: ResolvedPage;
  /** What a cell is checked against — the registries the plan was made with. */
  checks: Pick<ResolveInput, "actions" | "predicates" | "appearances" | "migrations">;
}

function parse(text: string): { value: unknown } | { problem: StructureProblem } {
  try {
    return { value: JSON.parse(text) };
  } catch (error) {
    return { problem: { kind: "not-json", detail: errorText(error) } };
  }
}

/**
 * The first word of a text its layout has no place for, by its path (`cells[2].class`): the engine's schema leaves it
 * out, so it would be lost without a word. What a schema ADDS — a default — is no loss.
 */
function droppedKey(said: unknown, taken: unknown, path = ""): string | undefined {
  if (Array.isArray(said)) {
    const kept: unknown[] = Array.isArray(taken) ? taken : [];
    return firstOf(said, (item, index) => droppedKey(item, kept[index], `${path}[${index}]`));
  }
  if (!isPlainObject(said) || !isPlainObject(taken)) return undefined;
  return firstOf(Object.entries(said), ([key, value]) => {
    const at = path === "" ? key : `${path}.${key}`;
    return Object.hasOwn(taken, key) ? droppedKey(value, taken[key], at) : at;
  });
}

function firstOf<T>(items: readonly T[], find: (item: T, index: number) => string | undefined): string | undefined {
  for (const [index, item] of items.entries()) {
    const found = find(item, index);
    if (found !== undefined) return found;
  }
  return undefined;
}

/**
 * What a cell IS: its id, and its widget over its template. The id belongs to it — a role's settings and the template
 * a role was given for the cell are found by it, and under another id they would not be.
 */
const identity = ({ id, widget, model, template }: CellBase): string => JSON.stringify([id, widget, model, template]);

/** The cells of a plan's layout as the layout says them: a cell the plan shows in another template has its own here. */
const cellsIn = (plan: ResolvedPage, layoutEngines: EditContext["layoutEngines"]): readonly CellBase[] =>
  plan.problem === undefined ? (resolveTemplate(layoutEngines, plan.template).cells ?? []) : [];

/** The problems a plan's cells show, each with its cell. */
const problemsOf = (plan: ResolvedPage, { registry }: EditContext): { cell: string; detail: string }[] =>
  plan.problem !== undefined
    ? []
    : plan.cells.flatMap((cell) =>
        cell.problem === undefined ? [] : [{ cell: cell.key, detail: cellProblemMessage(cell.problem, registry) }],
      );
const problemKey = ({ cell, detail }: { cell: string; detail: string }): string => JSON.stringify([cell, detail]);

/** What a layout holds, right or wrong: its cells, what its engine finds fault with, the problems its cells show. */
interface Standing {
  cells: ReadonlySet<string>;
  faults: ReadonlySet<string>;
  problems: ReadonlySet<string>;
}
const standing = (plan: ResolvedPage, ctx: EditContext): Standing => ({
  cells: new Set(cellsIn(plan, ctx.layoutEngines).map(identity)),
  faults: new Set(plan.problem === undefined ? plan.warnings : []),
  problems: new Set(problemsOf(plan, ctx).map(problemKey)),
});

/** The shown layout as the page would show it with these trees. */
const planOf = (
  where: EditLocation,
  trees: EditableTrees,
  registry: EditContext["registry"],
  checks: StructureInput["checks"],
): ResolvedPage =>
  resolvePage({ ...plannedInput(where, trees), registry, layoutEngines: where.layoutEngines, ...checks });

/** What a text says, read as a layout and nothing more — whatever else keeps the page from taking it. */
export interface StructureMeaning {
  /** The layout it says, in the writing of `structureText`: one for all the texts that mean the same. */
  text: string;
  /** The cells of the shown layout that it leaves out, or makes another widget or template of. */
  parted: readonly string[];
}

/** Undefined for a text that is no layout, or that has a word the layout would lose. */
export function structureMeaning(
  text: string,
  layoutEngines: EditContext["layoutEngines"],
  plan: ResolvedPage,
): StructureMeaning | undefined {
  const parsed = parse(text);
  if ("problem" in parsed) return undefined;
  const read = resolveTemplate(layoutEngines, parsed.value);
  if (read.problem !== undefined || droppedKey(parsed.value, read.template) !== undefined) return undefined;
  const said = new Set(read.cells.map(identity));
  return {
    text: structureText(read.template),
    parted: cellsIn(plan, layoutEngines)
      .filter((cell) => !said.has(identity(cell)))
      .map(({ id }) => id),
  };
}

/**
 * What a changed text comes to: the edit it makes — none (`op` undefined) when it says the saved layout again — and the
 * cells it takes from the shown layout (`StructureMeaning`).
 */
export interface StructureChange {
  op: Op | undefined;
  parted: readonly string[];
  /** The text is the WHOLE PAGE's (page-text.ts), and this is what its change says of itself. */
  whole?: Pick<ChangeNote, "whole" | "beside" | "added" | "chose">;
}

/**
 * The shown layout as it is in the trees given: in the ones the session keeps its edits on top of, the layout as it is
 * SAVED. Undefined when it does not resolve there.
 */
export function structureIn(
  trees: EditableTrees,
  where: EditLocation,
  registry: EditContext["registry"],
  checks: StructureInput["checks"],
): SavedLayout | undefined {
  const plan = planOf(where, trees, registry, checks);
  if (plan.problem !== undefined) return undefined;
  const { template, cells } = plan;
  return { text: structureText(template), template, cells: new Set(cells.map(({ key }) => key)) };
}

export function readStructure(text: string, input: StructureInput): StructureReading {
  const { ctx, shown, past, saved, plan, checks } = input;
  const { registry, layoutEngines } = ctx;
  const parsed = parse(text);
  if ("problem" in parsed) return parsed;
  const read = resolveTemplate(layoutEngines, parsed.value);
  if (read.problem !== undefined) return { problem: { kind: "invalid-layout", detail: read.problem } };
  if (plan.problem !== undefined) return { problem: { kind: "invalid-layout", detail: plan.problem } };
  if (read.engine.name !== plan.engine) return { problem: { kind: "other-engine", engine: plan.engine } };
  const dropped = droppedKey(parsed.value, read.template);
  if (dropped !== undefined) return { problem: { kind: "unknown-key", key: dropped } };

  // What is wrong with the layout already may stay, and may come back: it is so as the layout is shown, or — asked only
  // where that is no answer — as it is saved.
  const asShown = standing(plan, ctx);
  let asSaved: Standing | undefined;
  const already = (kind: keyof Standing, one: string): boolean => {
    if (asShown[kind].has(one)) return true;
    asSaved ??= standing(planOf(ctx, saved, registry, checks), ctx);
    return asSaved[kind].has(one);
  };

  const given = givenHere(ctx, shown);
  const isGiven = (cell: CellBase) => given === undefined || given.shows(cell, cell.template);
  const foreign = read.cells.find((cell) => !isGiven(cell) && !already("cells", identity(cell)));
  if (foreign !== undefined) return { problem: { kind: "foreign-cell", cell: foreign.id } };

  const op = replaceLayoutOp(ctx, read.template, saved);
  // The page as it would be: a cell that is broken already may stay so, and no other may become it.
  const next = planOf(ctx, op(shown, past), registry, checks);
  if (next.problem !== undefined) return { problem: { kind: "invalid-layout", detail: next.problem } };
  // What the engine finds fault with — a tab without a cell, a cell without a place — is refused as Import refuses it.
  const fault = next.warnings.find((warning) => !already("faults", warning));
  if (fault !== undefined) return { problem: { kind: "invalid-layout", detail: fault } };
  const broken = problemsOf(next, ctx).find((problem) => !already("problems", problemKey(problem)));
  if (broken !== undefined) return { problem: { kind: "broken-cell", ...broken } };
  return { op, same: structureText(read.template) === structureText(plan.template) };
}
