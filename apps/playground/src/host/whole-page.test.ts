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
import { DEMO_PAGES } from "@wirework/view-data-models-examples";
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
});
