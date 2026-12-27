/**
 * The bar's dialogs while their code is on the way, or does not arrive (doc/ADR/0018-lazy-widgets.md): it is asked for
 * with the first of them, one dialog waits for it at a time, and what failed is asked for again or put away.
 */
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { usePageExport, usePageToolbar, usePageViews } from "@wirework/builder";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { twoCounters } from "./customized";
import { layoutEngines, registryWith } from "./fixtures";

/** How the dialogs' code arrives: at once unless a test says otherwise. */
const network = { asked: 0, answer: (): Promise<void> => Promise.resolve() };
const gone = () => Promise.reject(new Error("the network is down"));

const registry = registryWith();
const engines = layoutEngines();
const nothing = () => undefined;

/** The bar as the application starts with it: nothing of it is loaded yet. */
async function bar() {
  const { CustomizeBar } = await import("../customize-bar");
  function Bar() {
    const mine = { engine: "list", cells: [] };
    const trees = twoCounters({ pages: { demo: { view: "mine", templates: { mine } } } });
    const shared = { registry, layoutEngines: engines, page: "demo", editLock: undefined };
    const toolbar = usePageToolbar({
      page: "demo",
      engines: ["list"],
      engine: "list",
      engineLock: "configured",
      onSelectEngine: nothing,
      editing: false,
      pendingChanges: 0,
      editLock: undefined,
      onEdit: nothing,
      onSave: nothing,
      onCancel: nothing,
      overlay: true,
      overlayLock: undefined,
      onToggleOverlay: nothing,
      target: "user",
    });
    const views = usePageViews({
      ...shared,
      commit: nothing,
      trees,
      target: "user",
      shown: "mine",
      cancelEditing: nothing,
    });
    const exporting = usePageExport({ ...shared, viewModels: trees.viewModels });
    return (
      <>
        <CustomizeBar toolbar={toolbar} views={views} exporting={exporting} />
        <button onClick={views.openSaveAs}>Name a view</button>
        <button onClick={exporting.open}>Export</button>
      </>
    );
  }
  render(<Bar />);
}
const press = (name: string) => fireEvent.click(screen.getByRole("button", { name }));
const failed = () => screen.findByText(/could not be loaded/);

afterAll(() => void vi.doUnmock("../customize-dialogs"));
beforeEach(() => {
  // The bar remembers what it has loaded, for as long as the application is open.
  vi.resetModules();
  Object.assign(network, { asked: 0, answer: () => Promise.resolve() });
  vi.doMock("../customize-dialogs", async (original) => {
    network.asked++;
    await network.answer();
    return original();
  });
});

describe("the dialogs of the bar", () => {
  it("are not asked for before one of them opens", async () => {
    await bar();
    // Long enough for whatever the bar would ask for by itself.
    await act(() => new Promise((resolve) => setTimeout(resolve, 0)));
    expect(network.asked).toBe(0);
    press("Name a view");
    expect(await screen.findByTestId("view-name")).toBeDefined();
    expect(network.asked).toBe(1);
  });

  it("regression: open one, the last asked for, when their code was long on the way", async () => {
    let arrive = nothing;
    network.answer = () => new Promise<void>((resolve) => (arrive = () => void resolve()));
    await bar();
    press("Name a view");
    press("Export");
    await waitFor(() => expect(network.asked).toBe(1));
    expect(screen.queryByRole("dialog")).toBeNull();
    arrive();
    expect(await screen.findByTestId("page-export-panel")).toBeDefined();
    expect(screen.queryByTestId("view-name")).toBeNull();
  });

  it("regression: open one, the last asked for, when their code arrives after it failed", async () => {
    network.answer = gone;
    await bar();
    press("Name a view");
    await failed();
    // The next one asks again by itself.
    press("Export");
    await waitFor(() => expect(network.asked).toBe(2));
    await failed();
    network.answer = () => Promise.resolve();
    press("Load again");
    expect(await screen.findByTestId("page-export-panel")).toBeDefined();
    expect(screen.queryByTestId("view-name")).toBeNull();
  });

  it("regression: can be put away when their code did not arrive, and are there when it does the next time", async () => {
    network.answer = gone;
    await bar();
    press("Name a view");
    await failed();
    press("Close");
    expect(screen.queryByText(/could not be loaded/)).toBeNull();
    expect(document.activeElement).toBe(screen.getByTestId("page-edit"));
    network.answer = () => Promise.resolve();
    press("Export");
    expect(await screen.findByTestId("page-export-panel")).toBeDefined();
    expect(screen.queryByTestId("view-name")).toBeNull();
  });
});
