/**
 * The attack of doc/ADR/0019-security.md, finding 1, carried out as a person
 * would: the page SHOWS a value of the session, a view of one's own puts a
 * control over it, and the control is used. The view comes from storage —
 * nothing the page offers makes one like it.
 */
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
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

/** Brings its layout by its schema's default, or makes it in its code — around the title a person may change. */
const kitSchema = widgetBindingsSchema({ inputs: {} }, NO_EVENTS).extend({
  title: z.string().default("Kit"),
  content: pageViewModelSchema.default({ engine: "list", cells: [cell({ id: "kept", model: "widgets.role" })] }),
});
const kit = (inCode: boolean): AnyWidgetDefinition => ({
  type: "kit",
  io: { inputs: {} },
  events: NO_EVENTS,
  viewModel: kitSchema,
  ...(inCode ? {} : { contains: ["content"] }),
  component: function Kit({ viewModel }: { viewModel: z.infer<typeof kitSchema> }) {
    const made = { engine: "list", cells: [{ ...cell({ id: "made", model: "widgets.role" }), widget: "echo" }] };
    return (
      <section title={viewModel.title}>
        <NestedLayout template={inCode ? made : viewModel.content} path={inCode ? "made" : "content"} />
      </section>
    );
  },
});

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
/** Any page as a person of these roles sees it — `undefined` while they are not known. */
function see(
  viewModels: Parameters<typeof PageView>[0]["viewModels"],
  roles: string[] | undefined,
  userViewModels: UserViewModels | undefined,
  { editable = false, widgets = [echo, box, control] }: { editable?: boolean; widgets?: AnyWidgetDefinition[] } = {},
) {
  cleanup();
  render(
    <PageView
      page="demo"
      viewModels={viewModels}
      roles={roles}
      userViewModels={userViewModels}
      registry={registryWith(...widgets)}
      layoutEngines={layoutEngines()}
      store={createStore({ session: { role: "guest", name: "Sam" } })}
      bus={createEventBus()}
      editable={editable}
    />,
  );
}
const echoes = () => screen.queryAllByTestId("echo").map((found) => found.textContent);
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

describe("the layouts inside a container, for a person with a document of their own", () => {
  const lead = {
    ...models,
    widgets: {
      ...models.widgets,
      box: {
        default: { content: layout({ ...shows, id: "again" }) },
        lead: { content: layout({ ...shows, id: "name", model: "widgets.name" }) },
      },
      name: { default: { inputs: { value: "session.name" } } },
    },
    roles: { lead: { pages: { demo: { cells: { "box-1": { view: "lead" } } } } } },
  };

  it("are what the page gives in the template the container is shown in", () => {
    see(lead, ["lead"], {});
    expect([problems(), echoes()]).toEqual([[], ["guest", "Sam"]]);
    // Without the role the choice of that template is nobody's.
    see(lead, [], { pages: { demo: { cells: { "box-1": { view: "lead" } } } } });
    expect([problems(), echoes()]).toEqual([[], ["guest", "guest"]]);
  });

  it("show a widget in the template a role of theirs picks for it there", () => {
    const picked = {
      ...models,
      widgets: {
        ...models.widgets,
        role: { default: { inputs: { value: "session.role" } }, name: { inputs: { value: "session.name" } } },
      },
      roles: { lead: { pages: { demo: { cells: { "box-1/again": { view: "name" } } } } } },
    };
    for (const document of [undefined, {}]) {
      see(picked, ["lead"], document);
      expect([problems(), echoes()]).toEqual([[], ["guest", "Sam"]]);
    }
    see(picked, [], {});
    expect([problems(), echoes()]).toEqual([[], ["guest", "guest"]]);
  });

  it("are held to what that template has, once a layout of theirs is in it", () => {
    const inLead = (...cells: unknown[]): UserViewModels => ({
      pages: { demo: { cells: { "box-1": { settings: { lead: { content: layout(...cells) } } } } } },
    });
    const name = { ...shows, id: "name", model: "widgets.name" };
    see(lead, ["lead"], inLead(name));
    expect([problems(), echoes()]).toEqual([[], ["guest", "Sam"]]);
    see(lead, ["lead"], inLead({ ...name, widget: "control" }, { ...shows, id: "again" }));
    expect(problems()).toEqual([
      ["name", "foreign-cell"],
      ["again", "foreign-cell"],
    ]);
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("regression: are read through the layers however deep they stand: a setting, a role's choice, and a layout of one's own", () => {
    const boxed = (id: string, model: string) => cell({ id, widget: "box", model });
    const deep = {
      ...models,
      widgets: {
        role: { default: { inputs: { value: "session.role" } } },
        name: { default: { inputs: { value: "session.name" } } },
        box: { default: { content: layout(boxed("inner", "widgets.inner")) } },
        inner: { default: { content: layout({ ...shows, id: "deep" }, takesOver) } },
      },
      roles: {
        lead: { pages: { demo: { cells: { "box-1/inner/role": { settings: { default: { to: "lead" } } } } } } },
      },
    };
    see(deep, ["lead"], undefined);
    expect(screen.getByRole("button").textContent).toBe("become lead");
    see(deep, [], { pages: { demo: { cells: { "box-1/inner/role": { settings: { default: { to: "me" } } } } } } });
    expect(screen.getByRole("button").textContent).toBe("become me");
    const mine = layout({ ...takesOver, id: "deep" }, takesOver);
    see(deep, [], {
      pages: { demo: { cells: { "box-1/inner": { settings: { default: { content: mine } } } } } },
    });
    expect(problems()).toEqual([["deep", "foreign-cell"]]);
  });

  describe.each([
    ["brings by its schema's default", false],
    ["makes in its code", true],
  ])("a layout the widget %s", (_, inCode) => {
    const page = {
      ...models,
      pages: { demo: { default: layout(cell({ id: "kit-1", widget: "kit", model: "widgets.kit" })) } },
      widgets: { role: { default: { inputs: { value: "session.role" } } }, kit: { default: {} } },
    } as typeof models;
    const widgets = [echo, control, kit(inCode)];
    const own = (settings: Record<string, unknown>): UserViewModels => ({
      pages: { demo: { cells: { "kit-1": { settings: { default: settings } } } } },
    });

    it("regression: is the page's: nobody's document takes it away", () => {
      for (const document of [undefined, {}, { pages: { demo: { cells: { other: { view: "x" } } } } }]) {
        see(page, [], document, { widgets });
        expect([problems(), echoes()]).toEqual([[], ["guest"]]);
      }
    });

    it("is held to the page's once a setting of theirs could be in it", () => {
      see(page, [], own({ title: "Mine" }), { widgets });
      expect(problems()).toEqual(inCode ? [["made", "foreign-cell"]] : []);
      see(page, [], own({ content: layout({ ...takesOver, id: "kept" }) }), { widgets });
      expect(problems()).toEqual([[inCode ? "made" : "kept", "foreign-cell"]]);
    });
  });
});

describe("what is said in the place of a widget", () => {
  const mine = (...cells: unknown[]): UserViewModels => ({
    pages: { demo: { view: "mine", templates: { mine: layout(...cells) } } },
  });
  const said = () => screen.getByTestId("cell-problem").textContent;

  it("regression: says what to do about it only where it can be done", () => {
    see(models, [], mine(takesOver));
    expect(said()).toBe('"role" is in your own version only: the page does not have it here for you.');
    see(models, [], mine(takesOver), { editable: true });
    expect(said()).toMatch(/You can remove it\.$/);
  });

  it("regression: does not call a role's widget foreign while the person's roles are not known", () => {
    const extra = cell({ id: "extra", model: "widgets.role" });
    const withRole = {
      ...models,
      roles: { lead: { pages: { demo: { templates: { lead: layout(shows, extra) } } } } },
    };
    for (const editable of [false, true]) {
      see(withRole, undefined, mine(extra), { editable });
      expect(said()).toBe('"extra" is not shown yet: it is for a role, and your roles are not known.');
    }
    see(withRole, ["lead"], mine(extra));
    expect([problems(), echoes()]).toEqual([[], ["guest"]]);
    see(withRole, [], mine(extra));
    expect(problems()).toEqual([["extra", "foreign-cell"]]);
  });
});
