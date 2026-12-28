/** Places in a page file: what stands at one, and whether one is in another. */
import { describe, expect, it } from "vitest";
import { startsWith, valueAt } from "../index";

describe("valueAt", () => {
  it("finds what the file says, whatever signs a key has", () => {
    expect(valueAt({ "a b.c": [{ b: 1 }] }, ["a b.c", 0, "b"])).toBe(1);
    expect(valueAt({ a: null }, ["a", "b"])).toBeUndefined();
  });

  it("finds nothing that only an object or a list of the language has", () => {
    expect(valueAt({ a: {} }, ["a", "constructor"])).toBeUndefined();
    expect(valueAt({ a: [1] }, ["a", "length"])).toBeUndefined();
  });
});

describe("startsWith", () => {
  it("is so for the place itself and for what is in it, and never for what is around it", () => {
    expect(startsWith(["a", 0], ["a", 0])).toBe(true);
    expect(startsWith(["a", 0, "b"], ["a", 0])).toBe(true);
    expect(startsWith(["a"], ["a", 0])).toBe(false);
    expect(startsWith(["a"], ["a", undefined as never])).toBe(false);
    expect(startsWith(["a", 1], ["a", 0])).toBe(false);
  });
});
