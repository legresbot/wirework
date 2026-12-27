/** What is wrong with a text in its language, and how its lines end. */
import { describe, expect, it } from "vitest";
import { textProblem } from "../languages";
import { endsOf, plainEnds } from "../line-ends";

describe("textProblem", () => {
  it("says what the language's own reader says of the text", () => {
    expect(textProblem('{ "a": 1 }', "json")).toBeUndefined();
    expect(textProblem('{ "a": }', "json")).toMatch(/^The text is not valid JSON: .+/);
  });

  it("has nothing to say about a text nobody has written yet, nor about plain text", () => {
    expect(textProblem("", "json")).toBeUndefined();
    expect(textProblem(" \n", "json")).toBeUndefined();
    expect(textProblem("{", "text")).toBeUndefined();
  });

  it("says it in the host's words", () => {
    expect(textProblem("{", "json", { notValid: "Kein {language}." })).toBe("Kein JSON.");
  });
});

describe("a text's line ends", () => {
  it("are one and the same in the editor, and in the data what they were", () => {
    expect(plainEnds("a\r\nb\rc\nd")).toBe("a\nb\nc\nd");
    expect(endsOf("a\nb\nc", "a\r\nb")).toBe("a\r\nb\r\nc");
    expect(endsOf("a\nb\nc", "a\nb")).toBe("a\nb\nc");
  });
});
