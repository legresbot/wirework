/**
 * The forms a widget is set up in, whose code is a chunk of its own (doc/ADR/0018-lazy-widgets.md): the bar asks for it
 * when an edit begins, so nobody waits for it at a widget's Edit; a form that comes late takes the keyboard's place as
 * one that was there, and one that does not come stops nothing and is asked for again.
 */
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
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
    // A sentence, without the name of a module or the address of its file.
    expect((await screen.findByRole("alert")).textContent).toBe("The form could not be loaded. Load again");
    network.answer = () => Promise.resolve();
    fireEvent.click(screen.getByRole("button", { name: "Load again" }));
    expect((await screen.findByTestId("widget-editor")).getAttribute("data-cell")).toBe("custom-1");
  });

  it("regression: have the keyboard once Load again brought them, and give it back to the button they opened from", async () => {
    network.answer = () => Promise.reject(new Error("the network is down"));
    const { WidgetEditor } = await start();
    const page = (form: boolean) => (
      <>
        <button type="button">Edit: Visits</button>
        {form ? <WidgetEditor {...given} cell={placedCounter()} onSave={nothing} onCancel={nothing} /> : null}
      </>
    );
    const { rerender } = render(page(false));
    screen.getByRole("button", { name: "Edit: Visits" }).focus();
    rerender(page(true));
    const again = await screen.findByRole("button", { name: "Load again" });
    // Nobody pressed it yet: the keyboard is where it was.
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Edit: Visits" }));
    network.answer = () => Promise.resolve();
    again.focus();
    fireEvent.click(again);
    const form = await screen.findByTestId("widget-editor");
    expect(document.activeElement).not.toBe(document.body);
    expect(document.activeElement?.contains(form)).toBe(true);
    // From then on a press in it is the form's own affair.
    const [field] = within(form).getAllByRole("textbox");
    field?.focus();
    fireEvent.click(field ?? form);
    expect(document.activeElement).toBe(field);
    rerender(page(false));
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Edit: Visits" }));
  });

  it("regression: are asked for again by the next edit, when they did not arrive with the one before", async () => {
    network.answer = () => Promise.reject(new Error("the network is down"));
    const { Customized, WidgetEditor } = await start();
    const { rerender } = render(<Customized />);
    fireEvent.click(screen.getByTestId("page-edit"));
    await waitFor(() => expect(network.asked).toBeGreaterThan(0));
    await settled();
    fireEvent.click(screen.getByTestId("page-cancel"));
    const before = network.asked;
    network.answer = () => Promise.resolve();
    fireEvent.click(screen.getByTestId("page-edit"));
    await waitFor(() => expect(network.asked).toBeGreaterThan(before));
    await settled();
    rerender(<WidgetEditor {...given} cell={placedCounter()} onSave={nothing} onCancel={nothing} />);
    expect(screen.getByTestId("widget-editor")).toBeDefined();
  });
});
