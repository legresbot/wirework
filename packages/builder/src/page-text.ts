/**
 * The WHOLE PAGE as text, as pure functions (doc/ADR/0033-page-structure-as-text.md, "The whole page"): the page file
 * (doc/ADR/0011-pages-as-code.md) with every widget's details inside its cell, and such a text read back as an edit of
 * the open session. Nothing here writes: what comes back is an `Op`, or the reason there is none and where it stands.
 *
 * What a text may hold is not decided here a second time: it goes through `importPageFile`, so nothing is taken that
 * Import refuses. What is added is what a person who types needs — the place of a mistake, a misspelt word
 * (`pageFileFindings`) —, and whose the changed parts are: an edit for a role writes that role's part of the page and
 * widgets that everybody or that role sees, and no other role's (page-reach.ts).
 *
 * Only what DIFFERS is written, part by part: a version, a widget's setting, what a role says of one cell. What
 * somebody else saves meanwhile in another part stays — and in the same one, where the text only says again what is
 * saved, or what the edit had taken out: that is as it is stored by now, as with every other change that brings
 * something back.
 */
import {
  cellBaseSchema,
  getPath,
  isPlainObject,
  type CellBase,
  type PageFile,
  type Pieces,
  type ViewModels,
} from "@wirework/schema";
import {
  errorText,
  heldAt,
  importPageFile,
  layoutsOf,
  layoutsSetInside,
  mergePageFiles,
  notHeld,
  pageFile,
  pageFileFindings,
  pageFileInPlace,
  pageFileModels,
  resolveTemplate,
  shownView,
  startsWith,
  validateViewModels,
  valueAt,
  type FilePath,
  type PageVersion,
} from "@wirework/engine";
import { keyTwice } from "./key-twice";
import type { PageTextFault, StructureProblem } from "./locks";
import { modelNamespaceOf } from "./naming";
import { layoutIn } from "./page-cells";
import {
  chained,
  layersOf,
  locateShown,
  referencedModels,
  roleOf,
  withoutOrphans,
  type EditContext,
  type Op,
} from "./page-edits";
import { othersAlone, shownTo, templatePath } from "./page-reach";
import type { StructureInput } from "./page-structure";
import { sameContent } from "./same-content";
import type { EditableTrees } from "./use-commit";

/* ---- written ---- */

/** The signs a line may have before what is on it is written under each other. */
const ROOM = 64;

const onOneLine = (value: unknown): string => {
  if (Array.isArray(value)) return value.length === 0 ? "[]" : `[${value.map(onOneLine).join(", ")}]`;
  if (!isPlainObject(value)) return JSON.stringify(value);
  const pairs = Object.entries(value).map(([key, held]) => `${JSON.stringify(key)}: ${onOneLine(held)}`);
  return pairs.length === 0 ? "{}" : `{ ${pairs.join(", ")} }`;
};

const isCell = (value: unknown): value is Record<string, unknown> & CellBase => cellBaseSchema.safeParse(value).success;

function written(value: unknown, pad: string, lead: number): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  const cell = isCell(value);
  const line = onOneLine(value);
  // A cell and a layout always stand under each other: they are what somebody looks for.
  if (!cell && !("engine" in value) && pad.length + lead + line.length <= ROOM) return line;
  const inner = `${pad}  `;
  if (Array.isArray(value)) {
    return `[\n${value.map((item) => inner + written(item, inner, 0)).join(",\n")}\n${pad}]`;
  }
  const lines: string[] = [];
  let numbers: string[] = [];
  const beside = () => {
    if (numbers.length > 0) lines.push(inner + numbers.join(", "));
    numbers = [];
  };
  for (const [key, held] of Object.entries(value)) {
    const name = `${JSON.stringify(key)}: `;
    // Where a cell stands is one thing to a person: x, y, w and h beside each other.
    if (cell && typeof held === "number") numbers.push(name + String(held));
    else {
      beside();
      lines.push(inner + name + written(held, inner, name.length));
    }
  }
  beside();
  return `{\n${lines.join(",\n")}\n${pad}}`;
}

/** A page file as a person reads it: what is short on one line. */
export const textOfFile = (file: PageFile): string => written(file, "", 0);

type Where = Pick<EditContext, "registry" | "layoutEngines" | "page">;

/** The whole page as text, the version `first` before the others; undefined when the trees have no such page. */
export function wholePageText(
  { registry, layoutEngines, page }: Where,
  source: EditableTrees,
  first: PageVersion,
): string | undefined {
  const file = pageFileInPlace({ viewModels: source.viewModels, registry, layoutEngines }, page, first);
  return file === undefined ? undefined : textOfFile(file);
}

/* ---- where things stand in it ---- */

interface Places {
  /** A widget's details, by its model: the first that stand in the file. */
  details: ReadonlyMap<string, FilePath>;
  cells: readonly { cell: CellBase; at: FilePath }[];
}

const NESTED = "templates";

function placesIn(file: Record<string, unknown>): Places {
  const details = new Map<string, FilePath>();
  const cells: { cell: CellBase; at: FilePath }[] = [];
  const hold = (model: string, at: FilePath) => {
    if (!details.has(model)) details.set(model, at);
  };
  const visit = (value: unknown, at: FilePath): void => {
    if (Array.isArray(value)) return value.forEach((item, index) => visit(item, [...at, index]));
    if (!isPlainObject(value)) return;
    if (isCell(value)) {
      cells.push({ cell: value, at });
      if (isPlainObject(value[NESTED])) hold(value.model, [...at, NESTED]);
    }
    for (const [key, held] of Object.entries(value)) visit(held, [...at, key]);
  };
  for (const [part, held] of Object.entries(file)) {
    visit(held, [part]);
    if (part === "widgets" && isPlainObject(held)) for (const model of Object.keys(held)) hold(model, [part, model]);
  }
  return { details, cells };
}

/** Where a version stands in a page file. */
export const versionPlace = ({ view, role }: PageVersion): FilePath =>
  role === undefined ? ["templates", view] : ["roles", role, "templates", view];

/* ---- what differs ---- */

/** The tree with a value at a path of keys, whatever signs a key has; `undefined` takes the key away. */
function put(holder: unknown, [key, ...rest]: readonly string[], value: unknown): unknown {
  if (key === undefined) return value;
  if (Array.isArray(holder)) {
    const items: readonly unknown[] = holder;
    return items.map((item, index) => (String(index) === key ? put(item, rest, value) : item));
  }
  const record = isPlainObject(holder) ? holder : {};
  if (value === undefined && !Object.hasOwn(record, key)) return holder;
  const next = put(heldAt(record, key), rest, value);
  if (next !== undefined) return { ...record, [key]: next };
  const { [key]: _gone, ...left } = record;
  return left;
}

/** The way to the first thing that `after` says otherwise than `before`; to what should hold it, when it is gone. */
function firstDifference(before: unknown, after: unknown): FilePath {
  if (Array.isArray(before) && Array.isArray(after)) {
    const index = after.findIndex((item, at) => !sameContent(before[at], item));
    return index === -1 ? [] : [index, ...(index < before.length ? firstDifference(before[index], after[index]) : [])];
  }
  if (!isPlainObject(before) || !isPlainObject(after)) return [];
  const key = Object.keys(after).find((name) => !sameContent(heldAt(before, name), after[name]));
  if (key === undefined) return [];
  return [key, ...(Object.hasOwn(before, key) ? firstDifference(before[key], after[key]) : [])];
}

/** One part of the page that is another one: where it is in the tree, and what it is from now on — `undefined`: gone. */
interface Change {
  path: readonly string[];
  /** The widget whose details it is of. */
  model?: string;
  before: unknown;
  value: unknown;
  /** The text says it again as it is saved, or as the edit had it before it took it out: nobody typed anything new. */
  again?: "saved" | "taken-out";
}

/** The parts that differ, `depth` keys below the path: a part is written whole. */
function changesIn(before: unknown, value: unknown, path: readonly string[], depth: number): Change[] {
  if (sameContent(before, value)) return [];
  if (depth === 0 || !isPlainObject(before) || !isPlainObject(value)) return [{ path, before, value }];
  return Object.keys({ ...before, ...value }).flatMap((key) =>
    changesIn(heldAt(before, key), heldAt(value, key), [...path, key], depth - 1),
  );
}

/** Where, below a part, a layout that holds widgets is on another engine: there is no conversion between engines. */
function otherEngine(
  layoutEngines: EditContext["layoutEngines"],
  before: unknown,
  after: unknown,
): { at: FilePath; engine: string } | undefined {
  const inside = (keys: readonly (string | number)[]) => {
    for (const key of keys) {
      const found = otherEngine(layoutEngines, heldAt(before, key), heldAt(after, key));
      if (found !== undefined) return { ...found, at: [key, ...found.at] };
    }
    return undefined;
  };
  if (Array.isArray(before) && Array.isArray(after)) return inside([...before.keys()]);
  if (!isPlainObject(before) || !isPlainObject(after)) return undefined;
  const { engine } = before;
  if (typeof engine === "string" && engine !== after["engine"]) {
    if ((resolveTemplate(layoutEngines, before).cells ?? []).length > 0) return { at: ["engine"], engine };
  }
  return inside(Object.keys(before));
}

/* ---- read ---- */

/** What a changed text of the whole page comes to. */
export interface PageTextChange {
  op: Op;
  /** The same without what it does to the page's shown layout; absent when it does nothing else. */
  beside?: Op | undefined;
  /** The ids of the builder's widgets it adds. */
  added: readonly string[];
  /** It chooses the version that the role sees which the edit is for. */
  chose?: true;
  /** The cells of the shown layout it takes away, or makes another widget or other details of. */
  parted: readonly string[];
}

/** `change` is absent when the text says what the page is. */
export type PageTextReading = { change?: PageTextChange; problem?: undefined } | { problem: StructureProblem };

export interface PageTextInput {
  /** What every op of the session is made from. */
  ctx: EditContext;
  /** The trees as the session shows them: what the text is an edit of. */
  shown: EditableTrees;
  /** Those before the session's first change and after each: what it took out, and the text says again, is known by them. */
  past: readonly EditableTrees[];
  /** The trees as they are saved. */
  saved: EditableTrees;
  /** The version that stands first. */
  first: PageVersion;
  checks: StructureInput["checks"] & {
    /** Every role the application has, where the host knows them. */
    knownRoles?: readonly string[] | undefined;
    pieces?: Pieces | undefined;
  };
}

const refused = (fault: PageTextFault, at: FilePath = [], cell?: string): { problem: StructureProblem } => ({
  problem: { kind: "in-page", fault, at, ...(cell === undefined ? {} : { cell }) },
});

/** The facts of a page file that an edit of the page does not change: which page it is, and how the file is written. */
const FIXED = ["kind", "version", "versions", "page"] as const;

/** The widgets that the page holds in a state of the trees. */
function heldBy(
  { ctx: { registry, layoutEngines, page } }: PageTextInput,
  { viewModels }: EditableTrees,
): readonly string[] {
  const file = pageFile({ viewModels, registry, layoutEngines }, page);
  return file === undefined ? [] : pageFileModels(file);
}

/** The widgets that the page held as it is saved, and that this edit took out of it. */
function takenOut(input: PageTextInput): string[] {
  const now = new Set(heldBy(input, input.shown));
  return heldBy(input, input.saved).filter((model) => !now.has(model));
}

/** Every layout of the page as it is saved: its versions, the roles', and the ones inside their containers. */
function savedLayouts({ ctx, saved: { viewModels } }: PageTextInput): unknown[] {
  const { registry, layoutEngines, page } = ctx;
  const roles = Object.values(viewModels.roles ?? {}).map((role) => role.pages?.[page]);
  const followed = new Set<string>();
  const withInner = (raw: unknown): unknown[] => [
    raw,
    ...(resolveTemplate(layoutEngines, raw).cells ?? []).flatMap(({ widget, model }) => {
      const definition = registry.get(widget);
      const held = getPath(viewModels, model);
      if (followed.has(model) || definition === undefined || !isPlainObject(held)) return [];
      followed.add(model);
      return Object.values(held).flatMap((details) =>
        layoutsOf(definition, details).flatMap(({ template }) => withInner(template)),
      );
    }),
  ];
  return (
    [
      ...[viewModels.pages[page], ...roles.map((entry) => entry?.templates)].flatMap((views) =>
        Object.values(views ?? {}),
      ),
      ...roles.flatMap(layoutsSetInside),
    ]
      .flatMap(withInner)
      // What else is set there is no layout, and no version of a page.
      .filter((raw) => isPlainObject(raw) && typeof raw["engine"] === "string")
  );
}

/**
 * The page as this edit has it, with the layouts it is saved with as versions beside its own. Import writes the widgets
 * a page holds and no others: so the page still holds what this edit took out, and what is typed again is its own. The
 * text has none of these versions (`taken` are its names), so none is left when it is read.
 */
function withSaved(input: PageTextInput, taken: readonly string[]): ViewModels {
  const { viewModels } = input.shown;
  let name = "saved";
  while (taken.some((view) => view.startsWith(name))) name += "-";
  const beside = Object.fromEntries(savedLayouts(input).map((layout, index) => [`${name}${index}`, layout]));
  const { page } = input.ctx;
  return put(viewModels, ["pages", page], { ...viewModels.pages[page], ...beside }) as ViewModels;
}

/** The page's part of a tree against another's: every part that differs. */
function pageChanges(page: string, before: ViewModels, after: ViewModels, models: readonly string[]): Change[] {
  const roles = Object.keys({ ...before.roles, ...after.roles });
  return [
    ...changesIn(before.pages[page], after.pages[page], ["pages", page], 1),
    ...roles.flatMap((role) => {
      const said = (tree: ViewModels) => tree.roles?.[role]?.pages?.[page];
      return changesIn(said(before), said(after), ["roles", role, "pages", page], 2);
    }),
    ...changesIn(before.on?.[page], after.on?.[page], ["on", page], 0),
    ...models.flatMap((model) =>
      changesIn(getPath(before, model), getPath(after, model), model.split("."), 2).map((change) => ({
        ...change,
        model,
      })),
    ),
  ];
}

/** A part as the last of some trees has it that has it at all. */
const lastSaid = (past: readonly EditableTrees[], path: readonly string[]): unknown =>
  past.reduce<unknown>((found, { viewModels }) => valueAt(viewModels, path) ?? found, undefined);

/** What a part is from now on, over the trees of a replay (`Op`): as it is stored by now where it is only said `again`. */
function valueOf({ path, value, again }: Change, past: readonly EditableTrees[]): unknown {
  const stored = past[0] === undefined ? undefined : valueAt(past[0].viewModels, path);
  if (again === undefined || stored === undefined) return value;
  return again === "saved" ? stored : lastSaid(past, path);
}

/**
 * The changes over a tree; `knew`: the page as the text has it. A setting of a widget, or of one of its templates, that
 * is not stored any more — somebody else took it away meanwhile — would stand there alone: it is written with the rest.
 */
const applied = (
  changes: readonly Change[],
  knew: ViewModels,
  source: EditableTrees,
  past: readonly EditableTrees[],
): EditableTrees => ({
  ...source,
  viewModels: changes.reduce((tree, change) => {
    const { path, model } = change;
    const own = model?.split(".").length ?? path.length;
    const gone = [own, own + 1].find((end) => end < path.length && valueAt(tree, path.slice(0, end)) === undefined);
    const whole = path.slice(0, gone);
    return put(tree, whole, gone === undefined ? valueOf(change, past) : valueAt(knew, whole)) as ViewModels;
  }, source.viewModels),
});

/** Where the page's shown layout is in the tree, when it is the target's own; undefined for a role that has none yet. */
function layoutPlace(ctx: EditContext, source: EditableTrees): readonly string[] | undefined {
  const { page, target, view } = ctx;
  const role = roleOf(target);
  if (role === undefined) return locateShown(ctx, source)?.path;
  if (view === undefined) return undefined;
  const own = ["roles", role, "pages", page, "templates", view];
  return valueAt(source.viewModels, own) === undefined ? undefined : own;
}

/** The changes as an edit of the page, and as one that leaves its shown layout as it is. `knew`: the page they give. */
function opsOf(
  ctx: EditContext,
  changes: readonly Change[],
  { knew, saved }: { knew: ViewModels; saved: ViewModels },
): { op: Op; beside: Op } {
  const models = new Set(changes.flatMap(({ model }) => model ?? []));
  let named: readonly string[] | undefined;
  /** A layout is written whole: a widget in it that somebody else took off the page meanwhile is there again, as the text has it. */
  const withDetails = (source: EditableTrees, gone: readonly string[]): EditableTrees => {
    const used = gone.length === 0 ? undefined : referencedModels(ctx, source);
    const missing = gone.filter(
      (model) => used?.has(model) === true && getPath(source.viewModels, model) === undefined,
    );
    if (missing.length === 0) return source;
    const whole = missing.reduce(
      (tree, model) => put(tree, model.split("."), getPath(knew, model)) as ViewModels,
      source.viewModels,
    );
    // The layouts in them are there now: what is in those comes along.
    return withDetails({ ...source, viewModels: whole }, gone);
  };
  const tidy = (before: EditableTrees, changed: EditableTrees): EditableTrees => {
    named ??= [...referencedModels(ctx, { ...before, viewModels: knew })].filter(
      (model) => getPath(saved, model) !== undefined && getPath(knew, model) !== undefined,
    );
    const after = withDetails(
      changed,
      named.filter((model) => getPath(before.viewModels, model) === undefined),
    );
    // Details of a widget that is nowhere on the page are nobody's: it came with the layout that is left out, or somebody
    // else took it off the page meanwhile.
    const written = [...models].filter((model) => getPath(before.viewModels, model) === undefined);
    const used = written.length === 0 ? undefined : referencedModels(ctx, after);
    const next = written
      .filter((model) => used?.has(model) !== true)
      .reduce((tree, model) => put(tree, model.split("."), undefined) as ViewModels, after.viewModels);
    const trees = { ...after, viewModels: next };
    return ctx.target === "base" ? withoutOrphans(ctx, before, trees) : trees;
  };
  return {
    op: (source, past = [source]) => tidy(source, applied(changes, knew, source, past)),
    beside: (source, past = [source]) => {
      const next = applied(changes, knew, source, past);
      const [was, is] = [layoutPlace(ctx, source), layoutPlace(ctx, next)];
      if (was === undefined || is === undefined || was.join("\n") !== is.join("\n")) return tidy(source, next);
      const layout = valueAt(source.viewModels, was);
      return tidy(source, { ...next, viewModels: put(next.viewModels, was, layout) as ViewModels });
    },
  };
}

const identity = ({ id, widget, model, template }: CellBase): string => JSON.stringify([id, widget, model, template]);

/** The cells of the shown layout that are not what they were: gone, another widget, or set up otherwise. */
function partedCells(ctx: EditContext, before: EditableTrees, after: EditableTrees): string[] {
  const role = roleOf(ctx.target);
  const said = (source: EditableTrees, id: string) => {
    const entry = role === undefined ? undefined : source.viewModels.roles?.[role]?.pages?.[ctx.page];
    return entry?.cells?.[chained(ctx.at, id)];
  };
  const there = new Set((layoutIn(ctx, after)?.cells ?? []).map(identity));
  return (layoutIn(ctx, before)?.cells ?? [])
    .filter((cell) => {
      const path = templatePath(cell.model, cell.template);
      return (
        !there.has(identity(cell)) ||
        !sameContent(getPath(before.viewModels, path), getPath(after.viewModels, path)) ||
        !sameContent(said(before, cell.id), said(after, cell.id))
      );
    })
    .map(({ id }) => id);
}

/** A warning of Import without the number each cell has in its layout: it is another one once a cell before it is moved. */
const unnumbered = (warning: string): string => warning.replace(/ cell\[\d+\]/g, "");

/** The cell a warning is about, or the page. */
function placeOfWarning(warning: string, { cells }: Places): FilePath {
  const id = [...warning.matchAll(/\(#([^)]+)\)/g)].at(-1)?.[1]?.split("/").at(-1);
  return cells.find(({ cell }) => cell.id === id)?.at ?? [];
}

/** A page read out of what somebody typed: its problem, or what it changes. `Reader` keeps what is asked for every text. */
export type PageTextReader = (text: string) => PageTextReading;

/**
 * Reads texts of the page as it is shown: what is found out about the page itself is found out once. Not for an edit
 * for ONESELF: what a widget reads and does is everybody's, and there is nothing here that would write only one's own.
 */
export function pageTextReader(input: PageTextInput): PageTextReader {
  const { ctx, shown, past, saved, first, checks } = input;
  if (ctx.target === "user") return () => refused({ kind: "not-yours" });
  const { registry, layoutEngines, page, naming } = ctx;
  const role = roleOf(ctx.target);
  const cutting = { viewModels: shown.viewModels, registry, layoutEngines };
  const own = pageFileInPlace(cutting, page, first);
  const ruled = { viewModels: shown.viewModels, registry, layoutEngines, ...checks };
  // What is wrong with the page as it is may stay.
  let wrong: ReadonlySet<string> | undefined;
  const already = (same: string): boolean =>
    (wrong ??= new Set(pageFileFindings(ruled, own).map((finding) => finding.same))).has(same);
  const held = new Set(own === undefined ? [] : pageFileModels(own));
  let where: Places["details"] | undefined;
  /** Whether it is the cell that has its widget's details in the page's own text: the same one of the same version. */
  const carried = ({ id, model }: CellBase, at: FilePath): boolean => {
    const was = (where ??= placesIn(own ?? {}).details).get(model)?.slice(0, -1);
    if (was === undefined || !startsWith(at, was.slice(0, was[0] === "roles" ? 4 : 2))) return false;
    return valueAt(own, [...was, "id"]) === id;
  };
  let warned: ReadonlySet<string> | undefined;
  let out: readonly string[] | undefined;
  let ofPage: ReadonlySet<string> | undefined;

  return (text) => {
    let value: unknown;
    try {
      value = JSON.parse(text);
    } catch (error) {
      return { problem: { kind: "not-json", detail: errorText(error) } };
    }
    if (own === undefined) return { problem: { kind: "page-changed" } };
    const twice = keyTwice(text);
    if (twice !== undefined) return refused({ kind: "twice", name: String(twice.at(-1)) }, twice);
    const said = isPlainObject(value) ? value : {};
    for (const what of FIXED) {
      if (sameContent(said[what], own[what])) continue;
      return refused({ kind: "fixed", what, is: own[what] }, Object.hasOwn(said, what) ? [what] : []);
    }
    const finding = pageFileFindings(ruled, value).find(({ same }) => !already(same));
    if (finding !== undefined) return refused(finding.fault, finding.at, finding.cell);

    const places = placesIn(said);
    const home = versionPlace(first);
    // Its cell stands there and its details are gone: nothing would be changed by that, though the text says so.
    const bare = places.cells.find(
      ({ cell, at }) =>
        held.has(cell.model) &&
        !places.details.has(cell.model) &&
        (startsWith(at, home) || Object.hasOwn(own.widgets, cell.model) || carried(cell, at)),
    );
    if (bare !== undefined) return refused({ kind: "details-gone" }, bare.at, bare.cell.id);

    out ??= takenOut(input);
    const again = out.some((model) => places.details.has(model));
    const views = isPlainObject(said["templates"]) ? Object.keys(said["templates"]) : [];
    const into = again ? withSaved(input, views) : shown.viewModels;
    const imported = importPageFile({ viewModels: into, registry, layoutEngines, ...checks }, page, text);
    if ("problem" in imported) {
      const { problem } = imported;
      const about = [...places.details].find(([model]) => problem.includes(JSON.stringify(model)));
      return refused({ kind: "refused", detail: problem }, about?.[1]);
    }

    if (imported.warnings.length > 0) {
      const before = (warned ??= new Set(
        validateViewModels(ruled).warnings.map(({ location, message }) => unnumbered(`${location}: ${message}`)),
      ));
      const warning = imported.warnings.find((words) => !before.has(unnumbered(words)));
      if (warning !== undefined) return refused({ kind: "refused", detail: warning }, placeOfWarning(warning, places));
    }

    // Import leaves the page's reactions alone where the file has none; a text without them says that there are none.
    const after = Object.hasOwn(said, "on")
      ? imported.viewModels
      : (put(imported.viewModels, ["on", page], undefined) as ViewModels);
    const changes = pageChanges(page, shown.viewModels, after, pageFileModels(imported.file));
    if (changes.length === 0) return {};

    /** Where the first difference of a changed part stands in the text. */
    const placeOf = ({ path, model, before, value: now }: Change): FilePath => {
      const [part, name = "", , , ...rest] = path;
      const start: FilePath =
        model !== undefined
          ? [...(places.details.get(model) ?? []), ...path.slice(model.split(".").length)]
          : part === "pages"
            ? ["templates", ...path.slice(2)]
            : part === "roles"
              ? ["roles", name, ...rest]
              : ["on"];
      const whole = [...start, ...firstDifference(before, now)];
      const missing = whole.findIndex((_, index) => valueAt(said, whole.slice(0, index + 1)) === undefined);
      return missing === -1 ? whole : whole.slice(0, missing);
    };

    for (const change of changes) {
      const found = otherEngine(layoutEngines, change.before, change.value);
      if (found === undefined) continue;
      const top = placeOf({ ...change, value: undefined });
      return refused({ kind: "fixed", what: "engine", is: found.engine }, [...top, ...found.at]);
    }

    // Whose a widget is goes by the page as it is saved.
    const foreign = changes.find(
      ({ model }) =>
        model !== undefined &&
        getPath(saved.viewModels, model) !== undefined &&
        !(ofPage ??= new Set(heldBy(input, saved))).has(model),
    );
    if (foreign?.model !== undefined)
      return refused({ kind: "refused", detail: notHeld(foreign.model) }, placeOf(foreign));

    const brought = changes.flatMap(({ model }) =>
      model !== undefined && getPath(shown.viewModels, model) === undefined ? [model] : [],
    );
    const typed = changes.map((change): Change => {
      const { path, before, value: now } = change;
      if (sameContent(valueAt(saved.viewModels, path), now)) return { ...change, again: "saved" };
      const again = before === undefined && now !== undefined && sameContent(lastSaid(past, path), now);
      return again ? { ...change, again: "taken-out" } : change;
    });
    // The text is of the page, wherever in it somebody is.
    const view = shownView(shown.viewModels, layersOf(ctx, shown), page);
    const { op, beside } = opsOf({ ...ctx, at: undefined, view }, typed, { knew: after, saved: saved.viewModels });
    const next = op(shown, past);

    if (role !== undefined) {
      const others = changes.find(
        ({ path: [part, name] }) => part === "pages" || part === "on" || (part === "roles" && name !== role),
      );
      if (others !== undefined) {
        const [part, name] = others.path;
        return refused({ kind: "not-yours", ...(part === "roles" ? { role: name } : {}) }, placeOf(others));
      }
      // Whose a widget is goes by the page as it is saved: this edit may have put it into the role's part itself.
      for (const seen of [shownTo(ctx, saved), shownTo(ctx, next)]) {
        for (const path of new Set([...seen.roles.values()].flatMap((theirs) => [...theirs]))) {
          const [other] = othersAlone(seen, path, role);
          if (other === undefined || sameContent(getPath(shown.viewModels, path), getPath(next.viewModels, path)))
            continue;
          const change = changes.find(({ path: at }) => {
            const written = `${at.join(".")}.`;
            return written.startsWith(`${path}.`) || `${path}.`.startsWith(written);
          });
          return refused({ kind: "not-yours", role: other }, change === undefined ? [] : placeOf(change));
        }
      }
    }

    const namespace = `${modelNamespaceOf(naming)}.`;
    const added = brought
      .filter((model) => model.startsWith(namespace) && getPath(saved.viewModels, model) === undefined)
      .flatMap((model) => model.slice(namespace.length).split(".")[0] ?? []);
    return {
      change: {
        op,
        beside: sameContent(beside(shown, past).viewModels, shown.viewModels) ? undefined : beside,
        added: [...new Set(added)],
        ...(changes.some(({ path: [part, , , , key] }) => role !== undefined && part === "roles" && key === "view")
          ? { chose: true as const }
          : {}),
        parted: partedCells(ctx, shown, next),
      },
    };
  };
}

/* ---- a file from elsewhere ---- */

/**
 * A page file that somebody PASTED — an exported one, one an AI wrote — holds its widgets' details in a part of their
 * own: the same page as this text has it, each widget's in its place. Undefined for a text that is so already, and for
 * one that is no such file or has a mistake: that is said where it stands.
 */
export function inOwnForm(text: string, { ctx, shown, first, checks }: PageTextInput): string | undefined {
  const { registry, layoutEngines, page } = ctx;
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    return undefined;
  }
  if (!isPlainObject(value) || !isPlainObject(value["widgets"]) || value["page"] !== page) return undefined;
  const { cells } = placesIn({ templates: value["templates"], roles: value["roles"], widgets: value["widgets"] });
  const inPlace = new Set(
    cells
      .filter(({ at }) => at[0] === "templates" || (at[0] === "roles" && at[2] === "templates"))
      .map(({ cell }) => cell.model),
  );
  if (!Object.keys(value["widgets"]).some((model) => inPlace.has(model))) return undefined;
  const input = { viewModels: shown.viewModels, registry, layoutEngines, ...checks };
  if (keyTwice(text) !== undefined || pageFileFindings(input, value).length > 0) return undefined;
  try {
    // Checked just now: a page file by its shape.
    const { viewModels } = mergePageFiles([value as unknown as PageFile]);
    const file = pageFileInPlace({ viewModels, registry, layoutEngines }, page, first);
    return file === undefined ? undefined : textOfFile(file);
  } catch {
    return undefined;
  }
}

/* ---- for the session ---- */

/** The page of an open edit as text, as it is shown and as it is saved: each worked out when it is first asked for. */
export interface PageAsText {
  readonly text: string;
  readonly savedText: string;
  /** Where the version stands that the edit began with: the first one in both texts. */
  readonly version: FilePath;
  read: PageTextReader;
  /** What a text is that took the place of `before`: a pasted file in this text's own form (`inOwnForm`), else what it is. */
  settle: (text: string, before: string) => string;
  /** Where a widget stands that is known by its cell: with its details, or else where it is named. */
  placeOf: (cell: Pick<CellBase, "id" | "model">) => FilePath | undefined;
}

/** What was put into a text at once: what stands between its common beginning and end with the one before. */
function putIn(before: string, text: string): string {
  let start = 0;
  while (start < before.length && before[start] === text[start]) start += 1;
  let end = 0;
  const most = Math.min(before.length, text.length) - start;
  while (end < most && before[before.length - 1 - end] === text[text.length - 1 - end]) end += 1;
  return text.slice(start, text.length - end);
}

export function pageAsText(input: PageTextInput): PageAsText {
  const { ctx, shown, saved, first } = input;
  const once = <T>(make: () => T): (() => T) => {
    let made: { value: T } | undefined;
    return () => (made ??= { value: make() }).value;
  };
  const text = once(() => wholePageText(ctx, shown, first) ?? "");
  const savedText = once(() => (shown === saved ? text() : (wholePageText(ctx, saved, first) ?? "")));
  const reader = once(() => pageTextReader(input));
  const places = once(() => placesIn(JSON.parse(text()) as Record<string, unknown>));
  const version = versionPlace(first);
  return {
    get text() {
      return text();
    },
    get savedText() {
      return savedText();
    },
    version,
    read: (typed) => reader()(typed),
    // Only what is pasted is written anew, never what somebody types letter by letter.
    settle: (typed, before) =>
      (putIn(before, typed).includes('"widgets"') ? inOwnForm(typed, input) : undefined) ?? typed,
    placeOf: ({ id, model }) => {
      const same = places().cells.filter(({ cell }) => cell.id === id && cell.model === model);
      return (same.find(({ at }) => startsWith(at, version)) ?? same[0])?.at;
    },
  };
}
