/**
 * A page file IMPORTED into a running application
 * (doc/ADR/0011-pages-as-code.md, "Import page"): the counterpart of the
 * export. The text is a file from somebody else, so it is read as data and
 * refused unless it is what it says — ONE page, this one:
 *
 *  - a page file by its shape, of a data format this version reads (an
 *    older one is brought forward through the door, a newer one refused);
 *  - the page that is open, not another;
 *  - writing widget templates only — every model path under `widgets.` —
 *    each whole, and at, above or below none that this page did not hold
 *    before (doc/ADR/0019-security.md, finding 5);
 *  - leaving the tree with no error it did not have.
 *
 * Pure: the tree to commit comes back, nothing is written here.
 */
import type { CellBase, PageFile, ViewModels } from "@wirework/schema";
import { getPath, isPlainObject } from "@wirework/schema";
import { layoutsUnder } from "./given";
import { cellsOf } from "./layout-engines";
import { errorText } from "./messages";
import { cellsIn, stampProblem, stamped, upgradeTrees } from "./migrations";
import { layoutsOf } from "./nesting";
import { mergePageFiles, pageFile, pageFileModels, parsePageFile } from "./pages-file";
import { validateViewModels, type ValidateInput } from "./validate";

/** The registries and the tree an import is checked against — validation's own input, the user's overlay aside. */
export type PageImportInput = Omit<ValidateInput, "userViewModels">;

export interface PageImport {
  /** The tree with the file's page in it: what to commit. */
  viewModels: ViewModels;
  /** The file as merged — in this version's data format. */
  file: PageFile;
  /** What validation warns about that it did not before: shown, never a refusal. */
  warnings: readonly string[];
}

const WIDGETS = "widgets.";
const sameStamp = (a: unknown, b: unknown): boolean =>
  JSON.stringify(Object.entries(a ?? {}).sort()) === JSON.stringify(Object.entries(b ?? {}).sort());

/** One step of a model path in `nearestOf`: the path that ends here, one that goes on, and the steps after it. */
interface PathStep {
  path?: string;
  inside?: string;
  next: Map<string, PathStep>;
}

/** Of some model paths, the one that another path lies in, or one that lies in it: by its steps, never path by path. */
function nearestOf(paths: Iterable<string>): (path: string) => string | undefined {
  const root: PathStep = { next: new Map() };
  for (const path of paths) {
    let step = root;
    for (const segment of path.split(".")) {
      step.inside = path;
      const next = step.next.get(segment) ?? { next: new Map() };
      step.next.set(segment, next);
      step = next;
    }
    step.path = path;
  }
  return (path) => {
    let step: PathStep | undefined = root;
    for (const segment of path.split(".")) {
      if (step.path !== undefined) return step.path;
      step = step.next.get(segment);
      if (step === undefined) return undefined;
    }
    return step.inside;
  };
}

/**
 * The cells of a page: in every view of it, in every template of a card, and
 * in what a role changes of either. A cell is what a layout's engine reads as
 * one — not every value that looks like one.
 */
function cellsOfPage({ viewModels, registry, layoutEngines }: PageImportInput, page: string): readonly CellBase[] {
  const roles = Object.values(viewModels.roles ?? {}).flatMap((role) => role.pages?.[page] ?? []);
  const views = [viewModels.pages[page], ...roles.map(({ templates }) => templates)];
  const changes = roles
    .flatMap(({ cells = {}, viewCells = {} }) => [cells, ...Object.values(viewCells)])
    .flatMap((cells) => Object.values(cells).flatMap(({ settings = {} }) => Object.values(settings)));
  const found: CellBase[] = [];
  const followed = new Set<string>();
  let layouts: unknown[] = [
    ...views.flatMap((templates) => Object.values(templates ?? {})),
    ...changes
      .flatMap((settings) => Object.keys(settings).flatMap((name) => layoutsUnder(name, settings)))
      .map(({ template }) => template),
  ];
  while (layouts.length > 0) {
    const inside: unknown[] = [];
    for (const cell of cellsOf(layoutEngines, layouts)) {
      const { widget, model } = cell;
      found.push(cell);
      if (followed.has(model)) continue;
      followed.add(model);
      const definition = registry.get(widget);
      const held = getPath(viewModels, model);
      if (definition === undefined || !isPlainObject(held)) continue;
      inside.push(
        ...Object.values(held).flatMap((template) => layoutsOf(definition, template).map((one) => one.template)),
      );
    }
    layouts = inside;
  }
  return found;
}

const hasDefault = (value: unknown): boolean => isPlainObject(value) && isPlainObject(value["default"]);
const holdsTemplates = (value: unknown): boolean =>
  isPlainObject(value) && Object.values(value).some((held) => hasDefault(held) || holdsTemplates(held));

/**
 * Where the widget templates stand that a page does not hold. A cell shows
 * one where the template it names is there: what lies in that is the
 * widget's own — a setting may be called "default" too — unless another cell
 * shows it. One that no cell points at was left behind by a cell since
 * removed, and is known by its "default" or by a setting. A GROUP of
 * templates (`widgets.orders`) is none, also where a cell points at it by
 * mistake: a new template may stand in it.
 */
function otherTemplates(viewModels: ViewModels, cells: readonly CellBase[], own: ReadonlySet<string>): string[] {
  const pointed = new Set(cells.map(({ model }) => model));
  const shown = new Set(
    cells.flatMap(({ model, template }) => {
      const held = getPath(viewModels, model);
      return hasDefault(held) || (isPlainObject(held) && isPlainObject(held[template])) ? [model] : [];
    }),
  );
  const above = new Set(
    [...shown].flatMap((path) => path.split(".").map((_, at, steps) => steps.slice(0, at).join("."))),
  );
  const from = (value: unknown, path: string, inOwn = false): string[] => {
    if (!isPlainObject(value)) return [];
    const entries = Object.entries(value);
    const known =
      shown.has(path) ||
      hasDefault(value) ||
      entries.some(([, held]) => !isPlainObject(held)) ||
      (pointed.has(path) && !holdsTemplates(value));
    // With another cell's template in it, each other part counts for itself.
    const mine = known && (own.has(path) || (inOwn && !shown.has(path)));
    if (known && !above.has(path)) return mine ? [] : [path];
    return entries.flatMap(([name, held]) => {
      const inside = `${path}.${name}`;
      if (!known || shown.has(inside) || above.has(inside)) return from(held, inside, mine);
      return mine ? [] : [inside];
    });
  };
  return Object.entries(viewModels.widgets).flatMap(([name, held]) => from(held, `${WIDGETS}${name}`));
}

/** The widget templates of a tree as an import into one of its pages sees them. */
interface Holdings {
  /** What the page holds: its file may replace each of them, whole. */
  own: ReadonlySet<string>;
  /** Every other template of the tree. */
  others: readonly string[];
  /** Where a cell of another page points at nothing yet: what is written there would show in it. */
  awaited: ReadonlySet<string>;
}

function holdingsOf(input: PageImportInput, page: string): Holdings {
  const { viewModels } = input;
  const before = pageFile(input, page);
  const own = new Set(before === undefined ? [] : pageFileModels(before));
  const layers = [viewModels, ...Object.values(viewModels.roles ?? {})];
  const names = new Set(layers.flatMap((layer) => Object.keys(layer.pages ?? {})));
  const everywhere = [...names].flatMap((name) => cellsOfPage(input, name));
  const here = new Set(cellsOfPage(input, page).map(({ model }) => model));
  return {
    own,
    others: otherTemplates(viewModels, everywhere, own),
    awaited: new Set(
      everywhere.map(({ model }) => model).filter((path) => getPath(viewModels, path) === undefined && !here.has(path)),
    ),
  };
}

/** Why a widget template may not be written: it is not the page's. */
export const notHeld = (model: string): string =>
  `the file replaces the widget template "${model}", which this page did not hold`;

/** Why the file may not write what it writes into this tree, or undefined when all of it is its own page's. */
function reachesTooFar(viewModels: ViewModels, { own, others, awaited }: Holdings, file: PageFile): string | undefined {
  const models = pageFileModels(file);
  const outside = models.find((model) => !model.startsWith(WIDGETS));
  if (outside !== undefined) return `the file writes outside the widgets: "${outside}"`;
  const nothingAt = (path: string): boolean => getPath(viewModels, path) === undefined;
  const cells = cellsIn(file).map((cell) => String(cell["model"]));
  const nearestOther = nearestOf([...others, ...awaited]);
  const nearestOwn = nearestOf([...own, ...models, ...cells.filter(nothingAt)]);
  for (const model of models) {
    if (own.has(model)) continue;
    if (awaited.has(model) || !nothingAt(model)) return notHeld(model);
    const changed = nearestOther(model);
    if (changed !== undefined)
      return `the file changes the widget template "${changed}", which this page did not hold: it writes "${model}"`;
    // A piece of a template, in the page or in the file: whoever reads the template there would not see it.
    const near = nearestOwn(model);
    if (near !== undefined) {
      const [whole, piece] = model.length < near.length ? [model, near] : [near, model];
      return `the file writes "${piece}" by itself, a part of the widget template "${whole}": a template is written whole`;
    }
  }
  return undefined;
}

/** The file merged into a tree — or alone —, or why it cannot be: a path nothing can be written at is thrown by `setPath`. */
function merged(file: PageFile, into?: ViewModels): { viewModels: ViewModels } | { problem: string } {
  try {
    const { viewModels, problems } = mergePageFiles([file], into);
    const [problem] = problems;
    return problem === undefined ? { viewModels } : { problem };
  } catch (error) {
    return { problem: `the file cannot be read into the page — ${errorText(error)}` };
  }
}

/** The file in the data format of the tree it goes into, or why it cannot be brought there. */
function broughtForward(input: PageImportInput, file: PageFile): { file: PageFile } | { problem: string } {
  const { registry, layoutEngines, migrations, viewModels } = input;
  if (sameStamp(file.versions, viewModels.versions)) return { file };
  const different = "the file is of another data format than this application's pages";
  if (migrations === undefined) return { problem: different };
  // Through the door alone, then cut again: the same page, in the format this version writes.
  const alone = merged(file);
  if ("problem" in alone) return alone;
  const upgraded = upgradeTrees({ viewModels: alone.viewModels }, { migrations, registry });
  const [failed] = upgraded.problems;
  if (failed !== undefined) return { problem: failed };
  const current =
    upgraded.viewModels === undefined
      ? undefined
      : pageFile({ viewModels: upgraded.viewModels, registry, layoutEngines }, file.page, file.route);
  return current !== undefined && sameStamp(current.versions, viewModels.versions)
    ? { file: current }
    : { problem: different };
}

/** The file's page laid into the tree, or the first reason it is refused. */
export function importPageFile(input: PageImportInput, page: string, text: string): PageImport | { problem: string } {
  const parsed = parsePageFile(text);
  if ("problem" in parsed) return parsed;
  if (parsed.file.page !== page) {
    return { problem: `the file is the page "${parsed.file.page}", and this is the page "${page}"` };
  }
  const unread = stampProblem(parsed.file.versions, input.migrations);
  if (unread !== undefined) return { problem: `the file was ${unread}` };

  const holdings = holdingsOf(input, page);
  const tooFar = reachesTooFar(input.viewModels, holdings, parsed.file);
  if (tooFar !== undefined) return { problem: tooFar };

  // The tree in the store is past the door: it IS of the format this version writes, stamped or not yet.
  const tree = stamped(input.viewModels, input.migrations);
  const forward = broughtForward({ ...input, viewModels: tree }, parsed.file);
  if ("problem" in forward) return forward;
  // Bringing a file forward cuts it anew: what is written is held to the same rule as what was given.
  const nowTooFar = reachesTooFar(input.viewModels, holdings, forward.file);
  if (nowTooFar !== undefined) return { problem: nowTooFar };
  const laid = merged(forward.file, tree);
  if ("problem" in laid) return laid;
  // What this page points at may hold a template that is not its own, or lie in one: that one is as it was.
  const changed = holdings.others.find((path) => {
    const [was, is] = [getPath(tree, path), getPath(laid.viewModels, path)];
    return was !== is && JSON.stringify(was) !== JSON.stringify(is);
  });
  if (changed !== undefined) {
    return { problem: `the file changes the widget template "${changed}", which this page did not hold` };
  }

  const said = (problems: readonly { location: string; message: string }[]) =>
    problems.map(({ location, message }) => `${location}: ${message}`);
  const was = validateViewModels(input);
  const now = validateViewModels({ ...input, viewModels: laid.viewModels });
  const [broken] = said(now.errors).filter((error) => !said(was.errors).includes(error));
  if (broken !== undefined) return { problem: `the page would not work — ${broken}` };
  return {
    viewModels: laid.viewModels,
    file: forward.file,
    warnings: said(now.warnings).filter((warning) => !said(was.warnings).includes(warning)),
  };
}
