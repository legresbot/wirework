/**
 * What is wrong with a page file, and WHERE in it (doc/ADR/0033-page-structure-as-text.md, "The whole page"): for a
 * person who writes one, a misspelt word is found at its own place and named with the word that was meant. Boot
 * validation speaks of a tree, by locations of its own (validate.ts), and `importPageFile` answers whether a file goes
 * in at all; this says what somebody can do about it.
 *
 * It judges nothing by rules of its own: layouts are read by their engines, a widget's details by the widget's own
 * schema and the checks every page goes through (resolve.ts). What it adds is the place, and the words that nobody
 * reads: they are dropped without a sign where a schema takes what it does not know.
 *
 * Pure, and it takes any value: whatever somebody pasted.
 */
import {
  cellBaseSchema,
  getPath,
  isPlainObject,
  pageBindingsSchema,
  pageEvents,
  pageFileSchema,
  pageViewModelSchema,
  storePathSchema,
  validatorKeys,
  type AnyWidgetDefinition,
  type EventBindings,
  type Pieces,
  type Validator,
  type ViewModels,
  type When,
  type WhenMember,
  type WidgetEvents,
} from "@wirework/schema";
import { STANDARD_APPEARANCES } from "./appearances";
import { valueAt, type FilePath } from "./file-paths";
import { layoutsUnder } from "./given";
import { innerCellKey } from "./layers";
import { problemText } from "./messages";
import { MAX_LAYOUT_DEPTH } from "./nesting";
import { deepMerge } from "./paths";
import { ACTIONS, WIDGETS } from "./pieces";
import { STANDARD_PREDICATES, whenProblems } from "./predicates";
import { actionArguments, withDefaultReactions } from "./reactions";
import { contractProblems, type CheckRegistries, type ResolveCommon } from "./resolve";
import { hasTemplate } from "./trees";

/** The kinds of names a file uses that somebody has to have registered or declared. */
export type FileWord =
  | "word"
  | "widget"
  | "engine"
  | "action"
  | "event"
  | "input"
  | "field"
  | "condition"
  | "appearance"
  /** Of the page, by its name: what a role sees, and what it says of one alone. */
  | "version"
  | "role";

/** What is wrong, as a fact: a UI says it in its own words. */
export type FileFault =
  /** A name nobody knows — a key nobody reads, a widget or an action that is not registered — and the one it is nearly. */
  | { kind: "unknown"; what: FileWord; name: string; near?: string | undefined }
  /** One of a fixed set, and this is none of them. */
  | { kind: "choice"; choices: readonly string[]; near?: string | undefined }
  /** The widget's details are not in the file, and the page has none. */
  | { kind: "no-details" }
  /** The widget has no details of this name. */
  | { kind: "no-template"; name: string; has: readonly string[] }
  /** The same widget's details stand here and elsewhere, and are not the same. */
  | { kind: "two-details" }
  | { kind: "same-id"; id: string }
  /** A widget or an action that another page made for itself. */
  | { kind: "of-page"; name: string; page: string }
  /** Details of a widget that nothing on the page shows. */
  | { kind: "unused" }
  /** Details in a cell of a layout that a role puts inside a card: they are not read there, but under `widgets`. */
  | { kind: "details-elsewhere" }
  /** Something has to stand here, and there is nothing between the quotes. */
  | { kind: "empty" }
  /** A store path has to stand here, and this is none, or half of one. */
  | { kind: "no-path" }
  /** Whoever reads this place refuses it; in their words. */
  | { kind: "refused"; detail: string };

export interface FileFinding {
  at: FilePath;
  fault: FileFault;
  /** The cell it is in, as the settings of a role name it (`card-1/button`). */
  cell?: string | undefined;
  /** Says the same of the same place after the cells were moved: what was wrong with the page before is found by it. */
  same: string;
}

/** What the file is read with: the registries, and the page as it is — a widget's details may be there already. */
export type FileCheckInput = Pick<ResolveCommon, "registry" | "layoutEngines"> &
  CheckRegistries & {
    viewModels: ViewModels;
    /** Every role the application has; absent, any name is one. */
    knownRoles?: readonly string[] | undefined;
    /** The application's pieces, which know the page each is for (doc/ADR/0029-client-pages-in-pieces.md); absent, all are for every page. */
    pieces?: Pieces | undefined;
  };

/** What the schema says of a text that is no path. */
const NO_PATH = storePathSchema.safeParse(".").error?.issues[0]?.message;

type Cell = Record<string, unknown>;
interface PlacedCell {
  cell: Cell & { id: string; widget: string; model: string; template: string };
  at: FilePath;
}
/** A widget's template map as the file holds it, and where. */
interface Details {
  held: Record<string, unknown>;
  at: FilePath;
}

const NESTED = "templates";
/** A key no object of a page has: JSON makes a property of it, and an assignment something else. */
const NEVER = "__proto__";

const isCell = (value: unknown): value is PlacedCell["cell"] => cellBaseSchema.safeParse(value).success;

/** How many slips lie between two words: a letter wrong, missing, too many, or two that changed places. */
function distance(a: string, b: string): number {
  const rows: number[][] = [Array.from({ length: b.length + 1 }, (_, index) => index)];
  const far = (i: number, j: number) => rows[i]?.[j] ?? 0;
  for (let i = 1; i <= a.length; i += 1) {
    rows.push([i]);
    for (let j = 1; j <= b.length; j += 1) {
      const swapped = i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1];
      rows[i]?.push(
        Math.min(
          far(i - 1, j) + 1,
          far(i, j - 1) + 1,
          far(i - 1, j - 1) + (a[i - 1] === b[j - 1] ? 0 : 1),
          ...(swapped ? [far(i - 2, j - 2) + 1] : []),
        ),
      );
    }
  }
  return far(a.length, b.length);
}

/** The known name that was probably meant: one or two letters away, a longer one a few more. */
export function nearest(name: string, known: readonly string[]): string | undefined {
  const [best] = known
    .map((candidate) => ({ candidate, far: distance(name.toLowerCase(), candidate.toLowerCase()) }))
    .filter(({ candidate, far }) => far <= Math.max(1, Math.floor(Math.min(name.length, candidate.length) / 3)))
    .sort((a, b) => a.far - b.far);
  return best?.candidate;
}

/** A layout or a template as a tree holds it: what is nested in its cells taken out, every place the same. */
function plain(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(plain);
  if (!isPlainObject(value)) return value;
  const { [NESTED]: nested, ...rest } = value;
  const held = isCell(value) && isPlainObject(nested) ? rest : value;
  return Object.fromEntries(Object.entries(held).map(([key, item]) => [key, plain(item)]));
}

/** The keys of `said` that `taken` has not, each with its path: what a schema leaves out. What it adds is no loss. */
function dropped(said: unknown, taken: unknown, at: FilePath = []): FilePath[] {
  if (Array.isArray(said)) {
    const kept: unknown[] = Array.isArray(taken) ? taken : [];
    return said.flatMap((item, index) => dropped(item, kept[index], [...at, index]));
  }
  if (!isPlainObject(said) || !isPlainObject(taken)) return [];
  return Object.entries(said).flatMap(([key, value]) =>
    Object.hasOwn(taken, key) ? dropped(value, taken[key], [...at, key]) : [[...at, key]],
  );
}

/** Every key of a value named as given, with its path. */
const keysNamed = (value: unknown, name: string, at: FilePath = []): FilePath[] =>
  Array.isArray(value)
    ? value.flatMap((item, index) => keysNamed(item, name, [...at, index]))
    : isPlainObject(value)
      ? Object.entries(value).flatMap(([key, item]) => [
          ...(key === name ? [[...at, key]] : []),
          ...keysNamed(item, name, [...at, key]),
        ])
      : [];

/** The path as far as the value has it: something that is missing is missing at what should hold it. */
const standing = (value: unknown, path: FilePath): FilePath => {
  const missing = path.findIndex((_, index) => valueAt(value, path.slice(0, index + 1)) === undefined);
  return missing === -1 ? path : path.slice(0, missing);
};

/** The cells of ONE layout with their places; not what is nested in them. */
function cellsAt(value: unknown, at: FilePath): PlacedCell[] {
  if (Array.isArray(value)) return value.flatMap((item, index) => cellsAt(item, [...at, index]));
  if (!isPlainObject(value)) return [];
  const own = isCell(value);
  const inner = Object.entries(value).flatMap(([key, item]) =>
    own && key === NESTED ? [] : cellsAt(item, [...at, key]),
  );
  return own ? [{ cell: value, at }, ...inner] : inner;
}

/** A zod issue, as far as it is read here. */
interface Issue {
  code?: string;
  path: readonly (string | number)[];
  message: string;
  keys?: readonly string[];
  options?: readonly unknown[];
  received?: unknown;
  unionErrors?: readonly { issues: readonly Issue[] }[];
}
const issuesOf = (cause: unknown): readonly Issue[] | undefined => {
  const issues = (cause as { issues?: unknown } | null)?.issues;
  return Array.isArray(issues) ? (issues as Issue[]) : undefined;
};
/** Of a choice between shapes, what is wrong with the one that fits best: the fewest complaints, the deepest place. */
const told = (issue: Issue): readonly Issue[] => {
  const [best] = [...(issue.unionErrors ?? [])].sort(
    (a, b) => a.issues.length - b.issues.length || (b.issues[0]?.path.length ?? 0) - (a.issues[0]?.path.length ?? 0),
  );
  return best === undefined ? [issue] : best.issues.flatMap(told);
};

/** Everything found in one file. */
class FileCheck {
  readonly findings: FileFinding[] = [];
  /** The details the file holds, by the model they are of. */
  readonly details = new Map<string, Details>();
  /** The widget a model is shown by, from the first cell that names it. */
  readonly shownBy = new Map<string, string>();
  private readonly checked = new Set<string>();
  /** The cells of the page by the key a role's settings use: in each version there may be another one of the name. */
  private readonly cells = new Map<string, PlacedCell["cell"][]>();

  constructor(
    private readonly input: FileCheckInput,
    private readonly file: Record<string, unknown>,
  ) {}

  report(at: FilePath, fault: FileFault, inside?: { cell: string; at: FilePath }): void {
    const tail = inside === undefined ? at : at.slice(inside.at.length);
    // What there is besides may change, and the mistake is the one it was.
    const facts = { ...fault, near: undefined, has: undefined };
    const same = JSON.stringify([facts, inside?.cell, tail]);
    if (this.findings.some((found) => found.same === same && found.at.join() === at.join())) return;
    this.findings.push({ at, fault, same, ...(inside === undefined ? {} : { cell: inside.cell }) });
  }

  private unknown(
    at: FilePath,
    what: FileWord,
    known: readonly string[],
    inside?: { cell: string; at: FilePath },
  ): void {
    const last = at.at(-1);
    const held = what === "word" || what === "event" || what === "input" ? last : valueAt(this.file, at);
    const name = String(held);
    this.report(at, { kind: "unknown", what, name, near: nearest(name, known) }, inside);
  }

  /** Said of a widget or an action that is another page's own. */
  private ownOf(sort: string, name: string, at: FilePath, inside?: { cell: string; at: FilePath }): void {
    const scope = this.input.pieces?.scopeOf(sort, name);
    if (scope === undefined || !("page" in scope) || scope.page === this.file["page"]) return;
    this.report(at, { kind: "of-page", name, page: scope.page }, inside);
  }

  /** What a schema says of a value that stands `at` a place. `known` answers which keys that place has. */
  private refusals(
    cause: unknown,
    at: FilePath,
    inside?: { cell: string; at: FilePath },
    known: (path: FilePath) => { what: FileWord; keys: readonly string[] } = () => ({ what: "word", keys: [] }),
  ): void {
    const issues = issuesOf(cause);
    if (issues === undefined) return this.report(at, { kind: "refused", detail: problemText(cause) }, inside);
    for (const issue of issues.flatMap(told)) {
      const place = [...at, ...issue.path];
      if (issue.code === "unrecognized_keys") {
        const { what, keys } = known(issue.path);
        for (const key of issue.keys ?? []) this.unknown([...place, key], what, keys, inside);
      } else if (issue.code === "invalid_enum_value" && Array.isArray(issue.options)) {
        const choices = issue.options.map(String);
        this.report(place, { kind: "choice", choices, near: nearest(String(issue.received), choices) }, inside);
      } else this.refusal(place, issue.message, inside);
    }
  }

  /** What is refused at a place, or at what should hold it: no name at all, one that no action can have, or in the schema's own words. */
  refusal(place: FilePath, message: string, inside?: { cell: string; at: FilePath }): void {
    const { actions } = this.input;
    const at = standing(this.file, place);
    const missing = place.slice(at.length).join(".");
    const held = valueAt(this.file, at);
    if (missing !== "") this.report(at, { kind: "refused", detail: `${missing}: ${message}` }, inside);
    else if (held === "") this.report(at, { kind: "empty" }, inside);
    else if (at.at(-1) === "call" && typeof held === "string" && actions !== undefined) {
      this.unknown(at, "action", actions.keys(), inside);
    } else this.report(at, message === NO_PATH ? { kind: "no-path" } : { kind: "refused", detail: message }, inside);
  }

  /**
   * Every widget's details and the cells that show it, before anything is judged: a cell may name what stands later.
   * `carries` is whether a cell can hold them there: in a layout among a role's settings it cannot.
   */
  gather(value: unknown, at: FilePath, carries = true): void {
    if (Array.isArray(value)) return value.forEach((item, index) => this.gather(item, [...at, index], carries));
    if (!isPlainObject(value)) return;
    if (isCell(value)) {
      if (!this.shownBy.has(value.model)) this.shownBy.set(value.model, value.widget);
      const nested = value[NESTED];
      if (nested !== undefined && !carries) this.report([...at, NESTED], { kind: "details-elsewhere" });
      else if (isPlainObject(nested)) this.hold(value.model, { held: nested, at: [...at, NESTED] });
    }
    for (const [key, item] of Object.entries(value)) this.gather(item, [...at, key], carries);
  }

  hold(model: string, details: Details): void {
    const before = this.details.get(model);
    if (before === undefined) this.details.set(model, details);
    else if (JSON.stringify(plain(before.held)) !== JSON.stringify(plain(details.held))) {
      this.report(details.at, { kind: "two-details" });
    }
  }

  /** A widget's details, from the file or as the page has them. */
  private detailsOf({ model }: PlacedCell["cell"]): Record<string, unknown> | undefined {
    const held = this.details.get(model)?.held ?? getPath(this.input.viewModels, model);
    return isPlainObject(held) ? held : undefined;
  }

  layout(raw: unknown, at: FilePath, above?: { key: string; path: string }, depth = 0): void {
    const { layoutEngines, registry } = this.input;
    const core = pageViewModelSchema.safeParse(raw);
    if (!core.success) return this.refusals(core.error, at);
    const engine = layoutEngines.get(core.data.engine);
    if (engine === undefined) return this.unknown([...at, "engine"], "engine", layoutEngines.keys());
    const said = plain(raw);
    const placed = cellsAt(raw, at);
    const cellOf = (path: FilePath) =>
      placed.filter((candidate) => candidate.at.every((step, index) => path[index] === step)).at(-1);
    const keyOf = (id: string) => (above === undefined ? id : innerCellKey(above.key, above.path, id));
    const insideOf = (path: FilePath) => {
      const cell = cellOf(path);
      return cell === undefined ? undefined : { cell: keyOf(cell.cell.id), at: cell.at };
    };
    let template: unknown;
    try {
      template = engine.template.parse(said);
    } catch (error) {
      for (const issue of issuesOf(error)?.flatMap(told) ?? []) {
        this.refusals({ issues: [issue] }, at, insideOf([...at, ...issue.path]));
      }
      if (issuesOf(error) === undefined) this.refusals(error, at);
      return;
    }
    const words = [...Object.keys(cellBaseSchema.shape), NESTED];
    const others = [...new Set([...words, ...placed.flatMap(({ cell }) => Object.keys(cell))])];
    for (const path of dropped(said, template)) {
      const place = [...at, ...path];
      const known = others.filter((word) => word !== path.at(-1));
      this.unknown(place, "word", known, insideOf(place));
    }
    for (const detail of engine.validate?.(template) ?? []) this.report(at, { kind: "refused", detail });

    const ids = new Set<string>();
    for (const { cell, at: place } of placed) {
      const { id, widget, model, template: name } = cell;
      const inside = { cell: keyOf(id), at: place };
      if (ids.has(id)) this.report([...place, "id"], { kind: "same-id", id }, inside);
      ids.add(id);
      this.cells.set(inside.cell, [...(this.cells.get(inside.cell) ?? []), cell]);
      const definition = registry.get(widget);
      if (definition === undefined) this.unknown([...place, "widget"], "widget", registry.keys(), inside);
      this.ownOf(WIDGETS.sort, widget, [...place, "widget"], inside);
      const details = this.details.get(model);
      const held = this.detailsOf(cell);
      if (held === undefined) this.report([...place, "model"], { kind: "no-details" }, inside);
      else if (!hasTemplate(held, name)) {
        this.report([...place, "template"], { kind: "no-template", name, has: Object.keys(held) }, inside);
      }
      if (details === undefined || definition === undefined) continue;
      if (this.checked.has(model)) {
        this.nameWithin(definition, details, inside.cell, depth);
        continue;
      }
      this.checked.add(model);
      for (const [key, value] of Object.entries(details.held)) {
        // `null` is no template to anybody: the page is asked for another one.
        if (value != null) this.widget(definition, value, [...details.at, key], inside, depth);
      }
    }
  }

  /** A card that is shown a second time: nothing in it is judged again, and a role's settings know its cells by this one's key. */
  private nameWithin(definition: AnyWidgetDefinition, { held, at }: Details, above: string, depth: number): void {
    if (depth + 1 >= MAX_LAYOUT_DEPTH) return;
    for (const raw of Object.values(held)) {
      for (const setting of definition.contains ?? []) {
        for (const { path, template } of layoutsUnder(setting, raw)) {
          for (const { cell } of cellsAt(template, at)) {
            const key = innerCellKey(above, path, cell.id);
            this.cells.set(key, [...(this.cells.get(key) ?? []), cell]);
            const [inner, details] = [this.input.registry.get(cell.widget), this.details.get(cell.model)];
            if (inner !== undefined && details !== undefined) this.nameWithin(inner, details, key, depth + 1);
          }
        }
      }
    }
  }

  /** One template of a widget, by the widget's own schema and by what every page is held to; then the layouts in it. */
  private widget(
    definition: AnyWidgetDefinition,
    raw: unknown,
    at: FilePath,
    inside: { cell: string; at: FilePath },
    depth: number,
  ): void {
    this.settings(definition, plain(raw), at, inside);
    for (const setting of definition.contains ?? []) {
      for (const { path, template } of layoutsUnder(setting, raw)) {
        const place = [...at, ...path.split(".").map((step) => (/^\d+$/.test(step) ? Number(step) : step))];
        if (depth + 1 < MAX_LAYOUT_DEPTH) this.layout(template, place, { key: inside.cell, path }, depth + 1);
        else {
          this.report(place, { kind: "refused", detail: `layouts nested too deep (at most ${MAX_LAYOUT_DEPTH})` });
        }
      }
    }
  }

  private settings(
    definition: AnyWidgetDefinition,
    said: unknown,
    at: FilePath,
    inside: { cell: string; at: FilePath },
  ): void {
    const { actions, predicates, appearances } = this.input;
    const events = definition.events as WidgetEvents;
    const keys = validatorKeys(definition.viewModel) ?? [];
    const known = (path: FilePath): { what: FileWord; keys: readonly string[] } =>
      path.length === 0
        ? { what: "word", keys }
        : path.length === 1 && path[0] === "on"
          ? { what: "event", keys: Object.keys(events) }
          : path.length === 1 && path[0] === "inputs"
            ? { what: "input", keys: Object.keys(definition.io.inputs) }
            : { what: "word", keys: [] };
    let parsed: unknown;
    try {
      parsed = definition.viewModel.parse(said);
    } catch (error) {
      return this.refusals(error, at, inside, known);
    }
    for (const path of dropped(said, parsed)) this.unknown([...at, ...path], "word", keys, inside);
    const before = this.findings.length;
    const vm = parsed as { on?: Partial<EventBindings>; when?: When } | null;
    this.reactions(vm?.on ?? {}, (event) => events[event]?.payload, [...at, "on"], inside);
    const tests = predicates ?? STANDARD_PREDICATES;
    for (const [index, member] of (vm?.when ?? []).entries()) {
      this.condition(member, [...at, "when", index], tests.keys(), inside);
      const detail = whenProblems([member], predicates);
      if (this.findings.length === before && detail !== undefined) {
        this.report([...at, "when", index], { kind: "refused", detail: detail.replace(/^when\[0\] ?/, "") }, inside);
      }
    }
    const names = (appearances ?? STANDARD_APPEARANCES).keys();
    for (const key of ["appear", "disappear"]) {
      const name = (parsed as Record<string, unknown> | null)?.[key];
      if (typeof name === "string" && !names.includes(name)) this.unknown([...at, key], "appearance", names, inside);
    }
    // Whatever else the page is held to: in the words boot validation has for it.
    const detail = contractProblems(definition, withDefaultReactions(definition, parsed), {
      actions,
      predicates,
      appearances,
    });
    if (detail !== undefined && this.findings.length === before) this.report(at, { kind: "refused", detail }, inside);
  }

  private condition(
    member: WhenMember,
    at: FilePath,
    names: readonly string[],
    inside: { cell: string; at: FilePath },
  ): void {
    if ("expression" in member) return;
    const tests = "any" in member ? member.any.map((test, index) => ({ test, at: [...at, "any", index] })) : undefined;
    for (const { test, at: place } of tests ?? ("is" in member ? [{ test: member, at }] : [])) {
      if (!names.includes(test.is)) this.unknown([...place, "is"], "condition", names, inside);
    }
  }

  reactions(
    on: Partial<EventBindings>,
    payloadOf: (event: string) => Validator<unknown> | undefined,
    at: FilePath,
    inside?: { cell: string; at: FilePath },
  ): void {
    const { actions } = this.input;
    for (const [event, reactions] of Object.entries(on)) {
      const payload = payloadOf(event);
      const fields = payload === undefined ? undefined : validatorKeys(payload);
      for (const [index, reaction] of (reactions ?? []).entries()) {
        const place = [...at, event, index];
        if (!("call" in reaction)) {
          const head = reaction.from?.split(".")[0];
          if (head !== undefined && fields !== undefined && !fields.includes(head)) {
            this.unknown([...place, "from"], "field", fields, inside);
          }
          continue;
        }
        if (actions === undefined) continue;
        const action = actions.get(reaction.call);
        if (action === undefined) {
          this.unknown([...place, "call"], "action", actions.keys(), inside);
          continue;
        }
        this.ownOf(ACTIONS.sort, reaction.call, [...place, "call"], inside);
        try {
          actionArguments(action, reaction.with);
        } catch (error) {
          const given = standing(this.file, [...place, "with"]);
          const cause = (error as { cause?: unknown }).cause ?? error;
          this.refusals(cause, given, inside, () => ({
            what: "word",
            keys: action.params === undefined ? [] : (validatorKeys(action.params) ?? []),
          }));
        }
      }
    }
  }

  /** What a role sees and what it says of the page's versions, by their names. */
  role(role: string, { view, viewCells }: { view?: unknown; viewCells?: unknown }): void {
    const { knownRoles } = this.input;
    const at = ["roles", role];
    if (knownRoles !== undefined && !knownRoles.includes(role)) {
      this.report(at, { kind: "unknown", what: "role", name: role, near: nearest(role, knownRoles) });
    }
    const versionsOf = (holder: unknown): string[] => {
      const templates = valueAt(holder, ["templates"]);
      return isPlainObject(templates) ? Object.keys(templates) : [];
    };
    const own = [...versionsOf(this.file), ...versionsOf(valueAt(this.file, at))];
    // Somebody who has several roles sees the versions of each: whether that helps this one is not judged here.
    const roles = this.file["roles"];
    const all = new Set([...own, ...Object.values(isPlainObject(roles) ? roles : {}).flatMap(versionsOf)]);
    const version = (name: string, place: FilePath) => {
      if (!all.has(name)) this.report(place, { kind: "unknown", what: "version", name, near: nearest(name, own) });
    };
    if (typeof view === "string") version(view, [...at, "view"]);
    if (isPlainObject(viewCells)) for (const name of Object.keys(viewCells)) version(name, [...at, "viewCells", name]);
  }

  /** What a role says of the page's cells: which details of a widget, settings over them, and layouts put inside a card. */
  overlays(cells: unknown, at: FilePath): void {
    if (!isPlainObject(cells)) return;
    // What is inside a card is known once the card is, and its key is the longer one.
    for (const [key, entry] of Object.entries(cells).sort(([one], [other]) => one.length - other.length)) {
      if (!isPlainObject(entry)) continue;
      const { view, settings } = entry;
      const placed = this.cells.get(key) ?? [];
      const inside = { cell: key, at: [...at, key] };
      /** The cell of this key that has details of a name; said at the place, when there is none. */
      const cellWith = (name: string, place: FilePath): PlacedCell["cell"] | undefined => {
        const found = placed.find((cell) => hasTemplate(this.detailsOf(cell), name));
        const held = placed.map((cell) => this.detailsOf(cell)).find((details) => details !== undefined);
        if (found === undefined && held !== undefined) {
          this.report(place, { kind: "no-template", name, has: Object.keys(held) }, inside);
        }
        return found;
      };
      if (typeof view === "string") cellWith(view, [...at, key, "view"]);
      for (const [name, said] of Object.entries(isPlainObject(settings) ? settings : {})) {
        const place = [...at, key, "settings", name];
        const cell = cellWith(name, place);
        const definition = cell === undefined ? undefined : this.input.registry.get(cell.widget);
        if (cell === undefined || definition === undefined || !isPlainObject(said)) continue;
        const under = plain(this.detailsOf(cell)?.[name]);
        try {
          definition.viewModel.parse(under);
        } catch {
          // Wrong without the role's settings: said where the widget's details stand.
          continue;
        }
        try {
          const merged = definition.viewModel.parse(deepMerge(under, said));
          for (const path of dropped(said, merged)) {
            this.unknown([...place, ...path], "word", validatorKeys(definition.viewModel) ?? [], inside);
          }
        } catch (error) {
          this.refusals(error, place, inside, () => ({
            what: "word",
            keys: validatorKeys(definition.viewModel) ?? [],
          }));
        }
        for (const setting of definition.contains ?? []) {
          for (const { path, template } of layoutsUnder(setting, said)) {
            const steps = path.split(".").map((step) => (/^\d+$/.test(step) ? Number(step) : step));
            this.layout(template, [...place, ...steps], { key, path }, 1);
          }
        }
      }
    }
  }
}

/** What is wrong with a page file, in the order it is read; nothing for one that says what this application has. */
export function pageFileFindings(input: FileCheckInput, value: unknown): readonly FileFinding[] {
  const file = isPlainObject(value) ? value : {};
  const check = new FileCheck(input, file);
  for (const at of keysNamed(value, NEVER)) check.report(at, { kind: "unknown", what: "word", name: NEVER });
  if (check.findings.length > 0) return check.findings;
  const parsed = pageFileSchema.safeParse(value);
  if (!parsed.success) {
    for (const issue of parsed.error.issues as readonly Issue[]) {
      for (const { path, keys, message } of told(issue)) {
        if (keys === undefined) check.refusal(path, message);
        else for (const key of keys) check.report([...path, key], { kind: "unknown", what: "word", name: key });
      }
    }
    return check.findings;
  }
  const words = Object.keys(pageFileSchema.shape);
  for (const path of dropped(value, parsed.data)) {
    const name = String(path.at(-1));
    check.report(path, { kind: "unknown", what: "word", name, near: nearest(name, path.length === 1 ? words : []) });
  }

  const { templates, roles = {}, widgets, on } = parsed.data;
  // In the file's own order: the first cell that carries a widget's details is the one they are looked for in.
  for (const part of Object.keys(file)) {
    if (part === "templates") check.gather(templates, [part]);
    if (part !== "roles") continue;
    for (const [role, held] of Object.entries(roles)) {
      for (const [key, value] of Object.entries(held)) check.gather(value, [part, role, key], key === "templates");
    }
  }
  for (const [model, held] of Object.entries(widgets)) {
    check.gather(held, ["widgets", model]);
    check.hold(model, { held, at: ["widgets", model] });
  }
  for (const model of Object.keys(widgets)) {
    if (!check.shownBy.has(model)) check.report(["widgets", model], { kind: "unused" });
  }
  for (const [view, layout] of Object.entries(templates)) check.layout(layout, ["templates", view]);
  for (const [role, held] of Object.entries(roles)) {
    for (const [view, layout] of Object.entries(held.templates ?? {})) {
      check.layout(layout, ["roles", role, "templates", view]);
    }
  }
  for (const [role, held] of Object.entries(roles)) {
    check.role(role, held);
    check.overlays(held.cells, ["roles", role, "cells"]);
    for (const [view, cells] of Object.entries(held.viewCells ?? {})) {
      check.overlays(cells, ["roles", role, "viewCells", view]);
    }
  }
  if (on !== undefined) {
    const load = pageBindingsSchema.safeParse(on);
    if (load.success) {
      const payloads = pageEvents as WidgetEvents;
      check.reactions(load.data as Partial<EventBindings>, (event) => payloads[event]?.payload, ["on"]);
    }
  }
  return check.findings;
}
