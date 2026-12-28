import { describe, expect, it } from "vitest";
import type { OfferedOption } from "@wirework/widget-contracts";
import { foundOptions, groupedOptions } from "../hooks/use-crumb-choice";

const option = (value: string, text: string, group?: string): OfferedOption => ({
  value,
  text,
  disabled: false,
  ...(group === undefined ? {} : { group }),
});
const options = [
  option("billing", "Billing", "Money"),
  option("catalog", "Product catalog", "Storefront"),
  option("payroll", "Payroll", "Money"),
  option("alerts", "Alerts"),
];
const values = (found: readonly OfferedOption[]) => found.map(({ value }) => value);

describe("foundOptions", () => {
  it("finds what holds every word typed, in any order and any case", () => {
    expect(values(foundOptions(options, "CAT prod"))).toEqual(["catalog"]);
    expect(values(foundOptions(options, "cat bill"))).toEqual([]);
  });

  it("looks in the label and in the value: an application is also known by its short name", () => {
    expect(values(foundOptions([option("bil-7", "Billing")], "bil-7"))).toEqual(["bil-7"]);
  });

  it("finds everything for nothing typed, or only blanks", () => {
    expect(foundOptions(options, "")).toEqual(options);
    expect(foundOptions(options, "  ")).toEqual(options);
  });

  it("takes what is typed as it is: no character of it means anything", () => {
    expect(values(foundOptions(options, ".*"))).toEqual([]);
    expect(values(foundOptions([option("a", "C++ (core)")], "c++ ("))).toEqual(["a"]);
  });
});

describe("groupedOptions", () => {
  it("puts an option under its caption, a caption where its first option stands", () => {
    expect(groupedOptions(options).map(({ name, options: own }) => [name, values(own)])).toEqual([
      ["Money", ["billing", "payroll"]],
      ["Storefront", ["catalog"]],
      [undefined, ["alerts"]],
    ]);
  });
});
