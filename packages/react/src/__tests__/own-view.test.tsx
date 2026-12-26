/**
 * The attack of doc/ADR/0019-security.md, finding 1, carried out as a person
 * would: the page SHOWS a value of the session, a view of one's own puts a
 * control over it, and the control is used. The view comes from storage —
 * nothing the page offers makes one like it.
 */
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import {
  NO_EVENTS,
  pageViewModelSchema,
  widgetBindingsSchema,
  type AnyWidgetDefinition,
  type UserViewModels,
  type WidgetEvents,
  type WidgetIO,
  type WidgetProps,
} from "@wirework/schema";
import { createEventBus } from "@wirework/events";
import { createStore } from "@wirework/store";
import { NestedLayout } from "../NestedLayout";
import { PageView } from "../PageView";
import { cell, echo, layoutEngines, registryWith, viewModels } from "./fixtures";

const io = { inputs: { value: { value: z.string() } } } satisfies WidgetIO;
const events = {
  changed: { description: "next", payload: z.object({ value: z.string() }), primary: "value", writesBack: "value" },
} satisfies WidgetEvents;

/** Writes what it is set to back to the path it is bound to, as every control does by default. */
const control: AnyWidgetDefinition = {
  type: "control",
  io,
  events,
  viewModel: widgetBindingsSchema(io, events).extend({ to: z.string().default("nobody") }),
  component: function Control({ viewModel, emit }: WidgetProps<{ to: string }, typeof events>) {
    return <button onClick={() => emit("changed", { value: viewModel.to })}>become {viewModel.to}</button>;
  },
};
const boxSchema = widgetBindingsSchema({ inputs: {} }, NO_EVENTS).extend({ content: pageViewModelSchema.optional() });
const box: AnyWidgetDefinition = {
  type: "box",
  io: { inputs: {} },
  events: NO_EVENTS,
  viewModel: boxSchema,
  contains: ["content"],
  component: function Box({ viewModel }: { viewModel: z.infer<typeof boxSchema> }) {
    return <NestedLayout template={viewModel.content} />;
  },
};

const layout = (...cells: unknown[]) => ({ engine: "list", cells });
const shows = cell({ id: "role", model: "widgets.role" });
const takesOver = { ...shows, widget: "control" };
const models = viewModels([shows, cell({ id: "box-1", widget: "box", model: "widgets.box" })], {
  role: { default: { inputs: { value: "session.role" } } },
  box: { default: { content: layout({ ...shows, id: "again" }) } },
});

function open(userViewModels: UserViewModels) {
  const store = createStore({ session: { role: "guest" } });
  render(
    <PageView
      page="demo"
      viewModels={models}
      userViewModels={userViewModels}
      registry={registryWith(echo, box, control)}
      layoutEngines={layoutEngines()}
      store={store}
      bus={createEventBus()}
    />,
  );
  // Whatever of the view can be pressed is pressed.
  for (const button of screen.queryAllByRole("button")) fireEvent.click(button);
  return store;
}
const problems = () =>
  screen.queryAllByTestId("cell-problem").map((found) => [found.dataset["cell"], found.dataset["problem"]]);

describe("a control put over a value the page shows", () => {
  it("regression: is not there to be used — and the value stays what the session said", () => {
    const store = open({
      pages: {
        demo: {
          view: "mine",
          templates: { mine: layout(takesOver, cell({ id: "box-1", widget: "box", model: "widgets.box" })) },
          cells: { role: { settings: { default: { to: "admin" } } } },
        },
      },
    });
    expect(store.get("session.role")).toBe("guest");
    expect(problems()).toEqual([["role", "foreign-cell"]]);
    // What the view may hold is shown as ever.
    expect(screen.getByTestId("echo").textContent).toBe("guest");
  });

  it("regression: is not there inside a card either", () => {
    const store = open({
      pages: {
        demo: {
          cells: {
            "box-1": { settings: { default: { content: layout({ ...takesOver, id: "again" }) } } },
            "box-1/again": { settings: { default: { to: "admin" } } },
          },
        },
      },
    });
    expect(store.get("session.role")).toBe("guest");
    expect(problems()).toEqual([["again", "foreign-cell"]]);
  });
});
