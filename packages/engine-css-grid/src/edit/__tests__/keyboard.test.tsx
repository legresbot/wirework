/** The page laid out without a pointer: what the keys and the panel do, where the focus is, and what is read out. */
import { act, fireEvent, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import { pageOf } from "../../__tests__/laid";
import { bar, edit, nameOf, said } from "./editing";
import { laidOut } from "./screen";

beforeEach(() => laidOut());

const focused = () => document.activeElement;
/** A key on whatever has the focus; Enter is a press of a button, as the browser makes it one. */
const press = (key: string, how: { shiftKey?: boolean } = {}) => {
  const on = focused() ?? document.body;
  if (fireEvent.keyDown(on, { key, ...how }) && key === "Enter") fireEvent.click(on, { detail: 0 });
};
const panel = () => screen.queryByTestId("css-grid-panel");
const NAMES = { a: "Alpha", b: "Beta", c: "Gamma", d: "Delta", e: "Epsilon" };

describe("a widget picked up with the keyboard", () => {
  it("goes from row to line to row with the arrows, is put down with Enter, and keeps the focus", async () => {
    const { onChange } = await edit({ names: NAMES });
    nameOf("e").focus();
    press("Enter");
    expect(panel()?.textContent).toContain("Epsilon Choose where it goes: with the arrows, or press the place.");
    press("ArrowUp");
    expect(said()).toBe("Epsilon stays where it is");
    press("ArrowUp");
    expect(said()).toBe("Epsilon swaps places and sizes with Gamma");
    press("ArrowUp");
    expect(said()).toBe("Epsilon gets a row of its own between rows 1 and 2. Row 3 goes with it.");
    expect(onChange).not.toHaveBeenCalled();
    press("Enter");
    expect(onChange).toHaveBeenCalledExactlyOnceWith({ kind: "areas", areas: ["a a b", "e e e", "c d d"] });
    expect(focused()).toBe(nameOf("e"));
    expect(panel()).toBeNull();
    expect(said()).toBe("Epsilon: row 2, columns 1 to 3. The row it left is gone.");
  });

  it("is put back by Escape, and nothing has changed", async () => {
    const { onChange } = await edit();
    nameOf("a").focus();
    press("Enter");
    press("ArrowDown");
    press("ArrowDown");
    press("Escape");
    expect(panel()).toBeNull();
    expect(focused()).toBe(nameOf("a"));
    expect(said()).toBe("Cancelled. Nothing changed.");
    expect(onChange).not.toHaveBeenCalled();
  });

  it("regression: shares the Tab key with the panel, whose buttons are there for whoever has no arrows", async () => {
    const { onChange } = await edit();
    nameOf("e").focus();
    press("Enter");
    press("Tab");
    expect(focused()).toBe(screen.getByRole("button", { name: "Left" }));
    press("Tab");
    expect(focused()).toBe(screen.getByRole("button", { name: "Up" }));
    press("Enter");
    press("Enter");
    press("Enter");
    // It is still in the hand: Tab goes round between the two and never to the next widget.
    press("Tab", { shiftKey: true });
    press("Tab", { shiftKey: true });
    expect(focused()).toBe(nameOf("e"));
    press("Tab", { shiftKey: true });
    expect(panel()?.contains(focused())).toBe(true);
    screen.getByRole("button", { name: "Put it here" }).focus();
    press("Enter");
    expect(onChange).toHaveBeenCalledExactlyOnceWith({ kind: "areas", areas: ["a a b", "e e e", "c d d"] });
  });

  it("is let go where the focus is put on something else", async () => {
    await edit();
    nameOf("a").focus();
    press("Enter");
    press("ArrowDown");
    act(() => nameOf("b").focus());
    expect(panel()).toBeNull();
    expect(focused()).toBe(nameOf("b"));
    expect(said()).toBe("Cancelled. Nothing changed.");
  });

  it("regression: is let go when somebody else changes the page", async () => {
    const { onChange, again } = await edit();
    nameOf("a").focus();
    press("Enter");
    press("ArrowDown");
    again({ saved: pageOf({ areas: ["e e e", "a b b"] }) });
    expect(panel()).toBeNull();
    expect(said()).toBe("The page has changed. Nothing was dropped.");
    expect(focused()).toBe(nameOf("a"));
    expect(onChange).not.toHaveBeenCalled();
  });

  it("gets another size with Shift and an arrow", async () => {
    const { onChange } = await edit({ names: NAMES });
    nameOf("a").focus();
    press("ArrowRight", { shiftKey: true });
    // regression: who gives way is heard, not only seen.
    expect(said()).toBe("Alpha 3 columns wide, 1 row tall. Beta goes off the grid.");
    press("ArrowDown", { shiftKey: true });
    expect(said()).toBe(
      "Alpha 3 columns wide, 2 rows tall. Beta goes off the grid. Gamma goes off the grid. Delta goes off the grid.",
    );
    press("ArrowUp");
    press("Enter");
    expect(onChange).toHaveBeenCalledExactlyOnceWith({ kind: "areas", areas: ["a a a", "c d d", "e e e"] });
    expect(said()).toBe("Alpha: row 1, columns 1 to 3. Beta is off the grid.");
    expect(focused()).toBe(nameOf("a"));
  });

  it("comes out of the tray", async () => {
    const { onChange } = await edit({ areas: ["a a", ". ."], cells: ["a", "off"] });
    nameOf("off").focus();
    press("Enter");
    press("ArrowDown");
    press("ArrowDown");
    press("ArrowDown");
    expect(said()).toBe("off goes to row 2, column 1");
    press("Enter");
    expect(onChange).toHaveBeenCalledExactlyOnceWith({ kind: "areas", areas: ["a a", "off ."] });
    expect(focused()).toBe(nameOf("off"));
    expect(bar("off").dataset["testid"]).toBe("css-grid-handle");
  });
});

describe("a widget in the tray", () => {
  it("has the core's buttons in the panel, for it has no box; hidden from there, it is gone without a word of cancelling", async () => {
    const { again } = await edit({ areas: ["a a"], cells: ["a", "off"], names: NAMES });
    nameOf("off").focus();
    press("Enter");
    expect(
      within(screen.getByTestId("css-grid-panel"))
        .getAllByRole("button")
        .slice(-2)
        .map(({ textContent }) => textContent),
    ).toEqual(["Edit: off", "Hide: off"]);
    again({ saved: pageOf({ areas: ["a a"] }) });
    expect(panel()).toBeNull();
    expect(said()).not.toContain("Cancelled");
  });
});

describe("a widget's box", () => {
  it("has the core's buttons, each of them once, and the grid's own; Escape gives the focus back", async () => {
    await edit({ names: NAMES });
    const more = screen.getByRole("button", { name: "More: Alpha" });
    more.focus();
    press("Enter");
    const box = more.previousElementSibling;
    if (!(box instanceof HTMLElement)) throw new Error("no box");
    expect(
      within(box)
        .getAllByRole("button")
        .map((button) => button.textContent),
    ).toEqual(["Edit: a", "Hide: a", "Move…", "Change size…", "Take off the grid"]);
    expect(screen.getAllByRole("button", { name: "Edit: a" })).toHaveLength(1);
    press("Escape");
    expect(within(box).queryByRole("button", { name: "Move…" })).toBeNull();
    expect(focused()).toBe(more);
  });

  it("regression: takes the widget off the grid, and the focus goes with it to the tray", async () => {
    const { onChange } = await edit({ names: NAMES });
    fireEvent.click(screen.getByRole("button", { name: "More: Beta" }), { detail: 0 });
    fireEvent.click(screen.getByRole("button", { name: "Take off the grid" }), { detail: 0 });
    expect(onChange).toHaveBeenCalledExactlyOnceWith({ kind: "areas", areas: ["a a .", "c d d", "e e e"] });
    expect(focused()).toBe(nameOf("b"));
    expect(bar("b").dataset["testid"]).toBe("css-grid-tag");
    expect(said()).toBe("Beta is off the grid.");
  });

  it("regression: changes its size step by step, too", async () => {
    const { onChange } = await edit();
    fireEvent.click(screen.getByRole("button", { name: "More: d" }), { detail: 0 });
    fireEvent.click(screen.getByRole("button", { name: "Change size…" }), { detail: 0 });
    fireEvent.click(screen.getByRole("button", { name: "Taller" }), { detail: 0 });
    fireEvent.click(screen.getByRole("button", { name: "Keep this size" }), { detail: 0 });
    expect(onChange).toHaveBeenCalledExactlyOnceWith({ kind: "areas", areas: ["a a b", "c d d", "e d d"] });
  });
});

describe("an empty slot with the keyboard", () => {
  const slot = (row: number, column: number) =>
    screen.getByRole("button", { name: `Empty slot, row ${row}, column ${column}` });

  it("opens the list on its first line with Enter, and has the focus again after Escape", async () => {
    await edit({ areas: ["a . ."], names: NAMES });
    slot(1, 2).focus();
    press("Enter");
    expect(focused()).toBe(screen.getByRole("button", { name: "Alpha" }));
    press("Escape");
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(focused()).toBe(slot(1, 2));
  });

  it("grows to an area with Shift and an arrow, which is kept empty or filled", async () => {
    const { onChange } = await edit({ areas: ["a . ."], names: NAMES });
    slot(1, 2).focus();
    press("ArrowRight", { shiftKey: true });
    expect(said()).toBe("New area: row 1, columns 2 to 3.");
    expect(focused()).toBe(slot(1, 2));
    press("Enter");
    screen.getByRole("button", { name: "Keep it as an empty area" }).focus();
    press("Enter");
    expect(onChange).toHaveBeenCalledExactlyOnceWith({
      kind: "areas",
      areas: ["a empty-1 empty-1"],
      emptyAreas: ["empty-1"],
    });
    expect(focused()).toBe(nameOf("empty-1"));
    expect(said()).toBe("Empty area 1: row 1, columns 2 to 3.");
  });

  it("regression: takes nobody's slots behind it: at the grid's end nothing happens, and that is said", async () => {
    const { onChange } = await edit({ areas: ["a b .", ". . ."], names: NAMES });
    slot(1, 3).focus();
    press("ArrowRight", { shiftKey: true });
    expect(said()).toBe("No further that way. Nothing changed.");
    expect(screen.queryByRole("dialog")).toBeNull();
    press("ArrowDown", { shiftKey: true });
    press("ArrowDown", { shiftKey: true });
    expect(said()).toBe("No further that way. Nothing changed.");
    // What was drawn before is there still.
    expect(screen.getByTestId("css-grid-drop").dataset["area"]).toBe("1-3/2-3");
    expect(onChange).not.toHaveBeenCalled();
  });

  it("regression: says who gives way to what is drawn over it", async () => {
    await edit({ areas: [". a a", "b b b"], names: NAMES });
    slot(1, 1).focus();
    press("ArrowRight", { shiftKey: true });
    expect(said()).toBe("New area: row 1, columns 1 to 2. Alpha gets narrower.");
  });

  it("regression: has the focus again when Escape closes the list, and what was drawn is said to be cancelled", async () => {
    const { onChange } = await edit({ areas: ["a . ."], names: NAMES });
    slot(1, 2).focus();
    press("ArrowRight", { shiftKey: true });
    press("Enter");
    expect(focused()).toBe(screen.getByRole("button", { name: "Alpha" }));
    press("Escape");
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(focused()).toBe(slot(1, 2));
    expect(said()).toBe("Cancelled. Nothing changed.");
    expect(onChange).not.toHaveBeenCalled();
    // The same where one goes on without a choice.
    press("ArrowRight", { shiftKey: true });
    act(() => nameOf("a").focus());
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(said()).toBe("Cancelled. Nothing changed.");
  });

  it("regression: has the focus again after Escape also where a widget is before it at the grid's end", async () => {
    await edit({ areas: ["a b ."], names: NAMES });
    slot(1, 3).focus();
    press("ArrowRight", { shiftKey: true });
    press("Enter");
    press("Escape");
    expect(focused()).toBe(slot(1, 3));
    expect(said()).toBe("Cancelled. Nothing changed.");
  });

  it("regression: goes through its list with the arrows, which scroll nothing then", async () => {
    await edit({
      areas: ["a . b", "c d e"],
      cells: ["a", "b", "c", "d", "e", "off"],
      names: { ...NAMES, off: "Zeta" },
    });
    slot(1, 2).focus();
    press("Enter");
    const heard = (key: string): string => {
      expect(fireEvent.keyDown(focused() ?? document.body, { key }), `${key} scrolls the page`).toBe(false);
      return focused()?.textContent ?? "";
    };
    expect(focused()?.textContent).toBe("Zeta");
    expect(["ArrowDown", "ArrowDown", "ArrowDown", "ArrowDown", "ArrowDown", "ArrowDown"].map(heard)).toEqual([
      "Alpha",
      "Beta",
      "Gamma",
      "2 more",
      "Keep it as an empty area",
      "Zeta",
    ]);
    expect(["ArrowUp", "ArrowUp", "Home", "End"].map(heard)).toEqual([
      "Keep it as an empty area",
      "2 more",
      "Zeta",
      "Keep it as an empty area",
    ]);
  });

  it("is there again, and has the focus, when an empty area is taken away", async () => {
    const { onChange } = await edit({ areas: ["a empty-1 empty-1"], emptyAreas: ["empty-1"] });
    screen.getByRole("button", { name: "Take Empty area 1 away" }).focus();
    press("Enter");
    // The last one is gone, and with it the page's word for them.
    expect(onChange).toHaveBeenCalledExactlyOnceWith({ kind: "areas", areas: ["a . ."], emptyAreas: [] });
    expect(focused()).toBe(slot(1, 2));
  });
});
