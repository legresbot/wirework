/**
 * WidgetEditor — the drawer that edits a placed cell: the form is prefilled
 * from the cell's resolved view model, Save reports what was collected,
 * Cancel reports nothing, and a user's own view locks the bindings.
 */
import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { createStore } from "@wirework/store";
import { WidgetEditor, type WidgetEditorProps } from "../widget-editor";
import { conditionFieldId, portFieldId, reactionFieldId, settingFieldId } from "../widget-form";
import { actions, placedCounter } from "./fixtures";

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

describe("WidgetEditor", () => {
  it("opens on the cell, prefilled from its view model", () => {
    renderEditor();
    expect(screen.getByTestId("widget-editor").getAttribute("data-cell")).toBe("custom-1");
    expect(screen.getByTestId(portFieldId("value")).querySelector("input")?.value).toBe("demo.count");
    expect(screen.getByTestId<HTMLInputElement>(reactionFieldId("changed", "set")).value).toBe("demo.count");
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
    fireEvent.click(screen.getByTestId(conditionFieldId("add")));
    const path = within(screen.getByTestId(conditionFieldId("path"))).getByRole("combobox");
    fireEvent.change(path, { target: { value: "demo.count" } });
    expect(typed).toHaveBeenLastCalledWith("unfinished");
    fireEvent.click(screen.getByTestId(conditionFieldId("remove")));
    expect(typed).toHaveBeenLastCalledWith(undefined);
    // What happens on “changed” is required: without it the form cannot be taken.
    fireEvent.change(screen.getByTestId(reactionFieldId("changed", "set")), { target: { value: "" } });
    expect(typed).toHaveBeenLastCalledWith("unfinished");
    const needed = screen.getByTestId("widget-save-missing");
    expect(document.activeElement).not.toBe(needed);
    rerender(editor({}));
    expect(document.activeElement).toBe(needed);
    expect(needed.textContent).toContain("what happens on “changed”");
  });

  it("offers the cell's templates when the editing hook gives them (a role's view for the cell)", () => {
    renderEditor(true, { names: ["default", "admin"], chosen: "default", choose: vi.fn() });
    expect(screen.getByTestId("cell-template")).toBeTruthy();
    expect(screen.getByTestId("cell-template").textContent).toContain("default");
  });
});
