/**
 * The two widgets as they are declared (doc/ADR/0034-text-editor-widgets.md): one to write in, one to read, with the same
 * inputs and settings, so a page goes from one to the other by the widget's name.
 */
import { describe, expect, it } from "vitest";
import {
  createTextComparisonWidget,
  createTextEditorWidget,
  textComparisonContract,
  textEditorContract,
} from "../index";

const bound = { inputs: { value: "page.draft", compareWith: "page.published" } };

describe("the text editor's contract", () => {
  it("needs the text alone, and is plain text of ten lines when nothing else is said", () => {
    expect(textEditorContract.viewModel.parse({ inputs: { value: "page.draft" } })).toMatchObject({
      label: "Text",
      language: "text",
      rows: 10,
    });
    expect(textEditorContract.viewModel.safeParse({ inputs: {} }).success).toBe(false);
  });

  it("writes what is typed back to its text, and says whether it is valid", () => {
    expect(textEditorContract.events.changed).toMatchObject({ primary: "value", writesBack: "value" });
    const { payload } = textEditorContract.events.changed;
    expect(payload.safeParse({ value: "{", valid: false, message: "why" }).success).toBe(true);
    expect(payload.safeParse({ value: "{" }).success).toBe(false);
  });

  it.each([
    ["a setting nobody knows", { wrap: true }],
    ["a language nobody knows", { language: "cobol" }],
    ["less than three lines", { rows: 2 }],
  ])("refuses %s", (_, settings) => {
    expect(textEditorContract.viewModel.safeParse({ ...bound, ...settings }).success).toBe(false);
  });
});

describe("the text comparison's contract", () => {
  it("needs both texts, and has no event", () => {
    expect(textComparisonContract.viewModel.safeParse({ inputs: { value: "page.draft" } }).success).toBe(false);
    expect(textComparisonContract.viewModel.safeParse(bound).success).toBe(true);
    expect(textComparisonContract.events).toEqual({});
  });

  it("reads what the editor reads, so that a page can change one for the other", () => {
    const settings = { label: "Draft", compareWithLabel: "Published", language: "json", rows: 20 };
    const template = { ...bound, ...settings };
    expect(textComparisonContract.viewModel.parse(template)).toMatchObject(template);
    expect(textEditorContract.viewModel.parse(template)).toMatchObject(template);
  });
});

describe("the definitions", () => {
  it("implement the contracts, each under its own name", () => {
    const [editor, comparison] = [createTextEditorWidget(), createTextComparisonWidget()];
    expect([editor.type, editor.kind]).toEqual(["antd-text-editor", "text-editor"]);
    expect([comparison.type, comparison.kind]).toEqual(["antd-text-comparison", "text-comparison"]);
    expect(editor.viewModel).toBe(textEditorContract.viewModel);
    expect(comparison.viewModel).toBe(textComparisonContract.viewModel);
  });
});
