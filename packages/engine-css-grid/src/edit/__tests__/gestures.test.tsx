/** The pointer on the grid: whose it is, what it means at every moment, and every way it ends without a change. */
import { act, fireEvent, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { pageOf } from "../../__tests__/laid";
import { bar, edge, edit, nameOf, said, says } from "./editing";
import { hold, laidOut, line, outside, place, slot, tray } from "./screen";

beforeEach(() => laidOut());

const frames = () => act(() => new Promise((resolve) => setTimeout(resolve, 60)));

describe("a widget that is dragged", () => {
  it("says where it goes before it is let go, and goes there", async () => {
    const { onChange } = await edit({ names: { a: "Alpha", b: "Beta" } });
    const pointer = hold(bar("a"), slot(1, 1));
    pointer.to(slot(1, 3));
    expect(says()).toBe("Alphaswaps places and sizes with Beta");
    expect(screen.getByTestId("css-grid-drop").dataset["area"]).toBe("1-3/1-3");
    expect(onChange).not.toHaveBeenCalled();
    pointer.letGo();
    expect(onChange.mock.calls).toEqual([[{ kind: "areas", areas: ["b b a", "c d d", "e e e"] }]]);
    expect(says()).toBe("");
    // The keyboard goes with it, and what happened is read out.
    expect(document.activeElement).toBe(nameOf("a"));
    expect(said()).toBe("Alpha and Beta have changed places.");
  });

  it("regression: goes to what lies under the pointer NOW, also where the page was scrolled or grew under it", async () => {
    const { onChange } = await edit();
    const pointer = hold(bar("a"), slot(1, 1));
    const target = slot(2, 1);
    pointer.to(target);
    expect(says()).toContain("with c");
    // The wheel turns by one row, and the pointer does not move.
    place.top -= 50;
    await waitFor(() => expect(says()).toContain("with e"));
    place.top += 50;
    place.taller.set(0, 50);
    await waitFor(() => expect(says()).toContain("stays where it is"));
    pointer.letGo(target);
    expect(onChange).not.toHaveBeenCalled();
  });

  it("regression: ends with the pointer that began it: another one neither moves it nor lets it go", async () => {
    const { onChange } = await edit();
    const first = hold(bar("a"), slot(1, 1), { finger: false });
    first.to(slot(2, 1));
    const now = says();
    fireEvent.pointerMove(bar("a"), { pointerId: 2, buttons: 1, ...slot(3, 1) });
    fireEvent.pointerUp(bar("a"), { pointerId: 2, ...slot(3, 1) });
    // What lies under the pointer is asked with every frame, not with the move.
    await frames();
    expect(says()).toBe(now);
    // A second one that is pressed ends it: whoever puts down another finger did not mean a drop.
    fireEvent.pointerDown(document.body, { pointerId: 2, isPrimary: false, button: 0, buttons: 1, ...slot(3, 1) });
    expect(says()).toBe("");
    first.letGo(slot(2, 1));
    expect(onChange).not.toHaveBeenCalled();
  });

  it("regression: holds the pointer, so that a frame in a widget cannot swallow the drop", async () => {
    await edit();
    const caught = vi.spyOn(Element.prototype, "setPointerCapture");
    const pointer = hold(bar("a"), slot(1, 1), { id: 1 });
    expect(caught.mock.contexts).toEqual([bar("a")]);
    expect(caught).toHaveBeenCalledWith(1);
    pointer.letGo();
  });

  it("regression: does not go on where the button was let go unseen", async () => {
    const { onChange } = await edit();
    const pointer = hold(bar("a"), slot(1, 1));
    pointer.to(slot(2, 1));
    pointer.to(slot(3, 1), { buttons: 0 });
    expect(says()).toBe("");
    pointer.letGo();
    expect(onChange).not.toHaveBeenCalled();
  });

  it.each([
    ["Escape", () => fireEvent.keyDown(document.body, { key: "Escape" })],
    ["a context menu", () => fireEvent.contextMenu(document.body)],
    ["a window that loses the focus", () => fireEvent.blur(window)],
    ["a pointer the system takes away", () => fireEvent.pointerCancel(bar("a"), { pointerId: 1 })],
  ])("regression: is given up by %s, and nothing has changed", async (_, end) => {
    const { onChange } = await edit();
    const pointer = hold(bar("a"), slot(1, 1));
    pointer.to(slot(2, 1));
    expect(screen.getAllByTestId("css-grid-drop")).toHaveLength(1);
    end();
    expect(says()).toBe("");
    expect(screen.queryByTestId("css-grid-drop")).toBeNull();
    pointer.to(slot(3, 1));
    expect(says()).toBe("");
    pointer.letGo();
    expect(onChange).not.toHaveBeenCalled();
  });

  it("keeps its Escape to itself: what lies around the page hears nothing of it", async () => {
    await edit();
    const heard = vi.fn();
    document.addEventListener("keydown", heard);
    const pointer = hold(bar("a"), slot(1, 1));
    pointer.to(slot(2, 1));
    expect(fireEvent.keyDown(document.body, { key: "Escape" })).toBe(false);
    expect(heard).not.toHaveBeenCalled();
    fireEvent.keyDown(document.body, { key: "Escape" });
    expect(heard).toHaveBeenCalledTimes(1);
    document.removeEventListener("keydown", heard);
  });

  it("regression: hears no other key: Enter does not pick up with the keyboard what the mouse has", async () => {
    const { onChange } = await edit();
    nameOf("a").focus();
    const pointer = hold(bar("a"), slot(1, 1));
    // From the press on, before it is a drag, too. A key that is taken presses no button.
    expect(fireEvent.keyDown(nameOf("a"), { key: "Enter" })).toBe(false);
    pointer.to(slot(3, 1));
    for (const key of ["Enter", " "]) {
      expect(fireEvent.keyDown(nameOf("a"), { key })).toBe(false);
      expect(fireEvent.keyUp(nameOf("a"), { key })).toBe(false);
    }
    fireEvent.keyDown(nameOf("a"), { key: "ArrowRight", shiftKey: true });
    expect(screen.queryByTestId("css-grid-panel")).toBeNull();
    pointer.letGo();
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(said()).toBe("a and e have changed places.");
    // Afterwards the keys are the widget's again.
    fireEvent.keyDown(nameOf("a"), { key: "ArrowUp", shiftKey: true });
    expect(screen.getByTestId("css-grid-panel")).toBeDefined();
  });

  it("changes nothing where it is let go beside the grid", async () => {
    const { onChange } = await edit();
    const pointer = hold(bar("a"), slot(1, 1));
    pointer.to(outside);
    expect(says()).toBe("aLet go here: nothing changes");
    pointer.letGo();
    expect(onChange).not.toHaveBeenCalled();
  });

  it("gets a row of its own on a line between two rows; the row it leaves empty goes with it, its size too", async () => {
    const { onChange } = await edit({ rows: ["1px", "2px", "3px"] });
    const pointer = hold(bar("e"), slot(3, 2));
    pointer.to(line(1, 2));
    expect(says()).toBe("egets a row of its own between rows 1 and 2");
    pointer.letGo();
    expect(onChange).toHaveBeenCalledExactlyOnceWith({
      kind: "areas",
      areas: ["a a b", "e e e", "c d d"],
      rows: ["1px", "3px", "2px"],
    });
  });

  it("goes off the grid in the tray, and has its size again when it comes back", async () => {
    const { onChange } = await edit();
    const out = hold(bar("e"), slot(3, 1));
    out.to(tray());
    expect(says()).toBe("egoes off the grid");
    out.letGo();
    expect(onChange).toHaveBeenLastCalledWith({ kind: "areas", areas: ["a a b", "c d d", ". . ."] });
    const back = hold(bar("e"), tray());
    back.to(slot(3, 1));
    back.letGo();
    expect(onChange).toHaveBeenLastCalledWith({ kind: "areas", areas: ["a a b", "c d d", "e e e"] });
  });

  it("regression: is dropped on nobody's page but the one it was picked up on", async () => {
    const { onChange, again } = await edit();
    const pointer = hold(bar("a"), slot(1, 1));
    pointer.to(slot(2, 1));
    again({ saved: pageOf({ areas: ["e e e", "a b b"] }) });
    expect(says()).toBe("");
    expect(said()).toBe("The page has changed. Nothing was dropped.");
    pointer.letGo();
    expect(onChange).not.toHaveBeenCalled();
  });

  it("regression: leaves nothing behind when the edit ends under it", async () => {
    const { onChange, again } = await edit();
    const held = bar("a");
    const pointer = hold(held, slot(1, 1));
    pointer.to(slot(2, 1));
    again({ editable: false });
    // Neither a listener that takes the page's Escape, nor one that drops.
    expect(fireEvent.keyDown(document.body, { key: "Escape" })).toBe(true);
    fireEvent.pointerUp(held, { pointerId: 1, ...slot(2, 1) });
    await frames();
    expect(onChange).not.toHaveBeenCalled();
    expect(document.querySelector("[data-gesture]")).toBeNull();
  });

  it("regression: draws nothing anew as long as the same would happen", async () => {
    // Whatever is drawn asks for the widgets' names.
    const asked = vi.fn();
    const names = new Proxy({}, { get: (_, id) => void asked(id) });
    await edit({ names });
    const pointer = hold(bar("a"), slot(1, 1));
    const { clientX, clientY } = slot(2, 1);
    pointer.to({ clientX, clientY });
    await frames();
    asked.mockClear();
    for (let i = 0; i < 50; i += 1) pointer.to({ clientX: clientX + (i % 5), clientY: clientY + (i % 3) });
    await frames();
    // The outcome itself says who swaps with whom; the page is not drawn.
    expect(new Set(asked.mock.calls.flat())).toEqual(new Set(["a", "c"]));
    pointer.letGo();
  });

  it("regression: leaves the grid where it was on the screen when a warning comes above it with the drop", async () => {
    const { onChange } = await edit();
    const scrolled = vi.spyOn(Element.prototype, "scrollBy");
    onChange.mockImplementation(() => void (place.top += 48));
    const pointer = hold(bar("a"), slot(1, 1));
    pointer.to(tray());
    pointer.letGo();
    expect(scrolled.mock.calls).toEqual([[{ top: 48, behavior: "instant" }]]);
  });

  it("regression: scrolls the page when it rests at the window's edge, and not on its way through it", async () => {
    await edit();
    const scrolled = vi.spyOn(Element.prototype, "scrollBy");
    const pointer = hold(bar("a"), slot(1, 1));
    pointer.to({ clientX: 80, clientY: window.innerHeight - 5 });
    await frames();
    expect(scrolled).not.toHaveBeenCalled();
    await waitFor(() => expect(scrolled).toHaveBeenCalled());
    expect(scrolled.mock.lastCall?.[0]).toMatchObject({ behavior: "instant" });
    pointer.to(slot(2, 1));
    await frames();
    scrolled.mockClear();
    await frames();
    expect(scrolled).not.toHaveBeenCalled();
    pointer.letGo();
  });
});

describe("a finger", () => {
  it("moves a widget by its grip, scrolls by everything else, and picks it up with a tap", async () => {
    const { onChange } = await edit();
    const beside = hold(bar("a"), slot(1, 1), { finger: true });
    beside.to(slot(2, 1));
    expect(says()).toBe("");
    // The browser takes the finger over for scrolling: no click follows.
    fireEvent.pointerCancel(bar("a"), { pointerId: 1, pointerType: "touch" });
    const grip = bar("a").querySelector(".ww-css-grid-grip");
    if (grip === null) throw new Error("no grip");
    // The bar is what holds the pointer, wherever on it the finger came down.
    fireEvent.pointerDown(grip, {
      pointerId: 1,
      pointerType: "touch",
      isPrimary: true,
      button: 0,
      buttons: 1,
      ...slot(1, 1),
    });
    fireEvent.pointerMove(bar("a"), { pointerId: 1, pointerType: "touch", buttons: 1, ...slot(2, 1) });
    expect(says()).toContain("with c");
    fireEvent.pointerUp(bar("a"), { pointerId: 1, pointerType: "touch", ...slot(2, 1) });
    expect(onChange).toHaveBeenCalledTimes(1);
  });

  it("regression: is known by its press, for not every browser says of a click what made it", async () => {
    await edit();
    // A mouse's click on the same bar is none of it.
    hold(bar("a"), slot(1, 1)).letGo();
    expect(screen.queryByTestId("css-grid-panel")).toBeNull();
    hold(bar("a"), slot(1, 1), { finger: true }).letGo();
    expect(screen.getByTestId("css-grid-panel").textContent).toContain("a Choose where it goes");
  });
});

describe("an edge that is pulled", () => {
  it("takes the slots it is pulled over, and says who gives way", async () => {
    const { onChange } = await edit();
    const { clientX, clientY } = slot(1, 2);
    const pointer = hold(edge("a", "e"), { clientX: clientX + 50, clientY });
    pointer.to(slot(1, 3));
    pointer.to({ clientX: slot(1, 3).clientX + 45, clientY });
    expect(says()).toBe("a3 columns wide, 1 row tall");
    expect(screen.getAllByTestId("css-grid-mark").map((mark) => mark.textContent)).toEqual(["b goes off the grid"]);
    pointer.letGo();
    expect(onChange).toHaveBeenCalledExactlyOnceWith({ kind: "areas", areas: ["a a a", "c d d", "e e e"] });
  });

  it("regression: changes nothing where it is let go outside the window", async () => {
    const { onChange } = await edit();
    const { clientX, clientY } = slot(1, 1);
    const pointer = hold(edge("a", "s"), { clientX, clientY: clientY + 20 });
    pointer.to(slot(2, 1));
    expect(says()).toContain("2 rows tall");
    pointer.to(outside);
    await waitFor(() => expect(says()).toBe("aLet go here: nothing changes"));
    pointer.letGo();
    expect(onChange).not.toHaveBeenCalled();
  });
});

describe("the corner that is pulled", () => {
  // The lower right of a widget over the columns 1 and 2 of the first row: 100 px each, 10 px between them, 40 px high.
  const corner = { clientX: 244, clientY: 174 };

  it("sets the width and the height, as one change, and leaves every slot whose it is", async () => {
    const { onChange } = await edit({ names: { a: "Alpha" } });
    const pointer = hold(edge("a", "se"), corner);
    pointer.to({ clientX: corner.clientX + 34, clientY: corner.clientY + 41 });
    expect(says()).toBe("AlphaColumn 2: 4 fr, 100 px wide\nRow 1: at least 80 px tall");
    expect(screen.queryAllByTestId("css-grid-mark")).toEqual([]);
    expect(screen.getByTestId("css-grid-sized").style).toMatchObject({ left: "34px", top: "34px" });
    expect(onChange).not.toHaveBeenCalled();
    pointer.letGo();
    expect(onChange).toHaveBeenCalledExactlyOnceWith({
      kind: "tracks",
      columns: ["3fr", "4fr", "2fr"],
      rows: ["minmax(80px, auto)", "auto", "auto"],
    });
    expect(said()).toBe("Alpha. Column 2: 4 fr, 100 px wide. Row 1: at least 80 px tall.");
  });

  it("writes only the size that was pulled", async () => {
    const { onChange } = await edit();
    const pointer = hold(edge("a", "se"), corner);
    pointer.to({ clientX: corner.clientX + 7, clientY: corner.clientY + 41 });
    pointer.letGo();
    expect(onChange).toHaveBeenLastCalledWith({ kind: "tracks", rows: ["minmax(80px, auto)", "auto", "auto"] });
  });

  it("stays under the pointer where the page is scrolled meanwhile", async () => {
    const { onChange } = await edit();
    const pointer = hold(edge("a", "se"), corner);
    pointer.to({ clientX: corner.clientX + 4, clientY: corner.clientY + 41 });
    expect(says()).toBe("aRow 1: at least 80 px tall");
    Object.assign(place, { top: 60, left: -34 });
    pointer.to({ clientX: corner.clientX, clientY: corner.clientY + 41 });
    await waitFor(() => expect(says()).toBe("aColumn 2: 4 fr, 100 px wide\nRow 1: at least 120 px tall"));
    pointer.letGo();
    expect(onChange).toHaveBeenCalledExactlyOnceWith({
      kind: "tracks",
      columns: ["3fr", "4fr", "2fr"],
      rows: ["minmax(120px, auto)", "auto", "auto"],
    });
  });

  it("belongs to an empty area, too", async () => {
    const { onChange } = await edit({ areas: ["empty-1 b"], cells: ["b"], emptyAreas: ["empty-1"] });
    const at = { clientX: 134, clientY: 174 };
    const pointer = hold(edge("empty-1", "se"), at);
    pointer.to({ clientX: at.clientX, clientY: at.clientY + 41 });
    expect(says()).toBe("Empty area 1Row 1: at least 80 px tall");
    pointer.letGo();
    expect(onChange).toHaveBeenCalledExactlyOnceWith({ kind: "tracks", rows: ["minmax(80px, auto)"] });
  });

  it("changes nothing where it is let go outside the window, or given up", async () => {
    const { onChange } = await edit();
    const pointer = hold(edge("a", "se"), corner);
    pointer.to({ clientX: corner.clientX + 34, clientY: corner.clientY + 41 });
    pointer.to(outside);
    await waitFor(() => expect(says()).toBe("aLet go here: nothing changes"));
    pointer.letGo();
    const again = hold(edge("a", "se"), corner);
    again.to({ clientX: corner.clientX + 34, clientY: corner.clientY + 41 });
    fireEvent.keyDown(document.body, { key: "Escape" });
    again.letGo();
    expect(onChange).not.toHaveBeenCalled();
  });

  it("is not there while only the names are shown: their sizes are not the page's. The edges stay", async () => {
    await edit();
    fireEvent.click(screen.getByRole("button", { name: "Only names" }));
    expect(() => edge("a", "se")).toThrow();
    expect(edge("a", "e")).toBeTruthy();
  });
});

describe("empty slots", () => {
  const EMPTY = ["a a a", ". . b", ". . b"];
  const at = (row: number, column: number) =>
    screen.getByRole("button", { name: `Empty slot, row ${row}, column ${column}` });

  it("become an area by pulling over them, whose list opens; it stays without a widget in it", async () => {
    const { onChange } = await edit({ areas: EMPTY });
    const pointer = hold(at(2, 1), slot(2, 1));
    pointer.to(slot(3, 2));
    expect(says()).toBe("New area2 columns wide, 2 rows tall");
    pointer.letGo();
    expect(onChange).toHaveBeenCalledExactlyOnceWith({
      kind: "areas",
      areas: ["a a a", "empty-1 empty-1 b", "empty-1 empty-1 b"],
      emptyAreas: ["empty-1"],
    });
    expect(screen.getByRole("dialog", { name: "Put into Empty area 1" })).toBeDefined();
    fireEvent.keyDown(document.body, { key: "Escape" });
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.getByTestId("css-grid-area").dataset["area"]).toBe("2-1/3-2");
  });

  it("regression: are listed in the order they were drawn, for the next new widget comes into the last one", async () => {
    const { onChange } = await edit({ areas: EMPTY });
    for (const column of [1, 2]) {
      const pointer = hold(at(2, column), slot(2, column));
      pointer.to(slot(3, column));
      pointer.letGo();
    }
    expect(onChange).toHaveBeenLastCalledWith({
      kind: "areas",
      areas: ["a a a", "empty-1 empty-2 b", "empty-1 empty-2 b"],
      emptyAreas: ["empty-1", "empty-2"],
    });
    // regression: by the name one sees, not by the one the page keeps it under.
    expect(said()).toBe("Empty area 2: rows 2 to 3, column 2.");
  });

  it("are asked about by a press: a widget comes there, or an empty area", async () => {
    const { onChange } = await edit({ areas: EMPTY });
    hold(at(2, 1), slot(2, 1)).letGo();
    expect(screen.getByRole("dialog", { name: "What goes here?" })).toBeDefined();
    fireEvent.click(screen.getByRole("button", { name: "Keep it as an empty area" }));
    expect(onChange).toHaveBeenLastCalledWith({
      kind: "areas",
      areas: ["a a a", "empty-1 . b", ". . b"],
      emptyAreas: ["empty-1"],
    });
    hold(at(3, 1), slot(3, 1)).letGo();
    fireEvent.click(screen.getByRole("button", { name: "b" }));
    expect(onChange).toHaveBeenLastCalledWith({ kind: "areas", areas: ["a a a", "empty-1 . .", "b . ."] });
  });
});

describe("the sizes a page has", () => {
  const PAGE = { areas: ["a b", "c c"], columns: ["repeat(2, 1fr)"] };

  it("regression: are nobody's business but a gesture's that changes them", async () => {
    const { onChange } = await edit(PAGE);
    const pointer = hold(bar("a"), slot(1, 1));
    pointer.to(slot(1, 2));
    pointer.letGo();
    expect(onChange).toHaveBeenCalledExactlyOnceWith({ kind: "areas", areas: ["b a", "c c"] });
  });

  it("regression: are counted as the browser counts them where one of them is changed", async () => {
    const { onChange } = await edit(PAGE);
    fireEvent.click(screen.getAllByTestId("css-grid-add-column")[1] ?? document.body, { detail: 1 });
    expect(onChange).toHaveBeenLastCalledWith({
      kind: "areas",
      areas: ["a . b", "c c c"],
      columns: ["1fr", "1fr", "1fr"],
    });
  });

  it("regression: and so where each of them is a function", async () => {
    const { onChange } = await edit({ ...PAGE, columns: ["repeat(2, minmax(0, 1fr))"] });
    fireEvent.click(screen.getAllByTestId("css-grid-add-column")[1] ?? document.body, { detail: 1 });
    expect(onChange.mock.lastCall?.[0]).toMatchObject({ columns: ["minmax(0, 1fr)", "1fr", "minmax(0, 1fr)"] });
  });

  it("regression: are the columns of a page with nothing on it", async () => {
    await edit({ areas: [], columns: ["repeat(3, 1fr)", "12rem"] });
    expect(screen.getAllByTestId("css-grid-head-column")).toHaveLength(4);
  });
});

describe("a number being typed", () => {
  it("regression: is a change of its own, before the next press begins anything", async () => {
    const { onChange } = await edit({ columns: ["1fr", "1fr", "1fr"] });
    fireEvent.click(screen.getByRole("button", { name: /^Column 1/ }), { detail: 1 });
    const number = screen.getByRole("textbox", { name: "Width of column 1" });
    expect(document.activeElement).toBe(number);
    fireEvent.change(number, { target: { value: "3" } });
    const pointer = hold(bar("a"), slot(1, 1));
    expect(onChange.mock.calls).toEqual([[{ kind: "tracks", columns: ["3fr", "1fr", "1fr"] }]]);
    pointer.to(slot(2, 1));
    pointer.letGo();
    expect(onChange).toHaveBeenCalledTimes(2);
    expect(onChange.mock.lastCall?.[0]).toMatchObject({ kind: "areas" });
  });
});
