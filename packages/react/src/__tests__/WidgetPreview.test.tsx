/** The picture of a widget: as large as it is asked for, or as wide as its place and as high as the widget is. */
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { WidgetPreview, type WidgetPreviewProps } from "../WidgetPreview";
import { echo } from "./fixtures";

const drawn = (props: Partial<WidgetPreviewProps> = {}) => {
  render(
    <WidgetPreview definition={echo} viewModel={{ inputs: { value: "a.b" } }} seed={{ a: { b: "Hi" } }} {...props} />,
  );
  const frame = screen.getByTestId("widget-preview");
  const inside = frame.firstElementChild;
  if (!(inside instanceof HTMLElement)) throw new Error("nothing is drawn");
  return { frame, inside };
};

describe("WidgetPreview", () => {
  it("draws the widget on its own data, and nobody can reach into it", () => {
    const { frame } = drawn();
    expect(frame.textContent).toBe("Hi");
    expect(frame.hasAttribute("inert")).toBe(true);
  });

  it("is as large as it is asked for: drawn larger and scaled down into it", () => {
    const { frame, inside } = drawn({ width: 200, height: 100, scale: 0.5 });
    expect([frame.style.width, frame.style.height]).toEqual(["200px", "100px"]);
    expect([inside.style.width, inside.style.height, inside.style.transform]).toEqual(["400px", "200px", "scale(0.5)"]);
  });

  it("is as wide as its place where that is asked for", () => {
    const { frame, inside } = drawn({ width: "fill", height: 100, scale: 0.5 });
    expect([frame.style.width, inside.style.width]).toEqual(["100%", "200%"]);
  });

  it("regression: is no higher than the widget where it grows, and no wider than its place: no fixed height, no transform", () => {
    const { frame, inside } = drawn({ width: "fill", height: 150, scale: 0.8, grows: true });
    expect([frame.style.width, frame.style.height, frame.style.maxHeight]).toEqual(["100%", "", "150px"]);
    expect([inside.style.width, inside.style.transform]).toEqual(["", ""]);
  });
});
