/**
 * A dialog pulled by its edge (doc/ADR/0033-page-structure-as-text.md, "Side by side"), as events: a pull begins at the
 * press and ends when the pointer is let go, and a window made smaller takes the dialog with it.
 */
import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useResizable } from "../use-resizable";

function Dialog() {
  const { box, grip } = useResizable();
  return (
    <div data-resizable="" data-testid="dialog" data-box={JSON.stringify(box)}>
      <button type="button" data-testid="corner" {...grip("se")} />
    </div>
  );
}
const box = (): unknown => JSON.parse(screen.getByTestId("dialog").dataset["box"] ?? "null");
const resizeWindow = (width: number, height: number) => {
  vi.stubGlobal("innerWidth", width);
  vi.stubGlobal("innerHeight", height);
  fireEvent(window, new Event("resize"));
};

afterEach(() => void vi.unstubAllGlobals());
beforeEach(() => {
  resizeWindow(1500, 1000);
  // jsdom has neither a layout nor a pointer to hold on to.
  HTMLElement.prototype.setPointerCapture = () => undefined;
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue(new DOMRect(100, 80, 900, 700));
});

describe("a dialog pulled by its corner", () => {
  it("follows the pointer from the press until it is let go", () => {
    render(<Dialog />);
    const corner = screen.getByTestId("corner");
    fireEvent.pointerMove(corner, { clientX: 500, clientY: 500 });
    expect(box()).toBeNull();
    fireEvent.pointerDown(corner, { button: 0, pointerId: 1, clientX: 1000, clientY: 780 });
    fireEvent.pointerMove(corner, { clientX: 1050, clientY: 760 });
    expect(box()).toEqual({ left: 100, top: 80, width: 950, height: 680 });
    fireEvent.lostPointerCapture(corner, { pointerId: 1 });
    fireEvent.pointerMove(corner, { clientX: 700, clientY: 600 });
    expect(box()).toEqual({ left: 100, top: 80, width: 950, height: 680 });
  });

  it("goes with a window that is made smaller, and is as large as it was until somebody pulls it", () => {
    render(<Dialog />);
    resizeWindow(700, 500);
    expect(box()).toBeNull();
    resizeWindow(1500, 1000);
    fireEvent.keyDown(screen.getByTestId("corner"), { key: "ArrowRight" });
    expect(box()).toEqual({ left: 100, top: 80, width: 932, height: 700 });
    resizeWindow(700, 500);
    expect(box()).toEqual({ left: 8, top: 8, width: 684, height: 484 });
  });

  it("regression: is never wider than what a phone shows of a page that is wider than the phone", () => {
    vi.stubGlobal("innerWidth", 541);
    const seen = { offsetLeft: 13, offsetTop: 305, width: 390, height: 844 };
    vi.stubGlobal("visualViewport", seen);
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue(new DOMRect(84, 72, 374, 716));
    render(<Dialog />);
    // Another part of it, since: no window has changed its size for that.
    Object.assign(seen, { offsetLeft: 76, offsetTop: 0 });
    fireEvent.keyDown(screen.getByTestId("corner"), { key: "ArrowRight" });
    expect(box()).toEqual({ left: 84, top: 72, width: 374, height: 716 });
  });

  it("regression: is again as somebody pulled it once the window has the room again", () => {
    render(<Dialog />);
    fireEvent.keyDown(screen.getByTestId("corner"), { key: "ArrowRight" });
    resizeWindow(700, 500);
    resizeWindow(960, 1000);
    expect(box()).toEqual({ left: 20, top: 80, width: 932, height: 700 });
    resizeWindow(1500, 1000);
    expect(box()).toEqual({ left: 100, top: 80, width: 932, height: 700 });
  });
});
