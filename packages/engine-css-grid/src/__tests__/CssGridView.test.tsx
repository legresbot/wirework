/**
 * The grid as it is read, and what an edit does to it: the tools are fetched with the first one, laid over the page and
 * taken away again, and the widgets are the same elements through all of it.
 */
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import { gridViewWith } from "../CssGridView";
import { Laid } from "./laid";

/** How the tools' code arrives: at once unless a test says otherwise. */
const network = { asked: 0, answer: (): Promise<void> => Promise.resolve() };
beforeEach(() => void Object.assign(network, { asked: 0, answer: () => Promise.resolve() }));

/** A renderer that has nothing of its tools yet. */
const freshView = () =>
  gridViewWith(async () => {
    network.asked++;
    await network.answer();
    return import("../edit/GridEditor");
  });

const AREAS = ["a a b", "c d d"];
const field = (id: string) => screen.getByRole<HTMLTextAreaElement>("textbox", { name: `Content of ${id}` });
const grid = () => screen.getByTestId("css-grid");
const tools = () => screen.queryByTestId("css-grid-toolbar");
const settled = () => act(() => new Promise((resolve) => setTimeout(resolve, 0)));

describe("a page on a css grid", () => {
  it("is the picture, its sizes and its gap as the page says them, and asks for no tools", async () => {
    render(<Laid view={freshView()} editable={false} areas={AREAS} columns={["1fr", "2fr", "12rem"]} gap="1rem" />);
    await settled();
    expect(network.asked).toBe(0);
    expect(grid().style.gridTemplateAreas).toBe('"a a b" "c d d"');
    expect(grid().style.gridTemplateColumns).toBe("1fr 2fr 12rem");
    expect(grid().style.gap).toBe("1rem");
    expect(tools()).toBeNull();
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("stays as it is read, with a line above it, while its tools are on their way", async () => {
    let arrive = (): void => undefined;
    network.answer = () => new Promise<void>((resolve) => (arrive = resolve));
    render(<Laid view={freshView()} areas={AREAS} />);
    const line = await screen.findByRole("status", { name: "Loading layout tools" });
    expect(line.textContent).toBe("The tools for the layout are on their way…");
    expect(grid().style.gridTemplateAreas).toBe('"a a b" "c d d"');
    arrive();
    expect(await screen.findByTestId("css-grid-toolbar")).toBeDefined();
    expect(screen.queryByRole("status")).toBeNull();
  });

  it("keeps every widget, what is typed in it and what has the focus when an edit begins, the tools come and it ends", async () => {
    const view = freshView();
    const { rerender } = render(<Laid view={view} editable={false} areas={AREAS} />);
    const before = ["a", "b", "c", "d"].map(field);
    fireEvent.change(field("a"), { target: { value: "typed" } });
    field("c").focus();
    const same = () => {
      expect(["a", "b", "c", "d"].map(field)).toEqual(before);
      before.forEach((element, index) => expect(field("abcd"[index] ?? "")).toBe(element));
      expect(field("a").value).toBe("typed");
      expect(document.activeElement).toBe(field("c"));
    };
    rerender(<Laid view={view} editable areas={AREAS} />);
    same();
    await screen.findByTestId("css-grid-toolbar");
    same();
    rerender(<Laid view={view} editable={false} areas={AREAS} />);
    same();
  });

  it("says so when its tools do not arrive, stays the page it is, and has them with Load again", async () => {
    network.answer = () => Promise.reject(new Error("the network is down"));
    render(<Laid view={freshView()} areas={AREAS} />);
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toBe("The tools for the layout could not be loaded. The page is unchanged. Load again");
    expect(grid().style.gridTemplateAreas).toBe('"a a b" "c d d"');
    expect(field("a")).toBeDefined();
    network.answer = () => Promise.resolve();
    const again = screen.getByRole("button", { name: "Load again" });
    again.focus();
    fireEvent.click(again);
    // The button is gone; the keyboard is where it was, and the next Tab is in the tools.
    expect(document.activeElement).not.toBe(document.body);
    const bar = await screen.findByTestId("css-grid-toolbar");
    expect(document.activeElement?.contains(bar)).toBe(true);
  });

  it("asks again with the next edit for tools that did not arrive with the one before", async () => {
    network.answer = () => Promise.reject(new Error("the network is down"));
    const view = freshView();
    const { rerender } = render(<Laid view={view} areas={AREAS} />);
    await screen.findByRole("alert");
    rerender(<Laid view={view} editable={false} areas={AREAS} />);
    network.answer = () => Promise.resolve();
    rerender(<Laid view={view} areas={AREAS} />);
    expect(await screen.findByTestId("css-grid-toolbar")).toBeDefined();
    expect(network.asked).toBe(2);
  });

  it("is the reader's page again when the edit ends: no heads, no sizes of edit mode, nothing left over", async () => {
    const view = freshView();
    const { rerender, container } = render(<Laid view={view} editable={false} areas={AREAS} />);
    const read = container.innerHTML;
    rerender(<Laid view={view} areas={AREAS} />);
    await screen.findByTestId("css-grid-toolbar");
    expect(container.innerHTML).not.toBe(read);
    rerender(<Laid view={view} editable={false} areas={AREAS} />);
    await waitFor(() => expect(container.innerHTML).toBe(read));
  });

  it("shows a widget with no slot below the grid to its readers, and as a name in the tray while it is laid out", async () => {
    const view = freshView();
    const { rerender } = render(<Laid view={view} editable={false} areas={["a b"]} cells={["a", "b", "off"]} />);
    const off = field("off");
    const item = off.closest<HTMLElement>("[data-testid=css-grid-item]");
    expect(item?.hidden).toBe(false);
    rerender(<Laid view={view} areas={["a b"]} cells={["a", "b", "off"]} />);
    await screen.findByTestId("css-grid-toolbar");
    expect(item?.hidden).toBe(true);
    expect(screen.getByTestId("css-grid-tag").textContent).toContain("off");
    expect(item?.contains(off)).toBe(true);
  });

  it("has no picture of its own for one the browser would drop, and each widget it could not place in a row below", async () => {
    const view = freshView();
    const { rerender } = render(<Laid view={view} editable={false} areas={["a a", "a b"]} />);
    expect(grid().style.gridTemplateAreas).toBe("");
    rerender(<Laid view={view} areas={["a a", "a b"]} />);
    await screen.findByTestId("css-grid-toolbar");
    const item = field("a").closest<HTMLElement>("[data-testid=css-grid-item]");
    expect(item?.style.gridRow).toBe("4 / 5");
  });
});
