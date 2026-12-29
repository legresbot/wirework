/**
 * The standard contracts (@wirework/widget-contracts) as a host registers
 * them: every one registers, an implementation of each passes the widget
 * registry's contract check (ports with validators and valid defaults,
 * matching kind), and every palette preview parses with its own schema —
 * a broken preview would show "no preview" in the builder.
 */
import { describe, expect, it } from "vitest";
import { settingFields, type AnyWidgetDefinition, type WidgetEvents, type WidgetIO } from "@wirework/schema";
import { standardContracts } from "@wirework/widget-contracts";
import { createContracts, createRegistry } from "../index";

const contracts = createContracts();
for (const contract of standardContracts) contracts.register(contract);

describe("standard contracts", () => {
  it("have unique kinds, including the basics every UI library has", () => {
    expect(contracts.keys()).toEqual(
      expect.arrayContaining([
        "label",
        "button",
        "input",
        "pagination",
        "refresher",
        "select",
        "tag",
        "checkbox",
        "progress",
        "alert",
        "multi-select",
        "table",
        "number",
        "date",
        "date-range",
        "descriptions",
        "result",
        "dialog",
        "steps",
        "timeline",
      ]),
    );
  });

  it.each(standardContracts.map((contract) => [contract.kind, contract] as const))(
    "%s: an implementation registers, and its preview parses",
    (kind, contract) => {
      const implementation: AnyWidgetDefinition = { ...contract, type: `test-${kind}`, component: () => null };
      expect(() => createRegistry({ contracts }).register(implementation)).not.toThrow();
      expect(() => contract.viewModel.parse(contract.preview?.viewModel ?? {})).not.toThrow();
    },
  );

  it.each(standardContracts.map((contract) => [contract.kind, contract] as const))(
    "%s: says what it asks first, and that is little: one or two answers besides what it cannot do without",
    (_kind, { asksFirst, io, events, viewModel }) => {
      const required = [
        ...settingFields(viewModel).flatMap(({ name, required }) => (required ? [name] : [])),
        ...Object.entries(io.inputs as WidgetIO["inputs"]).flatMap(([name, { required = true }]) =>
          required ? [name] : [],
        ),
        ...Object.entries(events as WidgetEvents).flatMap(([name, { required = false }]) => (required ? [name] : [])),
      ];
      const asked = [asksFirst?.settings, asksFirst?.inputs, asksFirst?.events].flatMap((names) => names ?? []);
      expect(asksFirst).toBeDefined();
      expect(new Set(asked).size).toBe(asked.length);
      expect(asked.filter((name) => !required.includes(name)).length).toBeLessThanOrEqual(2);
    },
  );
});
