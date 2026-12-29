/** The widgets to choose from: the often used ones, the others in groups, and the likeliest first once something is typed. */
import { describe, expect, it } from "vitest";
import { z } from "zod";
import type { AnyWidgetDefinition } from "@wirework/schema";
import { bestFirst, catalogOf } from "../widget-catalog";
import type { PaletteItem } from "../use-widget-palette";
import { box, counter, dial } from "./fixtures";

const item = (kind: string, title: string, description = "", like: AnyWidgetDefinition = counter): PaletteItem => ({
  type: `test-${kind}`,
  kind,
  title,
  description,
  definition: { ...like, type: `test-${kind}`, kind },
});
/** One that reads rows. */
const rows: AnyWidgetDefinition = { ...counter, io: { inputs: { rows: { description: "rows", value: z.unknown() } } } };

describe("the catalog", () => {
  it("shows the often used kinds first, in their own order, and only those the application has", () => {
    const items = [item("table", "Table", "", rows), item("rate", "Rate", "", dial), item("label", "Label")];
    expect(catalogOf(items).often.map(({ title }) => title)).toEqual(["Label", "Table"]);
  });

  it("puts every widget into one group, by its kind or by what it declares, and leaves no group empty", () => {
    const items = [
      item("statistic", "Statistic"),
      item("table", "Table", "", rows),
      item("star-map", "Star map", "", rows),
      item("switch", "Switch", "", dial),
      item("card", "Card", "", box),
      item("button", "Button"),
      { ...item("other", "Clock"), definition: counter },
    ];
    expect(catalogOf(items).groups.map(({ name, items }) => [name, items.map(({ title }) => title)])).toEqual([
      ["text", ["Statistic"]],
      ["tables", ["Table", "Star map"]],
      ["fields", ["Switch"]],
      ["boxes", ["Card"]],
      ["actions", ["Button"]],
      ["others", ["Clock"]],
    ]);
    expect(catalogOf([]).groups).toEqual([]);
  });
});

describe("the best match", () => {
  const titles = (items: PaletteItem[]) => items.map(({ title }) => title);
  const items = [
    item("text-editor", "Text editor", "Long texts, with formatting."),
    item("infinite-table", "Endless table", "Loads more rows as you scroll."),
    item("label", "Label", "A text, or a value of the page."),
    item("table", "Table", "Rows and columns."),
    item("filter-bar", "Filters", "Narrows the rows of a table."),
  ];

  it("is the widget of that name, for Enter takes the first", () => {
    expect(titles(bestFirst(items, "Table"))[0]).toBe("Table");
    expect(titles(bestFirst(items, " text editor "))[0]).toBe("Text editor");
  });

  it("is, for a word of many, the one most pages are made of", () => {
    expect(titles(bestFirst(items, "text"))[0]).toBe("Label");
  });

  it("goes from the name to its words to what the widget does", () => {
    const rest = items.filter(({ kind }) => !["label", "table"].includes(kind));
    expect(titles(bestFirst(rest, "table"))).toEqual(["Endless table", "Filters", "Text editor"]);
  });

  it("leaves them as they are while nothing is typed", () => {
    expect(bestFirst(items, "  ")).toEqual(items);
  });
});
