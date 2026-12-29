/**
 * SETTING A WIDGET UP, headless (doc/ADR/0026-customization-ux.md "Adding a widget"): what is asked first, the steps
 * for whoever wants more, the picture of what is typed, and whether anything would be lost by leaving.
 */
import { act, renderHook } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { NO_EVENTS, widgetBindingsSchema, type AnyWidgetDefinition, type WidgetIO } from "@wirework/schema";
import { createStore } from "@wirework/store";
import { livePreview } from "../live-preview";
import { useWidgetBuilder } from "../use-widget-builder";
import { useWidgetEditor, type EditableCell } from "../use-widget-editor";
import { useWidgetSteps } from "../use-widget-steps";
import { actions, box, contracts, counter, dial, registryWith } from "./fixtures";

const textIo = {
  inputs: { text: { description: "the text", value: z.string(), required: false } },
} satisfies WidgetIO;

/** A text, which the page's data can say instead; it says itself what it asks first. */
const note: AnyWidgetDefinition = {
  type: "note",
  io: textIo,
  events: NO_EVENTS,
  viewModel: widgetBindingsSchema(textIo, NO_EVENTS).extend({
    text: z.string().optional(),
    tone: z.enum(["plain", "loud"]).default("plain"),
    size: z.number().optional(),
  }),
  asksFirst: { settings: ["text"] },
  preview: { viewModel: { text: "A note", tone: "loud" } },
  component: () => null,
};

const rowsIo = { inputs: { rows: { description: "the rows", value: z.array(z.unknown()) } } } satisfies WidgetIO;
/** Rows of the page, and columns that only JSON says. */
const sheet: AnyWidgetDefinition = {
  type: "sheet",
  io: rowsIo,
  events: NO_EVENTS,
  viewModel: widgetBindingsSchema(rowsIo, NO_EVENTS).extend({
    title: z.string().optional(),
    columns: z.array(z.object({ key: z.string() }).strict()).optional(),
  }),
  asksFirst: { inputs: ["rows"], settings: ["title"] },
  preview: {
    viewModel: { columns: [{ key: "id" }], inputs: { rows: "sample.rows" } },
    seed: { sample: { rows: [1] } },
  },
  component: () => null,
};

const press: AnyWidgetDefinition = {
  ...counter,
  type: "press",
  asksFirst: { settings: ["label"], events: ["changed"] },
};

function setUp(widget: AnyWidgetDefinition, data: Record<string, unknown> = {}) {
  const store = createStore({ viewModels: { pages: {}, widgets: {} }, ...data });
  const registered = actions();
  registered.register({ name: "levels/apply", description: "apply the level", handler: () => undefined });
  const hook = renderHook(() => {
    const builder = useWidgetBuilder({
      registry: registryWith(widget),
      contracts: contracts(),
      store,
      actions: registered,
      page: "builder",
      onAdd: vi.fn(),
    });
    return { builder, form: builder.form, steps: useWidgetSteps(builder.form) };
  });
  act(() => hook.result.current.builder.selectWidget(widget.type));
  return {
    now: () => hook.result.current,
    first: () => hook.result.current.steps.first,
    do: (what: (now: typeof hook.result.current) => void) => act(() => what(hook.result.current)),
    preview: (placed?: unknown) => livePreview(hook.result.current.form, (path) => store.get(path), placed),
  };
}

const NOTHING = { settings: [], inputs: [], events: [], choices: [] };

describe("what is asked first", () => {
  it("is what the widget says, and nothing else", () => {
    expect(setUp(note).first()).toEqual({ ...NOTHING, settings: ["text"] });
  });

  it("is, where a widget says nothing, the setting its own words are in and what it cannot do without", () => {
    expect(setUp(counter).first()).toEqual({
      settings: ["label"],
      inputs: ["value"],
      events: ["changed"],
      choices: ["changed"],
    });
    expect(setUp(box).first()).toEqual({ ...NOTHING, settings: ["title"] });
  });

  it("regression: is never without what is required, though the widget forgets to say so", () => {
    expect(setUp({ ...counter, asksFirst: { settings: ["label"] } }).first().events).toEqual(["changed"]);
    expect(setUp({ ...sheet, asksFirst: { settings: ["title"] } }).first()).toEqual({
      ...NOTHING,
      settings: ["title"],
      // The data it reads is there already, as a proposal: it is no gap.
    });
  });

  it("leaves out what the form has no field for", () => {
    expect(setUp({ ...sheet, asksFirst: { settings: ["columns", "title"] } }).first().settings).toEqual(["title"]);
  });

  it("regression: is the text of a new widget, though data of that name is proposed for it", () => {
    const { now, first } = setUp(note);
    expect(now().form.fields.map(({ value, untouched }) => [value !== "", untouched])).toEqual([[true, true]]);
    expect(first()).toEqual({ ...NOTHING, settings: ["text"] });
  });

  it("asks for an action in one question only where nothing else happens on the event", () => {
    expect(setUp(press).first().choices).toEqual(["changed"]);
    const writing = { ...dial, asksFirst: { events: ["turned"] } };
    expect(setUp(writing).first()).toEqual({ ...NOTHING, events: ["turned"] });
  });

  it("regression: stays as it was shown while somebody types in it", () => {
    const { now, first, do: act } = setUp(press);
    act(({ form }) => form.chooseAction("changed", 0, "levels/apply"));
    act(({ form }) => form.addReaction("changed"));
    act(({ form }) => form.setReaction("changed", 1, "set", "demo.level"));
    expect(first().choices).toEqual(["changed"]);
    // Shown anew, it is asked as what it is by now.
    act(({ steps }) => steps.goTo("events"));
    act(({ steps }) => steps.goTo("first"));
    expect(first().choices).toEqual([]);
    expect(now().form.events[0]?.reactions).toHaveLength(2);
  });
});

describe("an action chosen in one answer", () => {
  it("is what happens on the event, and can be taken back", () => {
    const { now, do: act } = setUp(press);
    act(({ form }) => form.chooseAction("changed", 0, "levels/apply"));
    expect(now().form.collect().bindings.on).toEqual({ changed: [{ call: "levels/apply" }] });
    expect(now().builder.canAdd).toBe(true);
    act(({ form }) => form.chooseAction("changed", 0, undefined));
    expect(now().form.collect().bindings.on).toEqual({});
    expect(now().form.missing).toEqual([{ kind: "reaction", name: "changed" }]);
  });
});

describe("the steps", () => {
  const named = (steps: ReturnType<typeof useWidgetSteps>) => steps.steps.map(({ name }) => name);

  it("are what is asked first and the parts a widget has something in; any can be shown under a condition", () => {
    expect(named(setUp(counter).now().steps)).toEqual(["first", "settings", "inputs", "events", "conditions"]);
    expect(named(setUp(box).now().steps)).toEqual(["first", "settings", "conditions"]);
  });

  it("start with what is asked first; more options open on the first part, fewer are back at the start", () => {
    const { now, do: act } = setUp(note);
    expect([now().steps.step, now().steps.more]).toEqual(["first", false]);
    act(({ steps }) => steps.toggleMore());
    expect([now().steps.step, now().steps.more]).toEqual(["settings", true]);
    act(({ steps }) => steps.goTo("conditions"));
    expect(now().steps.step).toBe("conditions");
    act(({ steps }) => steps.toggleMore());
    expect([now().steps.step, now().steps.more]).toEqual(["first", false]);
  });

  it("open on the condition where a widget has nothing else", () => {
    const { now, do: act } = setUp({
      type: "line",
      io: { inputs: {} },
      events: NO_EVENTS,
      viewModel: widgetBindingsSchema({ inputs: {} }, NO_EVENTS),
      component: () => null,
    });
    act(({ steps }) => steps.toggleMore());
    expect(now().steps.step).toBe("conditions");
  });

  it("say how much of each is set, and which still needs something", () => {
    const { now, do: act } = setUp(counter);
    const step = (name: string) => now().steps.steps.find((step) => step.name === name);
    expect(step("events")).toEqual({ name: "events", count: 1, filled: 0, unfinished: true });
    act(({ form }) => form.setReaction("changed", 0, "set", "demo.count"));
    expect(step("events")).toEqual({ name: "events", count: 1, filled: 1, unfinished: false });
    expect(step("conditions")).toEqual({ name: "conditions", count: 0, filled: 0, unfinished: false });
    act(({ form }) => form.addCondition());
    act(({ form }) => form.setCondition(0, "path", "demo.count"));
    expect(step("conditions")).toEqual({ name: "conditions", count: 0, filled: 1, unfinished: true });
  });

  it("start over with another widget", () => {
    const { now, do: act } = setUp(note);
    act(({ steps }) => steps.goTo("inputs"));
    act(({ builder }) => builder.startOver());
    act(({ builder }) => builder.selectWidget("note"));
    expect([now().steps.step, now().steps.more]).toEqual(["first", false]);
  });
});

describe("what would be lost", () => {
  it("is nothing until something is typed, and nothing again once that is undone", () => {
    const { now, do: act } = setUp(note);
    expect(now().builder.touched).toBe(false);
    act(({ form }) => form.setSetting("text", "Hello"));
    expect(now().builder.touched).toBe(true);
    act(({ form }) => form.setSetting("text", ""));
    expect(now().builder.touched).toBe(false);
  });

  it("counts a row that is begun, though it would save nothing yet", () => {
    const { now, do: act } = setUp(note);
    act(({ form }) => form.addCondition());
    act(({ form }) => form.setCondition(0, "path", "demo.count"));
    expect(now().builder.touched).toBe(true);
  });

  it("is nothing after the form is left or another widget is chosen", () => {
    const { now, do: act } = setUp(note);
    act(({ form }) => form.setSetting("text", "Hello"));
    act(({ builder }) => builder.selectWidget("note"));
    expect([now().builder.touched, now().form.collect().settings]).toEqual([false, {}]);
    act(({ form }) => form.setSetting("text", "Hello"));
    act(({ builder }) => builder.startOver());
    expect([now().builder.touched, now().builder.widgetType]).toEqual([false, ""]);
  });
});

describe("the picture of a widget that is being set up", () => {
  it("is what is typed, and as empty as the widget would be before that", () => {
    const { preview, do: act } = setUp(note);
    expect(preview().viewModel).toEqual({ inputs: {} });
    act(({ form }) => form.setSetting("text", "Hello"));
    act(({ form }) => form.setSetting("tone", "loud"));
    expect(preview().viewModel).toMatchObject({ text: "Hello", tone: "loud", inputs: {} });
  });

  it("shows the page's own data where the form names some, a copy of it", () => {
    const rows = Array.from({ length: 50 }, (_, index) => ({ index }));
    const { now, preview, do: act } = setUp(sheet, { demo: { rows } });
    // The proposed path holds nothing: the sample's rows, with the sample's columns.
    expect(preview()).toMatchObject({ seed: { sample: { rows: [1] }, live: {} } });
    expect(preview().viewModel).toMatchObject({ columns: [{ key: "id" }], inputs: { rows: "sample.rows" } });
    act(({ form }) => form.setPortPath("rows", "demo.rows"));
    expect(now().form.fields[0]?.value).toBe("demo.rows");
    const { seed, viewModel } = preview();
    expect(viewModel).toEqual({ inputs: { rows: "live.rows" } });
    expect(seed?.["live"]).toEqual({ rows: rows.slice(0, 20) });
  });

  it("regression: does not read a path that is still being typed", () => {
    const { preview, do: act } = setUp(sheet, { demo: { rows: [1, 2] } });
    act(({ form }) => form.setPortPath("rows", "demo."));
    expect(() => preview()).not.toThrow();
    expect(preview().viewModel).toMatchObject({ inputs: { rows: "sample.rows" } });
  });

  it("keeps of a placed widget what the form does not show, and of the sample what must stay", () => {
    const { preview, do: act } = setUp(
      { ...sheet, preview: { ...sheet.preview, viewModel: { title: "Sample", inputs: {} }, keeps: ["title"] } },
      { demo: { rows: [1] } },
    );
    act(({ form }) => form.setSetting("title", "Mine"));
    act(({ form }) => form.setPortPath("rows", "demo.rows"));
    expect(preview({ title: "Placed", columns: [{ key: "name" }], when: { path: "a" } }).viewModel).toEqual({
      title: "Sample",
      columns: [{ key: "name" }],
      inputs: { rows: "live.rows" },
    });
  });

  it("reads nothing of the page for what must stay as the sample has it: a dialog's picture is of the open one", () => {
    const { preview, do: act } = setUp(
      { ...sheet, preview: { ...sheet.preview, keeps: ["rows"] } },
      { demo: { rows: [] } },
    );
    act(({ form }) => form.setPortPath("rows", "demo.rows"));
    expect(preview()).toMatchObject({ seed: { sample: { rows: [1] }, live: {} } });
    expect(preview().viewModel).toMatchObject({ inputs: { rows: "sample.rows" } });
  });

  it("never draws the layout a widget holds, and never fires what it is wired to", () => {
    const { preview, do: act } = setUp(press, { demo: { count: 3 } });
    act(({ form }) => form.chooseAction("changed", 0, "levels/apply"));
    expect(preview().viewModel).not.toHaveProperty("on");
    const card = setUp(box);
    expect(card.preview({ title: "Card", content: { engine: "list", cells: [] } }).viewModel).toEqual({ inputs: {} });
  });
});

describe("a placed widget that is being set up", () => {
  const placed: EditableCell = {
    key: "custom-1",
    definition: note,
    viewModel: { text: "Hello", inputs: {}, on: {} },
  } as unknown as EditableCell;
  const editing = (cell: EditableCell = placed) => {
    const store = createStore({});
    const onSave = vi.fn();
    const hook = renderHook(({ cell }) => useWidgetEditor({ cell, store, actions: actions(), onSave }), {
      initialProps: { cell },
    });
    return { onSave, ...hook };
  };

  it("has lost nothing until something is changed, and nothing once that is taken back", () => {
    const { result } = editing();
    expect(result.current.touched).toBe(false);
    act(() => result.current.form.setSetting("text", "Goodbye"));
    expect(result.current.touched).toBe(true);
    act(() => result.current.form.setSetting("text", "Hello"));
    expect(result.current.touched).toBe(false);
  });

  it("regression: still has something to lose after another change of the page has taken what was typed along", () => {
    const { result, rerender } = editing();
    act(() => result.current.form.setSetting("text", "Goodbye"));
    const taken = { ...result.current.form.collect(), rewired: false };
    rerender({ cell: { ...placed, taken } });
    expect(result.current.touched).toBe(true);
  });
});
