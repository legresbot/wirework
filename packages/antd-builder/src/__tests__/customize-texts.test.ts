/**
 * The bar's words made from facts: a refusal is a code with its facts, and the text's slots are filled from them — a
 * word as it is, a list with commas between —; a view is called what it is to a person, never the name an edit gave
 * it; and "Back to the original" says a sentence for each thing that goes.
 */
import { describe, expect, it } from "vitest";
import type { PageTextFault } from "@wirework/builder";
import {
  counted,
  DEFAULT_CUSTOMIZE_TEXTS,
  forAudience,
  isViewTitle,
  originalTexts,
  structureProblemText,
  textsOf,
  viewProblemText,
  viewTitle,
} from "../customize-texts";
import { DEFAULT_STRUCTURE_LABELS } from "../structure-texts";
import { DEFAULT_ADD_LOCK_TEXTS } from "../widget-words";

describe("counted", () => {
  const { unsaved, unsavedMany, discardTitle, discardTitleMany, deleteTextUnsaved, deleteTextUnsavedMany } =
    DEFAULT_CUSTOMIZE_TEXTS.labels;

  it("says one, and says more than one", () => {
    expect(counted(1, unsaved, unsavedMany)).toBe("1 change, not saved yet.");
    expect(counted(3, discardTitle, discardTitleMany)).toBe("Discard 3 unsaved changes?");
  });

  it("says no number where another one is said beside it", () => {
    expect(counted(undefined, unsaved, unsavedMany)).toBe("Changes, not saved yet.");
    expect(counted(undefined, discardTitle, discardTitleMany)).toBe("Discard unsaved changes?");
    expect(counted(undefined, deleteTextUnsaved, deleteTextUnsavedMany)).toContain("and the unsaved changes of your");
  });
});

describe("viewProblemText", () => {
  it("fills a problem's facts into its words", () => {
    expect(viewProblemText({ kind: "name-taken", name: "compact" }, DEFAULT_CUSTOMIZE_TEXTS)).toBe(
      'There is already a version named "compact"',
    );
    expect(viewProblemText({ kind: "not-a-layout", detail: "card-1: view" }, DEFAULT_CUSTOMIZE_TEXTS)).toBe(
      "This file holds more than a layout, so it is not imported: card-1: view",
    );
  });

  it("says a list of facts with commas between", () => {
    const text = viewProblemText({ kind: "inner-layouts", containers: ["card-1", "tabs-1"] }, DEFAULT_CUSTOMIZE_TEXTS);
    expect(text).toContain("its own layouts inside card-1, tabs-1,");
    expect(text).toContain("Choose “Only me” or a role");
  });

  it("says a problem without facts as it is", () => {
    expect(viewProblemText({ kind: "empty-name" }, DEFAULT_CUSTOMIZE_TEXTS)).toBe("Give the version a name");
  });
});

describe("structureProblemText", () => {
  const said = (fault: PageTextFault, texts = DEFAULT_CUSTOMIZE_TEXTS) =>
    structureProblemText({ kind: "in-page", fault, at: [] }, texts);

  it("says what is wrong in the text of the whole page, and the word that was probably meant", () => {
    const misspelt = { kind: "unknown", what: "action", name: "reset-countr" } as const;
    expect(said(misspelt)).toBe("There is no action “reset-countr”.");
    expect(said({ ...misspelt, near: "reset-counter" })).toBe(
      "There is no action “reset-countr”. Did you mean “reset-counter”?",
    );
    expect(said({ kind: "choice", choices: ["primary", "link"] })).toBe("This is one of primary, link.");
    expect(said({ kind: "refused", detail: "x: Required" })).toBe("This cannot be used here: x: Required");
    expect(said({ kind: "fixed", what: "engine", is: "flex-rows" })).toContain('It has to be "flex-rows".');
    expect(said({ kind: "fixed", what: "versions", is: undefined })).toBe(
      "“versions” cannot be changed here. It has to be none.",
    );
  });

  it("says where another's part is changed, in the words of the entry there — also a host's own", () => {
    expect(said({ kind: "not-yours" })).toContain("choose “Customize for everyone”");
    expect(said({ kind: "not-yours", role: "admin" })).toBe(
      "People with the admin role see this. To change it, save or discard first, then choose “Customize for the admin role”.",
    );
    const texts = textsOf({ customizeFor: { role: "Change it for {role}" } });
    expect(said({ kind: "not-yours", role: "qa" }, texts)).toContain("choose “Change it for qa”");
  });
});

describe("textsOf", () => {
  it("lays a host's words over the defaults, one by one in every group", () => {
    const texts = textsOf({ addRole: "Neue Rolle…", labels: { undo: "Zurück" }, done: { rename: "Umbenannt" } });
    expect(texts.addRole).toBe("Neue Rolle…");
    expect(texts.labels.undo).toBe("Zurück");
    expect(texts.labels.discard).toBe(DEFAULT_CUSTOMIZE_TEXTS.labels.discard);
    expect(texts.done.rename).toBe("Umbenannt");
    // A host that worded what is done before there was "Back to the original" still says that one.
    expect(texts.done.original).toBe(DEFAULT_CUSTOMIZE_TEXTS.done.original);
    expect(textsOf(undefined)).toEqual(DEFAULT_CUSTOMIZE_TEXTS);
  });

  it("takes the words the bar said before it said whose page it changes, from a host that still gives them", () => {
    const texts = textsOf({ kinds: { base: "Geteilt" }, labels: { edit: "Anpassen", audience: "Für" } });
    expect(texts.customizeFor).toEqual(DEFAULT_CUSTOMIZE_TEXTS.customizeFor);
  });
});

describe("the words on screen", () => {
  it("say version, never view: what the code calls a view of a page has one name for a person", () => {
    const wordsOf = (value: unknown): string[] =>
      typeof value === "string" ? [value] : Object.values(value ?? {}).flatMap(wordsOf);
    const said = wordsOf([DEFAULT_CUSTOMIZE_TEXTS, DEFAULT_STRUCTURE_LABELS, DEFAULT_ADD_LOCK_TEXTS]);
    expect(said.length).toBeGreaterThan(100);
    // `{views}` is a slot a host fills in, not a word.
    expect(said.filter((text) => /\bviews?\b/i.test(text.replace(/\{\w+\}/g, "")))).toEqual([]);
  });
});

describe("forAudience", () => {
  it("fills the role into the sentence for a role, and leaves the others as they are", () => {
    const { customizeFor, whoSees } = DEFAULT_CUSTOMIZE_TEXTS;
    expect(forAudience(customizeFor, { kind: "me" })).toBe("Customize for me");
    expect(forAudience(customizeFor, { kind: "role", role: "qa" })).toBe("Customize for the qa role");
    expect(forAudience(whoSees, { kind: "me" })).toBe("Nobody else will see it.");
  });
});

describe("viewTitle", () => {
  it("says what a view is to a person, and a name somebody typed as they typed it", () => {
    const title = (view: Parameters<typeof viewTitle>[0]) => viewTitle(view, DEFAULT_CUSTOMIZE_TEXTS);
    expect(title({ kind: "base", name: "default" })).toBe("Original page");
    expect(title({ kind: "base", name: "compact" })).toBe("compact");
    expect(title({ kind: "user", name: "my-own" })).toBe("My version");
    expect(title({ kind: "user", name: "my-own-2" })).toBe("My version 2");
    expect(title({ kind: "user", name: "Q4-2" })).toBe("Q4-2");
    expect(title({ kind: "role", role: "admin", name: "admin" })).toBe("Page of the admin role");
    expect(title({ kind: "role", role: "admin", name: "night-shift" })).toBe("night-shift");
  });
});

describe("isViewTitle", () => {
  it("knows the names the page itself says for views nobody named, however their letters are written", () => {
    const said = (name: string) => isViewTitle(name, DEFAULT_CUSTOMIZE_TEXTS);
    for (const name of ["Original page", "original PAGE", "My version", "My version 12", "Page of the sales-eu role"]) {
      expect(said(name), name).toBe(true);
    }
    for (const name of ["Original page copy", "My version copy", "My version final", "My versions", "Original"]) {
      expect(said(name), name).toBe(false);
    }
  });

  it("knows them in a host's own words, whatever signs are in them, wherever the number stands — or nowhere", () => {
    const texts = textsOf({ labels: { originalView: "Übersicht (Original)", ownViewNumbered: "{number}. Fassung" } });
    expect(isViewTitle("übersicht (original)", texts)).toBe(true);
    expect(isViewTitle("2. Fassung", texts)).toBe(true);
    expect(isViewTitle("Letzte. Fassung", texts)).toBe(false);
    expect(isViewTitle("Original page", texts)).toBe(false);
    const unnumbered = textsOf({ labels: { ownViewNumbered: "Another of mine" } });
    expect(isViewTitle("another of mine", unnumbered)).toBe(true);
    expect(isViewTitle("Another of mine copy", unnumbered)).toBe(false);
  });
});

describe("originalTexts", () => {
  const say = (own: Parameters<typeof originalTexts>[0]) => originalTexts(own, DEFAULT_CUSTOMIZE_TEXTS).join(" ");

  it("says only what goes: a layout, a widget's settings, or both", () => {
    expect(say({ settings: false, unnamed: ["my-own"], named: [] })).toBe(
      "What you moved, resized or hid on this page is taken away. Nobody else is affected.",
    );
    expect(say({ settings: true, unnamed: [], named: [] })).toBe(
      "What you set in its widgets is taken away. Nobody else is affected.",
    );
  });

  it("names every version that goes when there is more than one", () => {
    expect(say({ settings: false, unnamed: ["my-own", "my-own-2"], named: [] })).toContain(
      "Your versions without a name are deleted: My version, My version 2.",
    );
  });

  it("regression: a version saved under a name stays, but loses what was set in its widgets — and it is said", () => {
    const text = say({ settings: true, unnamed: ["my-own"], named: ["mine", "Monday"] });
    expect(text).toContain("keeps its layout, but loses what you set in its widgets: mine, Monday.");
    expect(say({ settings: false, unnamed: ["my-own"], named: ["mine"] })).toContain("stays in the list: mine.");
  });
});
