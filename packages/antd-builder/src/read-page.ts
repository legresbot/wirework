/**
 * The WHOLE PAGE's text (doc/ADR/0033-page-structure-as-text.md) as a person reads it: its widgets by the names they
 * have on the page, its versions and what each role sees by what the bar calls them, and which of these are put away
 * when the text opens. The text itself holds none of these words. Loaded with the editor.
 */
import { cellBaseSchema, isPlainObject } from "@wirework/schema";
import type { CellBase } from "@wirework/schema";
import type { PlaceName, TextPath } from "@wirework/text-editor/components";
import { filled, viewTitle, type CustomizeTexts } from "./customize-texts";
import type { StructureLabels } from "./structure-texts";
import { widgetTitle, type CellTitle } from "./widget-words";

/** A widget where the text has it. */
export interface PlacedWidget {
  at: TextPath;
  cell: CellBase;
  /** What it reads, does and is set to; undefined where the text says that nowhere. */
  details: Record<string, unknown> | undefined;
  /** Where that stands: in this place, or in another one before or after it. */
  from: "here" | "above" | "below";
}

/** A version of the page, or everything one role sees. */
interface PagePart {
  at: TextPath;
  role?: string;
  version?: string;
}

export interface ReadPage {
  value: Record<string, unknown>;
  widgets: readonly PlacedWidget[];
  parts: readonly PagePart[];
}

const entriesOf = (value: unknown): [string, unknown][] => (isPlainObject(value) ? Object.entries(value) : []);
const cellAt = (value: unknown): CellBase | undefined => {
  const cell = isPlainObject(value) ? cellBaseSchema.safeParse(value) : undefined;
  return cell?.success === true ? cell.data : undefined;
};

function widgetsIn(page: Record<string, unknown>): PlacedWidget[] {
  const cells: { at: TextPath; cell: CellBase }[] = [];
  /** A model's details, and the number of the cell they stand in — or a number between two, where they stand in none. */
  const details = new Map<string, { held: Record<string, unknown>; at: number }>();
  const hold = (model: string, held: unknown, at: number) => {
    if (isPlainObject(held) && !details.has(model)) details.set(model, { held, at });
  };
  const visit = (value: unknown, at: TextPath): void => {
    if (Array.isArray(value)) return value.forEach((item, index) => visit(item, [...at, index]));
    if (!isPlainObject(value)) return;
    const cell = cellAt(value);
    if (cell !== undefined) {
      cells.push({ at, cell });
      hold(cell.model, value["templates"], cells.length - 1);
    }
    for (const [key, held] of Object.entries(value)) visit(held, [...at, key]);
  };
  for (const [part, held] of Object.entries(page)) {
    if (part === "widgets")
      for (const [model, templates] of entriesOf(held)) hold(model, templates, cells.length - 0.5);
    visit(held, [part]);
  }
  return cells.map(({ at, cell }, index) => {
    const found = details.get(cell.model);
    const template = found?.held[cell.template];
    return {
      at,
      cell,
      details: isPlainObject(template) ? template : undefined,
      from: found === undefined || found.at === index ? "here" : found.at < index ? "above" : "below",
    };
  });
}

function partsOf(page: Record<string, unknown>): PagePart[] {
  const versions = (held: unknown, at: TextPath, role?: string): PagePart[] =>
    entriesOf(isPlainObject(held) ? held["templates"] : undefined).map(([version]) => ({
      at: [...at, "templates", version],
      version,
      ...(role === undefined ? {} : { role }),
    }));
  return [
    ...versions(page, []),
    ...entriesOf(page["roles"]).flatMap(([role, held]) => [
      { at: ["roles", role], role },
      ...versions(held, ["roles", role], role),
    ]),
  ];
}

/** A text of the whole page, read; undefined while it is not one. */
export function readPage(text: string): ReadPage | undefined {
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    return undefined;
  }
  return isPlainObject(value) ? { value, widgets: widgetsIn(value), parts: partsOf(value) } : undefined;
}

export interface NamingWords {
  texts: CustomizeTexts;
  labels: StructureLabels;
  cellTitle: CellTitle;
}

/** What a widget is called: by its own words, wherever the text has them. */
export const nameOf = ({ cell, details }: PlacedWidget, { cellTitle }: Pick<NamingWords, "cellTitle">): string =>
  cellTitle(cell.id, { widget: cell.widget, viewModel: details });

/** The names that are drawn in the text: each widget's with its kind, or where its details stand, and each part's. */
export function namesIn({ widgets, parts }: ReadPage, words: NamingWords): PlaceName[] {
  const { texts, labels } = words;
  const notes = { above: labels.detailsAbove, below: labels.detailsBelow };
  return [
    ...parts.map(({ at, role, version }) => ({
      at,
      name:
        version === undefined
          ? filled(labels.roleSees, { role: role ?? "" })
          : viewTitle(
              role === undefined ? { kind: "base", name: version } : { kind: "role", role, name: version },
              texts,
            ),
    })),
    ...widgets.map((widget) => ({
      at: widget.at,
      name: nameOf(widget, words),
      ...(widget.from === "here"
        ? { note: widgetTitle(widget.cell.widget) }
        : { note: notes[widget.from], quiet: true }),
    })),
  ];
}

const startsWith = (path: TextPath, start: TextPath): boolean => start.every((step, index) => path[index] === step);

/** What is put away when the text opens: every version and every role but the one that is changed. */
export const putAwayFirst = ({ parts }: ReadPage, changed: TextPath): TextPath[] =>
  parts
    .map(({ at }) => at)
    .filter((at) => !startsWith(changed, at))
    // What a role sees goes as one: opened, its versions are open.
    .filter((at, _, away) => !away.some((other) => other !== at && startsWith(at, other)));

/** What stands for lines that are put away: how many widgets are in them. */
export function putAwayWords(names: readonly PlaceName[], widgets: readonly PlacedWidget[], labels: StructureLabels) {
  const places = new Set(widgets.map(({ at }) => at));
  const count = names.filter(({ at }) => places.has(at)).length;
  if (count === 0) return undefined;
  return filled(count === 1 ? labels.widgetPutAway : labels.widgetsPutAway, { count: String(count) });
}
