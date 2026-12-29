/** "A new widget…" in the list of an area or a slot: where the host adds any, and exactly there. */
import { fireEvent, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { NewWidgetAsked } from "@wirework/react";
import { cssGridEngine } from "../../engine";
import { pageOf } from "../../__tests__/laid";
import { edit } from "./editing";
import { hold, laidOut, slot } from "./screen";

beforeEach(() => laidOut());

const asked = () => vi.fn<(asked: NewWidgetAsked) => void>();
const emptySlot = (row: number, column: number) =>
  screen.getByRole("button", { name: `Empty slot, row ${row}, column ${column}` });
const list = () => within(screen.getByTestId("css-grid-list"));
const added = (areas: string[], place: NewWidgetAsked["place"] | undefined, emptyAreas?: string[]) =>
  cssGridEngine.appendCell(
    pageOf({ areas, emptyAreas }),
    { id: "new", widget: "w", model: "widgets.new", template: "default" },
    "default",
    place,
  ).areas;

describe("a new widget", () => {
  it("is offered nowhere where the host adds none", async () => {
    await edit({ areas: ["a . ."] });
    fireEvent.click(emptySlot(1, 2), { detail: 0 });
    expect(list().queryByTestId("css-grid-new")).toBeNull();
  });

  it("is the first thing to choose, also where every widget has its place", async () => {
    await edit({ areas: ["a . ."], onNewWidget: asked() });
    fireEvent.click(emptySlot(1, 2), { detail: 0 });
    const [first] = list().getAllByRole("button");
    expect(first?.textContent).toBe("A new widget…");
    // Opened with the keyboard: Enter is enough.
    expect(document.activeElement).toBe(first);
  });

  it("regression: is asked for in the slot that was pressed", async () => {
    const onNewWidget = asked();
    const { onChange } = await edit({ areas: ["a . .", ". . a"], onNewWidget });
    fireEvent.click(emptySlot(2, 2), { detail: 0 });
    fireEvent.click(screen.getByTestId("css-grid-new"), { detail: 0 });
    expect(onNewWidget).toHaveBeenCalledTimes(1);
    expect(added(["a . .", ". . a"], onNewWidget.mock.lastCall?.[0].place)).toEqual(["a . .", ". new a"]);
    expect(onChange).not.toHaveBeenCalled();
  });

  it("regression: is asked for in the area whose list is open, not in the one drawn last", async () => {
    const onNewWidget = asked();
    const areas = ["a empty-1 empty-2"];
    const emptyAreas = ["empty-1", "empty-2"];
    await edit({ areas, emptyAreas, onNewWidget });
    fireEvent.click(screen.getByRole("button", { name: "Choose a widget… Empty area 1" }), { detail: 0 });
    fireEvent.click(screen.getByTestId("css-grid-new"), { detail: 0 });
    expect(added(areas, onNewWidget.mock.lastCall?.[0].place, emptyAreas)).toEqual(["a new empty-2"]);
  });

  it("is asked for in an area as soon as that is drawn", async () => {
    const onNewWidget = asked();
    const { onChange } = await edit({ areas: ["a . .", ". . ."], onNewWidget });
    const pointer = hold(emptySlot(1, 2), slot(1, 2));
    pointer.to(slot(2, 3));
    pointer.letGo();
    expect(onChange).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByTestId("css-grid-new"));
    expect(
      added(["a empty-1 empty-1", ". empty-1 empty-1"], onNewWidget.mock.lastCall?.[0].place, ["empty-1"]),
    ).toEqual(["a new new", ". new new"]);
  });

  it("regression: says where that is in the window: the slots the list is about, not the whole layout", async () => {
    const onNewWidget = asked();
    await edit({ areas: ["a . ."], onNewWidget });
    fireEvent.click(emptySlot(1, 2), { detail: 0 });
    const opened = screen.getByTestId("css-grid-list").closest("[data-opened]");
    if (opened === null) throw new Error("the list is about nothing");
    const beside = new DOMRect(120, 40, 100, 60);
    opened.getBoundingClientRect = () => beside;
    fireEvent.click(screen.getByTestId("css-grid-new"), { detail: 0 });
    expect(onNewWidget.mock.lastCall?.[0].beside).toBe(beside);
  });

  it("closes the list, and says what gets the focus back where nothing is added", async () => {
    const onNewWidget = asked();
    await edit({ areas: ["a . ."], onNewWidget });
    const pressed = emptySlot(1, 2);
    fireEvent.click(pressed, { detail: 0 });
    fireEvent.click(screen.getByTestId("css-grid-new"), { detail: 0 });
    expect(screen.queryByTestId("css-grid-new")).toBeNull();
    expect(onNewWidget.mock.lastCall?.[0].opener).toBe(pressed);
    expect(pressed.isConnected).toBe(true);
  });
});
