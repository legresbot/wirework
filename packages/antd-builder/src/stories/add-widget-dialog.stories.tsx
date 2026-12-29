import { useState } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { ConfigProvider } from "antd";
import { expect, fn, screen, waitFor, within } from "storybook/test";
import type { WidgetAsked } from "../use-add-dialog";
import { WidgetBuilder } from "../widget-builder";
import { actions, contracts, registry, store } from "./fixtures";

type Args = { spot: string; onAdd: (widgetType: string) => void };

/** A page being laid out, with the button in its bar and a place on it that ask for a new widget. */
function Page({ spot, onAdd }: Args) {
  const [asked, setAsked] = useState<WidgetAsked>();
  const [given] = useState(() => ({
    registry: registry(),
    contracts: contracts(),
    store: store(),
    actions: actions(),
  }));
  const ask = (place?: WidgetAsked["place"]) => (event: React.MouseEvent<HTMLElement>) =>
    setAsked({ opener: event.currentTarget, beside: event.currentTarget.getBoundingClientRect(), place });
  return (
    <>
      <button type="button" onClick={ask()}>
        Add a widget
      </button>
      <button
        type="button"
        style={{ display: "block", width: 220, height: 90, margin: "60px 0 0 40px" }}
        onClick={ask({ area: "empty-1" })}
      >
        Empty area 1
      </button>
      <WidgetBuilder
        {...given}
        page="builder"
        onAdd={onAdd}
        asked={asked}
        spot={spot}
        onClose={() => setAsked(undefined)}
      />
    </>
  );
}

/**
 * A widget added in the dialog (doc/ADR/0026-customization-ux.md "Adding a widget"): which one, its one or two fields,
 * Add — beside the place it goes to, with everything else one press away.
 */
const meta = {
  title: "Builder/AddWidgetDialog",
  args: { spot: "Empty area 1", onAdd: fn() },
  parameters: { layout: "fullscreen" },
  beforeEach: () => localStorage.clear(),
  render: (args) => <Page {...args} />,
} satisfies Meta<Args>;

export default meta;
type Story = StoryObj<typeof meta>;
type Playing = Parameters<NonNullable<Story["play"]>>[0];

const open = async ({ canvas, userEvent }: Playing) => {
  await userEvent.click(canvas.getByRole("button", { name: "Empty area 1" }));
  return screen.findByRole("dialog");
};
/** Opens the dialog on a widget's own fields. */
const take = async (playing: Playing, name: string) => {
  const dialog = await open(playing);
  await playing.userEvent.keyboard(`${name}{Enter}`);
  await within(dialog).findByTestId("widget-basics");
  return dialog;
};
const box = (element: Element) => element.getBoundingClientRect();

/** Six often used widgets with a picture, the others in groups; it stands beside the place and does not cover it. */
export const Choose: Story = {
  play: async (playing) => {
    const dialog = await open(playing);
    const often = within(dialog).getByRole("region", { name: "Often used" });
    const tiles = within(often).getAllByTestId("widget-card");
    await expect(tiles.map((tile) => tile.textContent)).toEqual([
      "Label",
      "Button",
      "Table",
      "Card",
      "Statistic",
      "Alert",
    ]);
    await expect(within(dialog).getAllByTestId("widget-group").length).toBeGreaterThan(3);
    const place = box(playing.canvas.getByRole("button", { name: "Empty area 1" }));
    await waitFor(() => expect(box(dialog).left).toBeGreaterThanOrEqual(place.right));
    await expect(dialog).toHaveTextContent("Goes into Empty area 1.");
  },
};

/** A word finds it, and the first line says that Enter takes it. */
export const Find: Story = {
  play: async (playing) => {
    const dialog = await open(playing);
    await playing.userEvent.keyboard("tab");
    const [first] = within(dialog).getAllByTestId("widget-card");
    await expect(first).toHaveTextContent("Table");
    await expect(first).toHaveTextContent("Enter");
  },
};

/** A button needs its words and what it does: two answers. The picture is the button as it will be. */
export const FillIn: Story = {
  play: async (playing) => {
    const dialog = await take(playing, "button");
    const { userEvent, args } = playing;
    await userEvent.keyboard("Start all runs");
    await expect(within(dialog).getByTestId("widget-look")).toHaveTextContent("Start all runs");
    await userEvent.click(within(within(dialog).getByTestId("reaction-clicked-call")).getByRole("combobox"));
    await userEvent.click(await screen.findByTitle("notify"));
    // The action asks for something itself: it is asked for here, too.
    await expect(within(dialog).getByTestId("add-widget-missing")).toHaveTextContent("Still needed");
    await userEvent.type(within(dialog).getByRole("textbox", { name: /Text/ }), "Started");
    await userEvent.click(within(dialog).getByRole("button", { name: "Add" }));
    await expect(args.onAdd).toHaveBeenCalledWith(
      "antd-button",
      expect.objectContaining({ on: { clicked: [{ call: "notify", with: { text: "Started" } }] } }),
      { label: "Start all runs" },
    );
    await expect(screen.queryByRole("dialog")).toBeNull();
    await expect(await screen.findByText(/^Added “Button” to the page/)).toBeInTheDocument();
  },
};

/** The way with the keyboard alone: the area, the widget, its words, Add — and where the focus is at each step. */
export const WithTheKeyboard: Story = {
  play: async (playing) => {
    const { canvas, userEvent, args } = playing;
    await userEvent.tab();
    await userEvent.tab();
    await expect(canvas.getByRole("button", { name: "Empty area 1" })).toHaveFocus();
    await userEvent.keyboard("{Enter}");
    const dialog = await screen.findByRole("dialog", { name: "Add a widget" });
    await waitFor(() => expect(within(dialog).getByRole("textbox", { name: "Search widgets" })).toHaveFocus());
    await userEvent.keyboard("label{Enter}");
    await waitFor(() => expect(within(dialog).getByRole("textbox", { name: /^Text/ })).toHaveFocus());
    await expect(screen.getByRole("dialog", { name: "Label" })).toBe(dialog);
    await userEvent.keyboard("All runs{Enter}");
    await expect(args.onAdd).toHaveBeenCalledWith("antd-label", expect.anything(), { text: "All runs" });
    await expect(screen.queryByRole("dialog")).toBeNull();
  },
};

/** Escape asks before anything typed is lost, and gives the focus back to where it was asked for. */
export const AsksBeforeClosing: Story = {
  play: async (playing) => {
    const { canvas, userEvent } = playing;
    await take(playing, "label");
    await userEvent.keyboard("All runs{Escape}");
    const asked = { name: "Close without adding the widget?" };
    const question = await screen.findByRole("dialog", asked);
    await userEvent.click(within(question).getByRole("button", { name: "Go on" }));
    await expect(within(screen.getByRole("dialog")).getByRole("textbox", { name: /^Text/ })).toHaveValue("All runs");
    await waitFor(() => expect(screen.queryByRole("dialog", asked)).toBeNull());
    await userEvent.click(within(screen.getByRole("dialog")).getByRole("textbox", { name: /^Text/ }));
    await userEvent.keyboard("{Escape}");
    const again = await screen.findByRole("dialog", asked);
    await userEvent.click(within(again).getByRole("button", { name: "Close" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    await waitFor(() => expect(canvas.getByRole("button", { name: "Empty area 1" })).toHaveFocus());
  },
};

const moreOf =
  (step: string): NonNullable<Story["play"]> =>
  async (playing) => {
    const dialog = await take(playing, "table");
    await playing.userEvent.click(within(dialog).getByRole("button", { name: "More options" }));
    await playing.userEvent.click(within(dialog).getByTestId(`widget-step-${step}`));
    // Add is there on every step, and in sight, however long the step is.
    const add = within(dialog).getByRole("button", { name: "Add" });
    await expect(add).toBeEnabled();
    await expect(box(add).bottom).toBeLessThanOrEqual(window.innerHeight);
    // Nothing in it is wider than the dialog.
    const body = dialog.querySelector(".ww-widget-dialog-body");
    await expect(body?.scrollWidth).toBeLessThanOrEqual((body?.clientWidth ?? 0) + 1);
  };
/** More options, step by step — any of them can be left out. How the table looks: */
export const HowItLooks: Story = { play: moreOf("settings") };
/** What it reads: each place with what it is for, in words. */
export const DataItShows: Story = { play: moreOf("inputs") };
/** What happens, and when. */
export const WhatHappens: Story = { play: moreOf("events") };
/** A condition; without one it is always there. */
export const WhenItShows: Story = { play: moreOf("conditions") };

/**
 * An explanation may run to several lines (the infinite table's): it is whole, under its field, and never over the next
 * one.
 */
export const LongExplanations: Story = {
  play: async (playing) => {
    const dialog = await take(playing, "infinite table");
    await playing.userEvent.click(within(dialog).getByRole("button", { name: "More options" }));
    const items = [...dialog.querySelectorAll<HTMLElement>(".ww-form-section .ant-form-item")];
    await expect(items.length).toBeGreaterThan(10);
    const explained = items.flatMap((item) => [...item.querySelectorAll<HTMLElement>(".ant-form-item-extra")]);
    await expect(explained.filter((text) => box(text).height > 30).length).toBeGreaterThan(0);
    for (const text of explained) await expect(text.scrollHeight).toBeLessThanOrEqual(text.clientHeight + 1);
    for (const [index, item] of items.entries()) {
      const next = items[index + 1];
      if (next !== undefined && !item.contains(next)) {
        await expect(box(next).top).toBeGreaterThanOrEqual(box(item).bottom - 1);
      }
    }
  },
};

/**
 * regression: a host's bar at the top of the window covers no title: the dialog's room begins under it (`--ww-way-top`),
 * and a dialog that is higher than its room scrolls inside.
 */
export const UnderAHeader: Story = {
  // As a host says it: on `html`.
  beforeEach: () => {
    document.documentElement.style.setProperty("--ww-way-top", "64px");
    return () => document.documentElement.style.removeProperty("--ww-way-top");
  },
  decorators: [
    (Story) => (
      <div style={{ paddingTop: 64 }}>
        <header style={{ position: "fixed", zIndex: 1000, inset: "0 0 auto", height: 64, background: "#1677ff" }} />
        <Story />
      </div>
    ),
  ],
  play: async (playing) => {
    const dialog = await take(playing, "table");
    await playing.userEvent.click(within(dialog).getByRole("button", { name: "More options" }));
    await waitFor(() => expect(box(dialog).bottom).toBeLessThanOrEqual(window.innerHeight));
    await expect(box(dialog).top).toBeGreaterThanOrEqual(64);
    const title = within(dialog).getByRole("heading", { name: "Table" });
    const middle = box(title).top + box(title).height / 2;
    await expect(title.contains(document.elementFromPoint(box(title).left + 5, middle))).toBe(true);
  },
};

/**
 * regression: what a host shows beside the page lies over the page's own layer, and lay over the dialog, too. The dialog
 * is over both, in the theme's colours all the same.
 */
export const OverAHostsMenu: Story = {
  decorators: [
    (Story) => (
      <ConfigProvider theme={{ token: { colorBorder: "#ff0000" } }}>
        <div style={{ position: "fixed", zIndex: 20, inset: "0 0 0 auto", width: "80%", background: "#001529" }} />
        <div style={{ isolation: "isolate" }}>
          <Story />
        </div>
      </ConfigProvider>
    ),
  ],
  play: async (playing) => {
    const dialog = await open(playing);
    const { left, top, width, height } = box(dialog);
    for (const across of [0.1, 0.5, 0.9]) {
      const seen = document.elementFromPoint(left + width * across, top + height / 2);
      await expect(dialog.contains(seen)).toBe(true);
    }
    await expect(getComputedStyle(dialog).borderTopColor).toBe("rgb(255, 0, 0)");
  },
};

/** The corner sizes it with the pointer or the arrow keys, and it is as large as that the next time. */
export const KeepsItsSize: Story = {
  play: async (playing) => {
    const { userEvent } = playing;
    const dialog = await open(playing);
    const corner = within(dialog).getByRole("button", { name: /^Size of this dialog/ });
    const { width, height } = box(dialog);
    const from = { clientX: box(corner).left + 5, clientY: box(corner).top + 5 };
    await userEvent.pointer([
      { keys: "[MouseLeft>]", target: corner, coords: from },
      { target: corner, coords: { clientX: from.clientX + 80, clientY: from.clientY - 60 } },
      { keys: "[/MouseLeft]", target: corner },
    ]);
    await waitFor(() => expect(Math.round(box(dialog).width - width)).toBe(80));
    await expect(Math.round(height - box(dialog).height)).toBe(60);
    corner.focus();
    await userEvent.keyboard("{ArrowRight}");
    await waitFor(() => expect(Math.round(box(dialog).width - width)).toBe(96));
    // The height is the list's: a form is as high as what it asks.
    await userEvent.click(within(dialog).getByRole("button", { name: "Label" }));
    await waitFor(() => expect(box(dialog).height).toBeLessThan(height - 100));
    await userEvent.keyboard("{Escape}");
    await expect(screen.queryByRole("dialog")).toBeNull();
    const again = await open(playing);
    await waitFor(() => expect(Math.round(box(again).width - width)).toBe(96));
  },
};

/**
 * regression: asked for in the bar it covered the buttons beside that one. It stands under them, as a menu does, and what
 * is too long for the rest of the window scrolls in it.
 */
export const UnderTheBarsButton: Story = {
  args: { spot: "a new row at the end" },
  play: async (playing) => {
    const button = playing.canvas.getByRole("button", { name: "Add a widget" });
    await playing.userEvent.click(button);
    const dialog = await screen.findByRole("dialog");
    await waitFor(() => expect(Math.round(box(dialog).top)).toBe(Math.round(box(button).bottom) + 12));
    await playing.userEvent.keyboard("table{Enter}");
    await playing.userEvent.click(within(dialog).getByRole("button", { name: "More options" }));
    await waitFor(() => expect(Math.round(box(dialog).width)).toBe(660));
    await expect(Math.round(box(dialog).top)).toBe(Math.round(box(button).bottom) + 12);
    await expect(box(within(dialog).getByRole("button", { name: "Add" })).bottom).toBeLessThan(window.innerHeight);
    await expect(box(dialog).bottom).toBeLessThanOrEqual(window.innerHeight);
  },
};

/**
 * On a phone it is a sheet from the bottom, as wide as the window. regression: with much to fill in, the foot gave its
 * height away, and Add stood below the window's edge. It is at the thumb on every step — and the place the widget goes
 * to is above the sheet, wherever on the page that is.
 */
export const OnAPhone: Story = {
  args: { spot: "rows 12 to 14, columns 10 to 12" },
  parameters: {
    viewport: { options: { phone: { name: "A phone", styles: { width: "390px", height: "700px" } } } },
  },
  globals: { viewport: { value: "phone", isRotated: false } },
  decorators: [
    (Story) => (
      <div style={{ paddingTop: 380 }}>
        <Story />
      </div>
    ),
  ],
  // As antd's reset has it: the body is as high as the window, whatever the page is.
  beforeEach: () => {
    document.body.style.height = "100vh";
    return () => document.body.style.removeProperty("height");
  },
  play: async (playing) => {
    const dialog = await open(playing);
    await expect(dialog).toHaveAttribute("data-sheet", "true");
    await waitFor(() => expect(Math.round(box(dialog).bottom)).toBe(window.innerHeight));
    await expect(Math.round(box(dialog).width)).toBe(window.innerWidth);
    const place = playing.canvas.getByRole("button", { name: "Empty area 1" });
    await expect(box(place).top).toBeGreaterThanOrEqual(0);
    await expect(box(place).bottom).toBeLessThanOrEqual(box(dialog).top);
    await playing.userEvent.type(within(dialog).getByRole("textbox", { name: "Search widgets" }), "infinite{Enter}");
    await playing.userEvent.click(within(dialog).getByRole("button", { name: "More options" }));
    const body = dialog.querySelector(".ww-widget-dialog-body");
    for (const step of ["first", "settings", "inputs", "events", "conditions"]) {
      await playing.userEvent.click(within(dialog).getByTestId(`widget-step-${step}`));
      for (const name of ["Add", "Fewer options"]) {
        await expect(box(within(dialog).getByRole("button", { name })).bottom).toBeLessThanOrEqual(window.innerHeight);
      }
      await expect(body?.scrollWidth).toBeLessThanOrEqual((body?.clientWidth ?? 0) + 1);
    }
    await expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(window.innerWidth);
  },
};
