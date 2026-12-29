/** The heads of the rows and columns: sizes in their menu, one more at any line, one gone; and the bar above the grid. */
import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { pageOf } from "../../__tests__/laid";
import { edge, edit, nameOf, said } from "./editing";
import { hold, laidOut, place, slot } from "./screen";

beforeEach(() => laidOut());

const head = (name: string) => screen.getByRole("button", { name: new RegExp(`^${name},`) });
const focused = () => document.activeElement;
const typed = (field: HTMLElement, value: string) => {
  fireEvent.change(field, { target: { value } });
  fireEvent.keyDown(field, { key: "Enter" });
};
const COLUMNS = ["1fr", "1fr", "12rem"];

describe("a head", () => {
  it("says its number, its size and how wide it is, and opens its menu on the number that is typed", async () => {
    const { onChange } = await edit({ columns: COLUMNS });
    fireEvent.click(head("Column 1"), { detail: 1 });
    const menu = screen.getByRole("dialog", { name: "Column 1" });
    const number = within(menu).getByRole("textbox", { name: "Width of column 1" });
    expect(focused()).toBe(number);
    typed(number, "2");
    expect(onChange).toHaveBeenCalledExactlyOnceWith({ kind: "tracks", columns: ["2fr", "1fr", "12rem"] });
    expect(within(menu).getByTestId("css-grid-size-means").textContent).toContain("2 of 3 parts: twice as wide");
    expect(said()).toBe("Column 1, flexible, 2 fr.");
  });

  it("regression: opened with a key has the focus on the chosen kind, so that Tab goes on to its number", async () => {
    await edit({ columns: COLUMNS });
    head("Column 1").focus();
    fireEvent.click(head("Column 1"), { detail: 0 });
    expect(focused()).toBe(screen.getByRole("radio", { name: "Flexible" }));
    fireEvent.keyDown(document.body, { key: "Escape" });
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(focused()).toBe(head("Column 1"));
  });

  it("keeps the size it has on the page when another kind is chosen", async () => {
    const { onChange } = await edit({ columns: COLUMNS });
    fireEvent.click(head("Column 1"), { detail: 1 });
    fireEvent.click(screen.getByRole("radio", { name: "Fixed" }));
    expect(onChange).toHaveBeenLastCalledWith({ kind: "tracks", columns: ["100px", "1fr", "12rem"] });
    fireEvent.change(screen.getByRole("combobox", { name: "Unit of column 1" }), { target: { value: "rem" } });
    expect(onChange).toHaveBeenLastCalledWith({ kind: "tracks", columns: ["6.25rem", "1fr", "12rem"] });
  });

  it("refuses what is no number in words, and the size stays", async () => {
    const { onChange } = await edit({ columns: COLUMNS });
    fireEvent.click(head("Column 1"), { detail: 1 });
    typed(screen.getByRole("textbox", { name: "Width of column 1" }), "wide");
    expect(screen.getByRole("alert").textContent).toBe("A number above 0, for example 1.5");
    expect(onChange).not.toHaveBeenCalled();
  });

  it("regression: refuses what would be rounded to nothing, or is more than any page can use", async () => {
    const { onChange } = await edit({ columns: COLUMNS, gap: "8px" });
    fireEvent.click(head("Column 1"), { detail: 1 });
    const field = screen.getByRole("textbox", { name: "Width of column 1" });
    typed(field, "0.001");
    expect(screen.getByRole("alert").textContent).toBe("At least 0.01");
    typed(field, "9".repeat(25));
    expect(screen.getByRole("alert").textContent).toBe("At most 10000");
    typed(field, "0");
    expect(screen.getByRole("alert").textContent).toBe("A number above 0, for example 1.5");
    typed(screen.getByRole("textbox", { name: "Gap" }), "10001");
    expect(within(screen.getByTestId("css-grid-gap")).getByRole("alert").textContent).toBe("At most 10000");
    expect(onChange).not.toHaveBeenCalled();
    typed(field, "1.004");
    // What is too fine to be seen is no change.
    expect(onChange).not.toHaveBeenCalled();
    expect(field).toHaveProperty("value", "1");
  });

  it("regression: is closed for good when somebody else takes its column away, and the last head has the focus", async () => {
    const { again } = await edit();
    fireEvent.click(head("Column 3"), { detail: 0 });
    expect(screen.getByRole("dialog").contains(focused())).toBe(true);
    again({ saved: pageOf({ areas: ["a b", "c d"] }) });
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(focused()).toBe(head("Column 2"));
    again({ saved: pageOf({ areas: ["a b e", "c d e"] }) });
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("regression: is closed as well when it would be another column's by now, and what is being typed is nobody's", async () => {
    const { again, onChange } = await edit({ columns: COLUMNS });
    fireEvent.click(head("Column 1"), { detail: 0 });
    fireEvent.change(screen.getByRole("textbox", { name: "Width of column 1" }), { target: { value: "7" } });
    again({ saved: pageOf({ areas: ["a b", "d d", "e e"], columns: ["1fr", "12rem"] }) });
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(focused()).toBe(head("Column 1"));
    fireEvent.click(head("Column 1"), { detail: 0 });
    again({ saved: pageOf({ areas: [". a b", ". d d", ". e e"], columns: ["9rem", "1fr", "12rem"] }) });
    expect(screen.queryByRole("dialog")).toBeNull();
    fireEvent.click(head("Row 2"), { detail: 0 });
    again({ saved: pageOf({ areas: [". d d", ". e e"] }) });
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(focused()).toBe(head("Row 2"));
    expect(onChange).not.toHaveBeenCalled();
  });

  it("stays open when somebody else moves a widget, or sets a size", async () => {
    const { again } = await edit({ columns: COLUMNS });
    fireEvent.click(head("Column 1"), { detail: 0 });
    again({ saved: pageOf({ areas: ["b a a", "c d d", "e e e"], columns: ["2fr", "1fr", "12rem"] }) });
    expect(screen.getByRole("dialog", { name: "Column 1" }).contains(focused())).toBe(true);
  });

  it("adds a row beside its own and removes one, reads out both, and the focus is on a head", async () => {
    const { onChange } = await edit({ rows: ["1px", "2px", "3px"] });
    fireEvent.click(head("Row 2"), { detail: 0 });
    fireEvent.click(screen.getByRole("button", { name: "Add a row below" }), { detail: 0 });
    expect(onChange).toHaveBeenLastCalledWith({
      kind: "areas",
      areas: ["a a b", "c d d", ". . .", "e e e"],
      rows: ["1px", "2px", "auto", "3px"],
    });
    expect(said()).toBe("Row 3 added.");
    expect(focused()).toBe(head("Row 3"));
    fireEvent.click(head("Row 3"), { detail: 0 });
    fireEvent.click(screen.getByRole("button", { name: "Remove row 3" }), { detail: 0 });
    expect(onChange).toHaveBeenLastCalledWith({
      kind: "areas",
      areas: ["a a b", "c d d", "e e e"],
      rows: ["1px", "2px", "3px"],
    });
    expect(said()).toBe("Row 3 removed.");
    expect(focused()).toBe(head("Row 2"));
  });

  it("says who would lose their only place, and does not go then", async () => {
    await edit({ names: { c: "Gamma" } });
    fireEvent.click(head("Column 1"), { detail: 1 });
    const remove = screen.getByRole<HTMLButtonElement>("button", { name: "Remove column 1" });
    expect(remove.disabled).toBe(true);
    expect(screen.getByRole("dialog").textContent).toContain("Only here: Gamma. Move it first.");
  });

  it("is one stop of the Tab key with its “+”, and the arrow keys go through them", async () => {
    const { onChange } = await edit();
    const stops = screen.getAllByTestId(/^css-grid-(head|add)-column$/).filter((stop) => stop.tabIndex === 0);
    expect(stops).toEqual([head("Column 1")]);
    head("Column 1").focus();
    fireEvent.keyDown(head("Column 1"), { key: "ArrowRight" });
    const plus = screen.getByRole("button", { name: "Add a column between columns 1 and 2" });
    expect(focused()).toBe(plus);
    fireEvent.click(plus, { detail: 0 });
    expect(onChange).toHaveBeenCalledExactlyOnceWith({ kind: "areas", areas: ["a a a b", "c . d d", "e e e e"] });
    // The “+” that was pressed is still there and has the focus: one more is one more press.
    expect(focused()?.getAttribute("data-testid")).toBe("css-grid-add-column");
  });
});

describe("“+” at the grid's end", () => {
  it.each(["column", "row"])(
    "regression: is at the end again and has the focus after it has made a %s",
    async (axis) => {
      const { onChange } = await edit();
      const plus = screen.getAllByTestId(`css-grid-add-${axis}`).at(-1);
      act(() => plus?.focus());
      if (plus !== undefined) fireEvent.click(plus, { detail: 0 });
      expect(focused()?.getAttribute("data-testid")).toBe(`css-grid-add-${axis}`);
      expect(focused()?.getAttribute("data-line")).toBe("4");
      expect(onChange).toHaveBeenCalledTimes(1);
    },
  );
});

describe("the line between two heads", () => {
  it("shares the width of both by pulling, as one change when it is let go", async () => {
    const { onChange } = await edit({ columns: ["1fr", "1fr", "12rem"] });
    const [line] = screen.getAllByTestId("css-grid-pull-column");
    if (line === undefined) throw new Error("no line");
    const at = { clientX: 140, clientY: 110 };
    const pointer = hold(line, at);
    pointer.to({ clientX: 107, clientY: 110 });
    expect(screen.getByTestId("css-grid-says").textContent).toContain("Column 1 : Column 2 = 1 : 2");
    expect(onChange).not.toHaveBeenCalled();
    pointer.letGo();
    expect(onChange).toHaveBeenCalledExactlyOnceWith({ kind: "tracks", columns: ["1fr", "2fr", "12rem"] });
  });

  it("regression: follows the pointer where the page is scrolled sideways meanwhile", async () => {
    await edit({ columns: ["1fr", "1fr", "12rem"] });
    const [line] = screen.getAllByTestId("css-grid-pull-column");
    if (line === undefined) throw new Error("no line");
    const at = { clientX: 140, clientY: 110 };
    const pointer = hold(line, at);
    pointer.to({ clientX: 107, clientY: 110 });
    Object.assign(place, { left: -66 });
    pointer.to({ clientX: 108, clientY: 110 });
    await waitFor(() => {
      expect(screen.getByTestId("css-grid-says").textContent).toContain("Column 1 : Column 2 = 2 : 1");
    });
  });

  it("shows on the heads what the sizes would be, as long as it or a corner is pulled", async () => {
    await edit();
    const heads = () =>
      screen.getAllByTestId(/^css-grid-head-(row|column)$/).map((head) => head.getAttribute("aria-label"));
    const pulled = () =>
      [...document.querySelectorAll<HTMLElement>("[data-pulled] > [aria-haspopup]")].map((head) =>
        head.getAttribute("aria-label"),
      );
    const before = heads();
    // The corner of a widget over two columns: the line between the second and the third, and the one below its row.
    const corner = { clientX: 244, clientY: 174 };
    const pointer = hold(edge("a", "se"), corner);
    pointer.to({ clientX: corner.clientX, clientY: corner.clientY + 41 });
    expect(pulled()).toEqual(["Row 1, at least 80 px"]);
    pointer.to({ clientX: corner.clientX - 34, clientY: corner.clientY + 41 });
    await waitFor(() =>
      expect(pulled().map((name) => name?.replace(/, \d+ px$/, ""))).toEqual([
        "Column 1, flexible, 3 fr",
        "Column 2, flexible, 2 fr",
        "Column 3, flexible, 4 fr",
        "Row 1, at least 80 px",
      ]),
    );
    fireEvent.keyDown(document.body, { key: "Escape" });
    expect(heads()).toEqual(before);
    expect(pulled()).toEqual([]);
    pointer.letGo();
  });
});

describe("the bar above the grid", () => {
  it("sets the gap, also to none", async () => {
    const { onChange } = await edit({ gap: "8px" });
    typed(screen.getByRole("textbox", { name: "Gap" }), "0");
    expect(onChange).toHaveBeenCalledExactlyOnceWith({ kind: "tracks", gap: "0px" });
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("shows only the names, and which of the widgets are hidden now", async () => {
    await edit({ notShown: ["b"] });
    expect(screen.queryByText("hidden now")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Only names" }));
    expect(document.querySelector("[data-look]")?.getAttribute("data-look")).toBe("names");
    expect(screen.getByText("hidden now").closest("[data-testid=css-grid-handle]")?.getAttribute("data-cell")).toBe(
      "b",
    );
  });

  it("puts a picture right that the browser would not take", async () => {
    const { onChange } = await edit({ areas: ["a a", "a ghost"], cells: ["a"], names: { a: "Alpha" } });
    const faults = screen.getAllByTestId("css-grid-fault").map((fault) => fault.textContent);
    expect(faults).toEqual([
      'Row 2, column 2 is for "ghost", which is no widget of this page. Empty it',
      "Alpha does not fill a rectangle, so the browser takes no notice of the layout. Make it a rectangle",
    ]);
    fireEvent.click(screen.getByRole("button", { name: "Empty it" }));
    expect(onChange).toHaveBeenLastCalledWith({ kind: "areas", areas: ["a a", "a ."] });
    // regression: the button is gone with what was wrong, the focus is on what was put right.
    expect(focused()).toBe(screen.getByRole("button", { name: "Empty slot, row 2, column 2" }));
    fireEvent.click(screen.getByRole("button", { name: "Make it a rectangle" }));
    expect(screen.queryByTestId("css-grid-fault")).toBeNull();
    expect(focused()).toBe(nameOf("a"));
    expect(said()).toBe("The layout is put right.");
    expect(screen.getByTestId("css-grid-frame").dataset["area"]).toBe("1-1/2-2");
  });

  it("regression: tells two things apart that are wrong with two widgets of one name", async () => {
    const complaint = vi.spyOn(console, "error").mockImplementation(() => undefined);
    await edit({ areas: ["a b", "b a"], names: { a: "Table", b: "Table" } });
    expect(screen.getAllByTestId("css-grid-fault")).toHaveLength(2);
    expect(complaint).not.toHaveBeenCalled();
  });
});

describe("a page too narrow for its columns", () => {
  it("begins with the names, and a tap on one picks it up", async () => {
    laidOut(390);
    vi.spyOn(Element.prototype, "clientWidth", "get").mockReturnValue(390);
    const { onChange } = await edit();
    expect(screen.getByRole("button", { name: "Only names" }).getAttribute("aria-pressed")).toBe("true");
    const [bar] = screen.getAllByTestId("css-grid-handle");
    if (bar === undefined) throw new Error("no bar");
    hold(bar, slot(1, 1), { finger: true }).letGo();
    fireEvent.click(screen.getByTestId("css-grid-aim"), slot(2, 1));
    expect(screen.getByTestId("css-grid-panel").textContent).toContain("swaps places and sizes with c");
    fireEvent.click(screen.getByRole("button", { name: "Put it here" }), { detail: 1 });
    expect(onChange).toHaveBeenCalledExactlyOnceWith({ kind: "areas", areas: ["c c b", "a d d", "e e e"] });
  });
});
