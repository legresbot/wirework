/**
 * What a widget's fields are called on the page: words, never the names of the code — also for the standard widgets as
 * they are, and for what an application calls its own.
 */
import { describe, expect, it } from "vitest";
import { settingFields } from "@wirework/schema";
import { standardContracts } from "@wirework/widget-contracts";
import {
  actionChoices,
  actionTitle,
  eventTitle,
  fieldTitle,
  partChoices,
  plainDescription,
  saidPart,
  stepState,
  widgetBrief,
} from "../field-words";

describe("the name of a field", () => {
  it("is its name in the code as words", () => {
    expect(fieldTitle("rowKey")).toBe("Row key");
    expect(fieldTitle("row-selected")).toBe("Row selected");
    expect(fieldTitle("max_items2Show")).toBe("Max items2 show");
    expect(fieldTitle("text")).toBe("Text");
  });

  it("of an event says when it happens; an application's own keeps its name", () => {
    expect(eventTitle("clicked")).toBe("When it is pressed");
    expect(eventTitle("planet-landed")).toBe("When “planet landed” happens");
  });

  it("regression: is never a name of the code, for every standard widget", () => {
    const titles = standardContracts.flatMap(({ kind, io, events, viewModel }) => [
      ...settingFields(viewModel).map(({ name }) => [kind, fieldTitle(name)]),
      ...Object.keys(io.inputs).map((name) => [kind, fieldTitle(name)]),
      ...Object.keys(events).map((name) => [kind, eventTitle(name)]),
    ]);
    expect(titles.length).toBeGreaterThan(100);
    expect(titles.filter(([, title = ""]) => !/^\p{Lu}[^A-Z_/-]*$/u.test(title))).toEqual([]);
    // Every standard event has its moment.
    expect(titles.filter(([, title = ""]) => title.includes("“"))).toEqual([]);
  });
});

describe("what a field is for", () => {
  it("is said without how it is wired", () => {
    expect(plainDescription("Store path holding the rows (an array of objects)")).toBe(
      "The rows (an array of objects)",
    );
    expect(plainDescription("Store path whose value replaces the static text")).toBe(
      "The text from the page's data, in place of the one typed",
    );
    expect(plainDescription("Fired on every click")).toBe("On every click");
    expect(plainDescription(undefined)).toBeUndefined();
    expect(plainDescription("Fired ")).toBeUndefined();
  });

  it("regression: speaks of no store path and no firing, for every standard widget", () => {
    const said = standardContracts.flatMap(({ kind, description, io, events }) =>
      [
        widgetBrief(description),
        // Boundary casts: the erased contracts' ports and events, of which only the words are read.
        ...Object.values(io.inputs as Record<string, { description?: string }>).map((port) =>
          plainDescription(port.description),
        ),
        ...Object.values(events as Record<string, { description?: string }>).map((event) =>
          plainDescription(event.description),
        ),
      ].map((text) => [kind, text]),
    );
    expect(said.filter(([, text]) => /store path|^Fired|\bemits\b/i.test(text ?? ""))).toEqual([]);
  });
});

describe("what happens", () => {
  it("is an action by what it does, up to its first aside, and its name is the tip", () => {
    expect(actionTitle("runs/retry", "retry the run (asks the server again); needs the run's id")).toBe(
      "Retry the run",
    );
    expect(actionTitle("runs/retry-all", undefined)).toBe("Runs retry all");
    expect(actionChoices({ actions: [{ name: "a/b", description: "Do it" }] })).toEqual([
      { value: "a/b", label: "Do it", title: "a/b" },
    ]);
  });

  it("carries a part of what the widget says, or everything", () => {
    expect(saidPart("nextOffset")).toBe("next offset");
    expect(saidPart(undefined)).toBe("everything it says");
    expect(partChoices([{ value: "$payload", label: "whole payload" }])).toEqual([
      { value: "$payload", label: "everything it says" },
    ]);
  });
});

describe("how a step stands", () => {
  const step = { count: 0, filled: 0, unfinished: false };
  it("is said in a word or two, and what is needed comes before everything", () => {
    expect(stepState({ ...step, name: "settings", count: 1 })).toBe("1 setting");
    expect(stepState({ ...step, name: "inputs", count: 2 })).toBe("2 places");
    expect(stepState({ ...step, name: "events", count: 2 })).toBe("nothing yet");
    expect(stepState({ ...step, name: "events", count: 2, filled: 1 })).toBe("1 set");
    expect(stepState({ ...step, name: "conditions" })).toBe("always");
    expect(stepState({ ...step, name: "conditions", filled: 2 })).toBe("2 conditions");
    expect(stepState({ ...step, name: "events", count: 2, filled: 1, unfinished: true })).toBe("something is needed");
  });
});
