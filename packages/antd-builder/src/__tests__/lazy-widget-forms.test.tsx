/**
 * The forms a widget is set up in, whose code is a chunk of its own (doc/ADR/0018-lazy-widgets.md): the bar asks for it
 * when an edit begins, so nobody waits for it at a widget's Edit; a form that comes late takes the keyboard's place as
 * one that was there, and one that does not come stops nothing.
 */
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createStore } from "@wirework/store";
import { actions, contracts, counter, placedCounter, registryWith } from "./fixtures";

/** How the forms' code arrives: at once unless a test says otherwise. */
const network = { asked: 0, answer: (): Promise<void> => Promise.resolve() };
const nothing = () => undefined;
/** Long enough for whatever would be asked for by itself. */
const settled = () => act(() => new Promise((resolve) => setTimeout(resolve, 0)));

const given = { actions: actions(), store: createStore({ demo: { count: 1 } }) };
const catalog = { registry: registryWith(counter), contracts: contracts() };

/** The forms and the bar as the application starts with them: nothing of the forms is loaded yet. */
async function start() {
  const { WidgetBuilder, WidgetEditor } = await import("../lazy-widget-forms");
  const { Customized } = await import("./customized");
  return { WidgetBuilder, WidgetEditor, Customized };
}

// Read once before the first test, whose time would go into it.
beforeAll(start);
afterAll(() => void vi.doUnmock("../widget-forms"));
beforeEach(() => {
  // What was loaded is remembered for as long as the application is open.
  vi.resetModules();
  Object.assign(network, { asked: 0, answer: () => Promise.resolve() });
  vi.doMock("../widget-forms", async (original) => {
    network.asked++;
    await network.answer();
    return original();
  });
});

describe("the forms of a widget", () => {
  it("are asked for once, when an edit begins — not before, and not only when one opens", async () => {
    const { Customized, WidgetBuilder } = await start();
    const { rerender } = render(<Customized target="base" />);
    await settled();
    expect(network.asked).toBe(0);
    fireEvent.click(screen.getByTestId("page-edit"));
    await waitFor(() => expect(network.asked).toBe(1));
    await settled();
    // By the time one is opened it is there: no placeholder between.
    rerender(<WidgetBuilder {...given} {...catalog} page="demo" onAdd={nothing} />);
    expect(screen.getByTestId("widget-builder")).toBeDefined();
    expect(network.asked).toBe(1);
  });

  it("come where the bar did not ask ahead, and the one asked for takes the keyboard's place when it comes", async () => {
    let arrive = nothing;
    network.answer = () => new Promise<void>((resolve) => (arrive = () => void resolve()));
    const { WidgetBuilder } = await start();
    render(<WidgetBuilder {...given} {...catalog} page="demo" onAdd={nothing} asked={{}} />);
    expect(screen.getByRole("status", { name: "Loading widget form" })).toBeDefined();
    await waitFor(() => expect(network.asked).toBe(1));
    arrive();
    const card = await screen.findByTestId("widget-builder");
    expect(document.activeElement).toBe(card);
    expect(screen.getByTestId("widget-palette").getAttribute("data-state")).toBe("open");
  });

  it("say so in their place when their code does not arrive, and are there with Load again", async () => {
    network.answer = () => Promise.reject(new Error("the network is down"));
    const { WidgetEditor } = await start();
    render(<WidgetEditor {...given} cell={placedCounter()} onSave={nothing} onCancel={nothing} />);
    expect((await screen.findByRole("alert")).textContent).toContain('"widget form" could not be loaded');
    network.answer = () => Promise.resolve();
    fireEvent.click(screen.getByRole("button", { name: "Load again" }));
    expect((await screen.findByTestId("widget-editor")).getAttribute("data-cell")).toBe("custom-1");
  });
});
