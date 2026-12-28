/**
 * What is offered at each kind of place of the page's text: only what the application and its data have, nothing that is
 * there already, nothing in what a role says that is not a role's to say — and nothing where nothing is known.
 */
import { describe, expect, it } from "vitest";
import { DEFAULT_TEXT_LABELS } from "@wirework/text-editor/components";
import { valueAt } from "@wirework/engine";
import { isPlainObject } from "@wirework/schema";
import { createStore } from "@wirework/store";
import { suggestionsAt, type SuggestionInput } from "../page-suggestions";
import { NOTHING_KNOWN } from "../page-words";
import { readPage } from "../read-page";
import { DEFAULT_STRUCTURE_LABELS } from "../structure-texts";
import { KNOWN, PAGE, page } from "./known-page";

const labels = { ...DEFAULT_TEXT_LABELS, ...DEFAULT_STRUCTURE_LABELS };
const store = createStore({
  demo: { name: "Ann", list: [{ id: 1 }, { id: 2 }] },
  viewModels: { pages: {} },
});
const INPUT: SuggestionInput = { page, known: KNOWN, store, labels };

/** With the keys that the text has there, but for the one the caret is in. */
const offeredAt = (part: "key" | "value", path: string, text = "", input: Partial<SuggestionInput> = {}) => {
  const at = path.split("/").map((step) => (/^\d+$/.test(step) ? Number(step) : step));
  const held = part === "key" ? valueAt(page.value, at) : undefined;
  const beside = isPlainObject(held) ? Object.keys(held).filter((key) => key !== text) : [];
  return suggestionsAt({ at, part, text, beside }, { ...INPUT, ...input });
};
const values = (...asked: Parameters<typeof offeredAt>) => offeredAt(...asked)?.map(({ value }) => value);
const BUTTON = "templates/default/cells/0/templates/default";
const FIELD = "templates/default/cells/1/templates/default";
const KINDS = ["antd-button", "antd-input", "antd-card"];
const PATHS = ["demo", "demo.name", "demo.list"];

describe("a key", () => {
  it("is a setting of the widget, or what it reads and does — and none that is there already", () => {
    expect(values("key", BUTTON)).toEqual(["wide", "size", "note", "extra"]);
    expect(values("key", FIELD)).toEqual(["on", "when", "appear", "disappear"]);
    expect(values("key", "widgets/widgets.lost/spare")).toEqual([
      "variant",
      "wide",
      "size",
      "note",
      "extra",
      "on",
      "when",
      "appear",
      "disappear",
    ]);
  });

  it("is the one the caret is in, too: that is what the others would take the place of", () => {
    expect(values("key", BUTTON, "variant")).toEqual(["variant", "wide", "size", "note", "extra"]);
  });

  it("says what it is, in one line", () => {
    expect(offeredAt("key", FIELD)).toContainEqual({ value: "on", says: "What happens when it is used." });
    expect(offeredAt("key", BUTTON, "variant")?.[0]).toEqual({ value: "variant", says: "How it looks." });
  });

  it("is an input, an event, a step of what happens, or what the action is given", () => {
    expect(values("key", `${FIELD}/inputs`)).toEqual([]);
    expect(values("key", `${FIELD}/on`)).toEqual(["changed"]);
    expect(values("key", `${BUTTON}/on/clicked/9`)).toEqual(["call", "set"]);
    expect(values("key", `${BUTTON}/on/clicked/0`)).toEqual(["with"]);
    expect(values("key", `${BUTTON}/on/clicked/1`)).toEqual(["value"]);
    expect(values("key", `${BUTTON}/on/clicked/3/with`)).toEqual([]);
    expect(values("key", `${BUTTON}/on/clicked/3/with`, "url")).toEqual(["url"]);
    expect(values("key", `${BUTTON}/on/clicked/4/with`)).toBeUndefined();
    expect(values("key", "on")).toEqual([]);
    expect(values("key", "on/load/0")).toEqual([]);
  });

  it("is a part of a condition, and in “any” none that is not a check's", () => {
    expect(values("key", `${BUTTON}/when/3`)).toEqual(["path", "is", "to", "not", "any", "expression"]);
    expect(values("key", `${BUTTON}/when/1/any/1`)).toEqual(["path", "is", "to", "not"]);
  });

  it("is a setting alone in what a role says of a widget", () => {
    expect(values("key", "roles/admin/cells/go/settings/default")).toEqual(["label", "wide", "size", "note", "extra"]);
    expect(values("key", "roles/admin/cells/go/settings/default/inputs")).toBeUndefined();
    expect(values("value", "roles/admin/cells/go/settings/default/inputs/value")).toBeUndefined();
    expect(values("value", "roles/admin/cells/go/settings/default/variant")).toEqual(["default", "danger"]);
  });

  it("is nothing we could know elsewhere", () => {
    for (const path of [
      "templates",
      "templates/default",
      "templates/default/cells/0",
      "roles/admin",
      "roles/admin/cells/go",
    ])
      expect(values("key", path)).toBeUndefined();
    expect(values("key", "templates/default/cells/3/templates/default")).toBeUndefined();
  });
});

describe("a value", () => {
  it("is a kind of widget, and none that another page made for itself — also in a place that is only being written, and in a card", () => {
    expect(offeredAt("value", "templates/default/cells/0/widget")).toEqual([
      { value: "antd-button", says: "Button" },
      { value: "antd-input", says: "Input" },
      { value: "antd-card", says: "Card" },
    ]);
    expect(values("value", "templates/default/cells/9/widget")).toEqual(KINDS);
    expect(values("value", "templates/default/cells/2/templates/default/content/cells/7/widget")).toEqual(KINDS);
    expect(values("value", "roles/admin/templates/admin/cells/0/widget")).toEqual(KINDS);
    // What a role says of a widget is not what kind it is.
    expect(values("value", "roles/admin/cells/go/widget")).toBeUndefined();
  });

  it("is one of a setting's choices, or true and false", () => {
    expect(values("value", `${BUTTON}/variant`)).toEqual(["default", "danger"]);
    expect(values("value", `${BUTTON}/wide`)).toEqual([true, false]);
    expect(values("value", `${BUTTON}/label`)).toBeUndefined();
    expect(values("value", `${BUTTON}/variant/deeper`)).toBeUndefined();
  });

  it("is a path of the data with what is there now: no view model's, and none into a list", () => {
    expect(offeredAt("value", `${FIELD}/inputs/value`)).toEqual([
      { value: "demo", says: "an object with name, list" },
      { value: "demo.name", says: '"Ann"' },
      { value: "demo.list", says: "a list of 2" },
    ]);
    expect(values("value", `${BUTTON}/when/0/path`)).toEqual(PATHS);
    expect(values("value", `${BUTTON}/when/1/any/0/path`)).toEqual(PATHS);
  });

  it("is written where a widget of the page reads it", () => {
    expect(offeredAt("value", `${BUTTON}/on/clicked/1/set`)).toEqual([
      { value: "demo.list", says: "a list of 2" },
      { value: "demo.name", says: '"Ann"' },
    ]);
  });

  it("is no path that somebody is still typing: a store has no answer for one", () => {
    const typed = readPage(JSON.stringify(PAGE).replaceAll('"demo.name"', '"demo."'));
    expect(values("value", `${BUTTON}/on/clicked/1/set`, "", typed && { page: typed })).toEqual(["demo.list"]);
  });

  it("is an action — none of another page's —, what it is given, or a part of what happened", () => {
    expect(offeredAt("value", `${BUTTON}/on/clicked/0/call`)).toEqual([
      { value: "reset", says: "Set the counter back." },
      { value: "load", says: "Load the rows!" },
    ]);
    expect(values("value", "on/load/0/call")).toEqual(["reset", "load"]);
    expect(values("value", `${BUTTON}/on/clicked/1/from`)).toEqual(["label", "at"]);
    expect(values("value", `${BUTTON}/on/clicked/3/with/url`)).toBeUndefined();
    const load = { ...KNOWN.actions[1], params: [{ name: "url", kind: "boolean", required: false }] };
    const known = { ...KNOWN, actions: [load] } as typeof KNOWN;
    expect(values("value", `${BUTTON}/on/clicked/3/with/url`, "", { known })).toEqual([true, false]);
  });

  it("is a check, or how a widget comes and goes", () => {
    expect(offeredAt("value", `${BUTTON}/when/0/is`)).toEqual([
      { value: "equal", says: "The value equals the given text." },
      { value: "runs/again", says: "The run can go again." },
    ]);
    expect(values("value", `${BUTTON}/when/0/not`)).toEqual([true, false]);
    expect(values("value", `${BUTTON}/appear`)).toEqual(["fade", "zoom"]);
    expect(values("value", `${BUTTON}/disappear`)).toEqual(["fade", "zoom"]);
  });

  it("is nothing where nothing is known", () => {
    for (const path of [`${BUTTON}/variant`, "templates/default/cells/0/widget", `${BUTTON}/on/clicked/0/call`])
      expect(values("value", path, "", { known: NOTHING_KNOWN }) ?? []).toEqual([]);
    expect(values("value", `${FIELD}/inputs/value`, "", { store: undefined })).toEqual([]);
    expect(values("value", "templates/default/cells/0/id")).toBeUndefined();
    expect(values("value", "page")).toBeUndefined();
  });
});
