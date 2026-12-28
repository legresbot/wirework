/**
 * The WHOLE PAGE as text (doc/ADR/0033-page-structure-as-text.md) for every page of this application: the application
 * is where the engine meets real pages, widgets and layout engines.
 */
import { describe, expect, it } from "vitest";
import {
  exportPageFile,
  importPageFile,
  pageFile,
  pageFileFindings,
  pageFileInPlace,
  type PageVersion,
} from "@wirework/engine";
import { DEFAULT_BUILDER_NAMING, type EditTarget } from "@wirework/builder";
import { pageTextReader, wholePageText } from "@wirework/builder/page-text";
import type { ViewModels } from "@wirework/schema";
import { DEMO_PAGES, type DemoPage } from "@wirework/view-data-models-examples";
import { pageViewModels } from "../pages";
import { boot } from "./boot";

// Nothing navigates while nothing is shown.
const application = boot({ navigator: { go: () => undefined } });

describe("the whole page as text", () => {
  it.each(DEMO_PAGES)("%s comes back as the page it was, whichever version stands first", (page) => {
    const viewModels = pageViewModels(page);
    const input = { ...application, viewModels };
    const versions: PageVersion[] = [
      ...Object.keys(viewModels.pages[page] ?? {}).map((view) => ({ view })),
      ...Object.entries(viewModels.roles ?? {}).flatMap(([role, entry]) =>
        Object.keys(entry.pages?.[page]?.templates ?? {}).map((view) => ({ role, view })),
      ),
    ];
    for (const first of versions) {
      const file = pageFileInPlace(input, page, first);
      expect(pageFileFindings(input, file)).toEqual([]);
      const back = importPageFile(input, page, JSON.stringify(file));
      if ("problem" in back) throw new Error(`${JSON.stringify(first)}: ${back.problem}`);
      expect(back.warnings).toEqual([]);
      expect({ ...back.viewModels, versions: viewModels.versions }).toEqual(viewModels);
    }
  });

  it.each(DEMO_PAGES)("nothing is wrong with what Export gives of %s either", (page) => {
    const input = { ...application, viewModels: pageViewModels(page) };
    const exported = pageFile(input, page);
    if (exported === undefined) throw new Error("no page");
    expect(pageFileFindings(input, JSON.parse(exportPageFile(exported)))).toEqual([]);
  });

  it("an action that another page made for itself is a mistake where it stands", () => {
    const input = { ...application, viewModels: pageViewModels("settings") };
    const text = JSON.stringify(pageFileInPlace(input, "settings"));
    const typed = text.replace('"call":"reset-counter"', '"call":"ai/describe"');
    expect(typed).not.toBe(text);
    const [found, ...others] = pageFileFindings(input, JSON.parse(typed));
    expect(found).toMatchObject({ fault: { kind: "of-page", name: "ai/describe", page: "ai" } });
    expect(found?.at.at(-1)).toBe("call");
    expect(others).toEqual([]);
  });

  it.each(DEMO_PAGES)(
    "%s is taken as it is written, for everyone and for each role, and changes where it is changed",
    (page) => {
      const trees = { viewModels: pageViewModels(page), userViewModels: {} };
      const targets: EditTarget[] = ["base", ...Object.keys(trees.viewModels.roles ?? {}).map((role) => ({ role }))];
      const view = Object.keys(trees.viewModels.pages[page] ?? {})[0] ?? "";
      const { registry, layoutEngines, actions, predicates, appearances, migrations } = application;
      for (const target of targets) {
        const roles = typeof target === "object" ? [target.role] : undefined;
        const ctx = {
          registry,
          layoutEngines,
          page,
          at: undefined,
          target,
          roles,
          naming: DEFAULT_BUILDER_NAMING,
          view,
        };
        const text = wholePageText(ctx, trees, { view }) ?? "";
        const checks = { actions, predicates, appearances, migrations, pieces: application.pieces };
        const read = pageTextReader({
          ctx: { ...ctx, migrations },
          shown: trees,
          past: [trees],
          saved: trees,
          first: { view },
          checks,
        });
        expect(read(text)).toEqual({});
        // The first words a person reads on the page, changed.
        const typed = text.replace(/"(label|text|title)": "(?=[A-Z])/, '"$1": "Really: ');
        expect(typed).not.toBe(text);
        const reading = read(typed);
        if (reading.problem !== undefined) throw new Error(JSON.stringify(reading.problem));
        const { viewModels } = reading.change?.op(trees) ?? trees;
        const [changed, ...more] = differentWords(trees.viewModels, viewModels);
        expect(more).toEqual([]);
        expect(changed?.is).toBe(changed?.was.replace('"', '"Really: '));
      }
    },
  );
});

describe("a name with a letter less", () => {
  /** Without the number a cell has in its layout. */
  const warned = (page: DemoPage, viewModels: ViewModels, text: string): string[] => {
    const imported = importPageFile({ ...application, viewModels }, page, text);
    return "warnings" in imported ? imported.warnings.map((words) => words.replace(/cell\[\d+\]/g, "")) : [];
  };

  it.each(DEMO_PAGES)("%s: is refused, or nothing that Import warns about", (page) => {
    const viewModels = pageViewModels(page);
    const trees = { viewModels, userViewModels: {} };
    const { registry, layoutEngines, actions, predicates, appearances, migrations } = application;
    const view = Object.keys(viewModels.pages[page] ?? {})[0] ?? "";
    const ctx = { registry, layoutEngines, page, at: undefined, target: "base" as const, roles: undefined, view };
    const input = {
      ctx: { ...ctx, naming: DEFAULT_BUILDER_NAMING },
      shown: trees,
      past: [trees],
      saved: trees,
      first: { view },
      checks: { actions, predicates, appearances, migrations, pieces: application.pieces },
    };
    const text = wholePageText(input.ctx, trees, { view }) ?? "";
    const read = pageTextReader(input);
    // What names something else in the page is what Import would only warn about; of all the others every tenth is tried.
    const names = [...text.matchAll(/"(?:view|template)": "[^"]+(?=")|"[\w/-]+(?=": \{)/g)];
    const others = [...text.matchAll(/"[^"\\]+(?=")/g)].filter((_, index) => index % 10 === 0);
    let taken = 0;
    for (const { 0: name, index } of [...names, ...others]) {
      const typed = text.slice(0, index + name.length - 1) + text.slice(index + name.length);
      if (read(typed).problem !== undefined) continue;
      taken += 1;
      expect(warned(page, viewModels, typed), name).toEqual([]);
    }
    expect(taken).toBeGreaterThan(0);
  });
});

/** The strings that differ between two trees of the same shape. */
function differentWords(before: unknown, after: unknown): { was: string; is: string }[] {
  const words = (value: unknown): string[] => JSON.stringify(value).match(/"(?:[^"\\]|\\.)*"/g) ?? [];
  const now = words(after);
  return words(before).flatMap((was, index) => (was === now[index] ? [] : [{ was, is: now[index] ?? "" }]));
}
