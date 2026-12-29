/**
 * WidgetEditor — the dialog that sets a placed cell up: the form is prefilled
 * from the cell's resolved view model, Apply reports what was collected,
 * closing it reports nothing, and a user's own view locks the bindings.
 */
import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { AnyWidgetDefinition } from "@wirework/schema";
import type { ResolvedCellOk } from "@wirework/engine";
import type { EditableCell } from "@wirework/builder";
import { createStore } from "@wirework/store";
import { labelContract } from "@wirework/widget-contracts";
import { WidgetEditor, type WidgetEditorProps } from "../widget-editor";
import { conditionFieldId, portFieldId, reactionFieldId, settingFieldId } from "../widget-form";
import { actions, placedCounter } from "./fixtures";
import { findQuestion, isAsked, openStep } from "./in-dialog";

function renderEditor(bindingsLocked = false, templates?: WidgetEditorProps["templates"]) {
  const onSave = vi.fn();
  const onCancel = vi.fn();
  const cell = placedCounter();
  render(
    <WidgetEditor
      cell={cell}
      store={createStore({ demo: { count: 1 } })}
      actions={actions()}
      bindingsLocked={bindingsLocked}
      templates={templates}
      onSave={onSave}
      onCancel={onCancel}
    />,
  );
  return { cell, onSave, onCancel };
}

/** The standard label, placed, as `text` says it. */
const placedLabel = (viewModel: Record<string, unknown>): EditableCell => {
  const definition: AnyWidgetDefinition = { ...labelContract, type: "antd-label", component: () => null };
  const { key, model, template = "default" } = placedCounter();
  const cell: ResolvedCellOk = {
    key,
    model,
    template,
    widget: "antd-label",
    viewModel: { on: {}, ...viewModel },
    definition,
  };
  return { ...cell, definition };
};
const editorOf = (cell: EditableCell, more: Partial<WidgetEditorProps> = {}) => {
  const [onSave, onCancel] = [vi.fn(), vi.fn()];
  const store = createStore({ run: { name: "Nightly" } });
  const editor = (cell: EditableCell) => (
    <WidgetEditor cell={cell} store={store} actions={actions()} onSave={onSave} onCancel={onCancel} {...more} />
  );
  const { rerender } = render(editor(cell));
  return { onSave, onCancel, again: (cell: EditableCell) => rerender(editor(cell)) };
};
const path = () => within(screen.getByTestId(portFieldId("text"))).getByRole<HTMLInputElement>("combobox");
const label = () => screen.getByTestId<HTMLInputElement>(settingFieldId("label"));
const type = (element: HTMLElement, value: string) => fireEvent.change(element, { target: { value } });

describe("a widget set up in the dialog", () => {
  it("asks for the text of a widget that has one, and Enter applies it", () => {
    const { onSave } = editorOf(placedLabel({ text: "Hello", inputs: {} }));
    const text = screen.getByTestId<HTMLInputElement>(settingFieldId("text"));
    expect(screen.queryByTestId(portFieldId("text"))).toBeNull();
    expect(document.activeElement).toBe(text);
    type(text, "Goodbye");
    fireEvent.keyDown(text, { key: "Enter" });
    expect(onSave.mock.lastCall?.[2]).toMatchObject({ text: "Goodbye" });
  });

  it("regression: asks for the data where the page's data says the text: a text nobody sees is no question", () => {
    const { onSave } = editorOf(placedLabel({ text: "Hello", inputs: { text: "run.name" } }));
    expect(screen.queryByTestId(settingFieldId("text"))).toBeNull();
    expect(path().value).toBe("run.name");
    type(path(), "run.title");
    fireEvent.click(screen.getByTestId("widget-save"));
    expect(onSave.mock.lastCall?.[1]).toMatchObject({ inputs: { text: "run.title" } });
  });

  it("regression: says there, too, that the data is everyone's to change, or that it cannot be changed here", () => {
    const bound = placedLabel({ text: "Hello", inputs: { text: "run.name" } });
    const { again } = editorOf({ ...bound, wiring: "everyones" });
    expect(within(screen.getByTestId("widget-basics")).getByTestId("wiring-for-everyone").textContent).toContain(
      "change for everyone",
    );
    again({ ...bound, wiring: "locked" });
    expect(within(screen.getByTestId("widget-basics")).getByTestId("bindings-locked")).toBeDefined();
    expect(path().disabled).toBe(true);
  });

  it("says nothing about data where none is asked for: a text is the role's own", () => {
    editorOf({ ...placedLabel({ text: "Hello", inputs: {} }), wiring: "everyones" });
    expect(screen.queryByTestId("wiring-for-everyone")).toBeNull();
    openStep("inputs");
    expect(screen.getByTestId("wiring-for-everyone")).toBeDefined();
  });

  it("closes at once while nothing was changed, by Escape as by its cross", () => {
    const { onCancel } = editorOf(placedCounter());
    fireEvent.keyDown(label(), { key: "Escape" });
    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(isAsked()).toBe(false);
  });

  it("regression: is not left by the Enter that opened it, held a little long", () => {
    const { onSave } = editorOf(placedLabel({ text: "Hello", inputs: {} }));
    const text = screen.getByTestId(settingFieldId("text"));
    expect(fireEvent.keyDown(text, { key: "Enter", repeat: true })).toBe(false);
    expect(onSave).not.toHaveBeenCalled();
  });

  it("regression: asks before what was typed is lost", async () => {
    const { onCancel } = editorOf(placedCounter());
    type(label(), "Total");
    fireEvent.keyDown(label(), { key: "Escape" });
    const question = await findQuestion();
    expect(question.textContent).toContain("Close without applying the changes?");
    expect(onCancel).not.toHaveBeenCalled();
    fireEvent.click(within(question).getByRole("button", { name: "Go on" }));
    expect(label().value).toBe("Total");
    fireEvent.click(screen.getByTestId("widget-cancel"));
    fireEvent.click(within(await findQuestion()).getByRole("button", { name: "Close" }));
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it("regression: asks also where another change of the page has taken what was typed along", async () => {
    const cell = placedCounter();
    const { onCancel, again } = editorOf(cell);
    type(label(), "Total");
    const bindings = { inputs: { value: "demo.count" }, on: { changed: [{ set: "demo.count" }] } };
    again({ ...cell, taken: { bindings, settings: { label: "Total" }, rewired: false } });
    fireEvent.click(screen.getByTestId("widget-cancel"));
    expect(await findQuestion()).toBeDefined();
    expect(onCancel).not.toHaveBeenCalled();
  });

  it("is about the widget on the page: it stands beside it", () => {
    const cell = document.createElement("div");
    cell.className = "ww-cell";
    cell.dataset["cell"] = "custom-1";
    const place = DOMRect.fromRect({ x: 100, y: 200, width: 50, height: 30 });
    cell.getClientRects = () => [place] as unknown as DOMRectList;
    cell.getBoundingClientRect = () => place;
    document.body.append(cell);
    const width = vi.spyOn(HTMLElement.prototype, "offsetWidth", "get").mockReturnValue(1000);
    vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockReturnValue(700);
    editorOf(placedCounter());
    expect(width).toHaveBeenCalled();
    expect(screen.getByTestId("widget-editor").style.top).toBe("0px");
    cell.remove();
    vi.restoreAllMocks();
  });
});

describe("WidgetEditor", () => {
  it("opens on the cell, prefilled from its view model", () => {
    renderEditor();
    expect(screen.getByTestId("widget-editor").getAttribute("data-cell")).toBe("custom-1");
    openStep("inputs");
    expect(screen.getByTestId(portFieldId("value")).querySelector("input")?.value).toBe("demo.count");
    openStep("events");
    expect(screen.getByTestId<HTMLInputElement>(reactionFieldId("changed", "set")).value).toBe("demo.count");
    openStep("settings");
    expect(screen.getByTestId<HTMLInputElement>(settingFieldId("label")).value).toBe("Count");
  });

  it("saves what the form collected, for the cell it edits", () => {
    const { cell, onSave } = renderEditor();
    fireEvent.change(screen.getByTestId(settingFieldId("label")), { target: { value: "Total" } });
    fireEvent.click(screen.getByTestId("widget-save"));
    expect(onSave).toHaveBeenCalledTimes(1);
    const [saved, bindings, settings, rewired] = onSave.mock.calls[0] ?? [];
    expect(saved).toBe(cell);
    expect(bindings).toEqual({ inputs: { value: "demo.count" }, on: { changed: [{ set: "demo.count" }] } });
    expect(settings).toEqual({ label: "Total" });
    expect(rewired).toBe(false);
    // … and says so when what the widget reads was changed: that is everyone's, whoever the settings are for.
    fireEvent.change(screen.getByTestId(reactionFieldId("changed", "set")), { target: { value: "demo.other" } });
    fireEvent.click(screen.getByTestId("widget-save"));
    expect(onSave.mock.calls[1]?.[3]).toBe(true);
  });

  it("cancels without saving", () => {
    const { onSave, onCancel } = renderEditor();
    fireEvent.click(screen.getByTestId("widget-cancel"));
    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(onSave).not.toHaveBeenCalled();
  });

  it("locks the bindings for a user's own view", () => {
    renderEditor(true);
    expect(screen.getByTestId<HTMLInputElement>(reactionFieldId("changed", "set")).disabled).toBe(true);
    expect(screen.getByTestId("bindings-locked").textContent).toContain("customize it for everyone to change them");
    expect(screen.queryByTestId("cell-template")).toBeNull();
  });

  it("regression: goes by what the cell says the edit does with its wiring, though the host locks nothing", () => {
    const opened = (wiring: "locked" | "everyones") => (
      <WidgetEditor
        cell={{ ...placedCounter(), wiring }}
        store={createStore({})}
        actions={actions()}
        bindingsLocked={false}
        onSave={vi.fn()}
        onCancel={vi.fn()}
      />
    );
    const { rerender } = render(opened("everyones"));
    const reads = () => screen.getByTestId<HTMLInputElement>(reactionFieldId("changed", "set"));
    expect(screen.getByTestId("wiring-for-everyone").textContent).toContain("change for everyone");
    expect(reads().disabled).toBe(false);
    expect(screen.queryByTestId("bindings-locked")).toBeNull();
    rerender(opened("locked"));
    expect(screen.getByTestId("bindings-locked")).toBeTruthy();
    expect(reads().disabled).toBe(true);
  });

  it("regression: tells the edit what is typed and not saved in it, and shows what is still needed when something waits for it", () => {
    const typed = vi.fn();
    const editor = (asked?: object) => (
      <WidgetEditor
        cell={{ ...placedCounter(), typed, ...(asked === undefined ? {} : { asked }) }}
        store={createStore({})}
        actions={actions()}
        onSave={vi.fn()}
        onCancel={vi.fn()}
      />
    );
    const { rerender } = render(editor());
    expect(typed).toHaveBeenLastCalledWith(undefined);
    const label = screen.getByTestId(settingFieldId("label"));
    fireEvent.change(label, { target: { value: "Total" } });
    expect(typed).toHaveBeenLastCalledWith({
      bindings: { inputs: { value: "demo.count" }, on: { changed: [{ set: "demo.count" }] } },
      settings: { label: "Total" },
      rewired: false,
    });
    fireEvent.change(label, { target: { value: "Count" } });
    expect(typed).toHaveBeenLastCalledWith(undefined);
    // A condition half filled says nothing yet that could be saved: it is a change all the same, until it is taken off.
    openStep("conditions");
    fireEvent.click(screen.getByTestId(conditionFieldId("add")));
    const path = within(screen.getByTestId(conditionFieldId("path"))).getByRole("combobox");
    fireEvent.change(path, { target: { value: "demo.count" } });
    expect(typed).toHaveBeenLastCalledWith("unfinished");
    fireEvent.click(screen.getByTestId(conditionFieldId("remove")));
    expect(typed).toHaveBeenLastCalledWith(undefined);
    openStep("events");
    // What happens on “changed” is required: without it the form cannot be taken.
    fireEvent.change(screen.getByTestId(reactionFieldId("changed", "set")), { target: { value: "" } });
    expect(typed).toHaveBeenLastCalledWith("unfinished");
    const needed = screen.getByTestId("widget-save-missing");
    expect(document.activeElement).not.toBe(needed);
    expect(needed.className).not.toContain("ww-add-needed");
    rerender(editor({}));
    expect(document.activeElement).toBe(needed);
    // Now it is why nothing happens, so it stands out.
    expect(needed.className).toContain("ww-add-needed");
    expect(needed.textContent).toContain("what happens when it is changed");
  });

  it("offers the cell's templates when the editing hook gives them (a role's view for the cell)", () => {
    renderEditor(true, { names: ["default", "admin"], chosen: "default", choose: vi.fn() });
    expect(screen.getByTestId("cell-template")).toBeTruthy();
    expect(screen.getByTestId("cell-template").textContent).toContain("default");
  });
});
