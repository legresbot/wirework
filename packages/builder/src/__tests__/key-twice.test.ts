/** A key that stands twice in a JSON text: found wherever it is, and nothing else taken for one. */
import { describe, expect, it } from "vitest";
import { keyTwice } from "../key-twice";

describe("keyTwice", () => {
  it.each<[string, (string | number)[]]>([
    ['{ "a": 1, "a": 1 }', ["a"]],
    ['{ "a": { "b": 1 }, "c": [0, { "x": 1 }, { "y": [], "z": {}, "y": 2 }] }', ["c", 2, "y"]],
    ['[[], [1, 2], { "a": "x, {", "b": 1, "\\u0061": 2 }]', [2, "a"]],
    ['{"on":{},"label":"\\"on\\": {","on":{}}', ["on"]],
    ['{ "": 1, "": 2 }', [""]],
    ['{ "__proto__": 1, "__proto__": 2 }', ["__proto__"]],
  ])("finds it: %s", (text, at) => {
    expect(() => JSON.parse(text) as unknown).not.toThrow();
    expect(keyTwice(text)).toEqual(at);
  });

  it.each([
    '{ "a": { "a": [{ "a": 1 }, { "a": 1 }] }, "b": "a" }',
    '{ "a": "\\"a\\": 1", "b": "}", "c": "\\\\", "d": ["a", "a", "b"] }',
    '"a"',
    "[]",
    "7",
  ])("finds none: %s", (text) => {
    expect(() => JSON.parse(text) as unknown).not.toThrow();
    expect(keyTwice(text)).toBeUndefined();
  });
});
