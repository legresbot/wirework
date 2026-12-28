import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, fn, waitFor } from "storybook/test";
import { Laid } from "../__tests__/laid";
import { gridViewWith } from "../CssGridView";
import { middleOf, neverHeld, press } from "./pointer";

/**
 * A page on a css grid: as it is read, and as it is laid out — the heads of its rows and columns, a bar on every widget,
 * empty slots to draw areas on. What needs a real layout is asserted here; what a gesture means is in the unit tests.
 */
const meta = {
  title: "Layout/CssGrid",
  component: Laid,
  args: {
    areas: ["title title state", "run run steps", "form form steps"],
    columns: ["1fr", "1fr", "12rem"],
    names: { title: "Title", state: "State", run: "Run", steps: "Steps", form: "Form" },
    heights: { run: 120, steps: 90 },
    onChange: fn(),
  },
  beforeEach: neverHeld,
} satisfies Meta<typeof Laid>;

export default meta;
type Story = StoryObj<typeof meta>;
type Canvas = Parameters<NonNullable<Story["play"]>>[0]["canvas"];

const one = (root: ParentNode, selector: string): HTMLElement => {
  const found = root.querySelector<HTMLElement>(selector);
  if (found === null) throw new Error(`There is no ${selector}`);
  return found;
};
/** They are fetched with the first edit: the first story waits for that. */
const toolsOf = (canvas: Canvas) => canvas.findByTestId("css-grid-toolbar", undefined, { timeout: 10_000 });
const frame = (id: string) => one(document, `[data-testid="css-grid-frame"][data-cell="${id}"]`);
const bar = (id: string) => one(frame(id), '[data-testid="css-grid-handle"]');
const content = (id: string) => one(document, `[data-testid="cell"][data-cell="${id}"] > *`);
const at = (x: number, y: number) => document.elementFromPoint(x, y);

/** Whoever reads the page has the grid and the widgets, and nothing else. */
export const AsItIsRead: Story = {
  args: { editable: false },
  play: async ({ canvas }) => {
    await expect(canvas.queryByRole("button")).toBeNull();
    await expect(canvas.getByTestId("css-grid").children).toHaveLength(5);
  },
};

/** The page on its own grid: a press on a head sets a size, a bar moves its widget, an edge gives it more slots. */
export const LaidOut: Story = {
  play: async ({ canvas }) => {
    await toolsOf(canvas);
    // A bar lies over its widget, in the same slots, and the widget's content begins below it.
    const [own, widget] = [frame("run").getBoundingClientRect(), content("run").getBoundingClientRect()];
    await expect(widget.top).toBeGreaterThanOrEqual(bar("run").getBoundingClientRect().bottom);
    await expect(widget.left).toBeCloseTo(own.left);
    await expect(widget.right).toBeCloseTo(own.right);
  },
};

/** Only the names, every row the same: the whole page in one window. */
export const OnlyNames: Story = {
  args: { notShown: ["form"] },
  play: async ({ canvas, userEvent }) => {
    await toolsOf(canvas);
    await userEvent.click(canvas.getByRole("button", { name: "Only names" }));
    await expect(content("run")).not.toBeVisible();
    await expect(new Set(["title", "run", "form"].map((id) => frame(id).offsetHeight)).size).toBe(1);
    await expect(canvas.getByText("hidden now")).toBeVisible();
  },
};

/** Areas drawn on empty slots: they stay without a widget, wide or narrow. */
export const EmptyAreas: Story = {
  args: {
    areas: ["title title title", "empty-1 empty-1 empty-2", ". . ."],
    emptyAreas: ["empty-1", "empty-2"],
  },
  play: async ({ canvas }) => {
    await toolsOf(canvas);
    await expect(canvas.getByRole("button", { name: "Empty area 1" })).toBeVisible();
    await expect(canvas.getAllByRole("button", { name: /^Empty slot/ })).toHaveLength(3);
  },
};

/** regression: what was just put on the grid has a solid ring for a moment, a widget and an area alike. */
export const JustDrawn: Story = {
  args: { areas: ["title title title", ". . ."] },
  play: async ({ canvas, userEvent }) => {
    await toolsOf(canvas);
    await userEvent.click(canvas.getByRole("button", { name: "Empty slot, row 2, column 1" }));
    await userEvent.click(canvas.getByRole("button", { name: "Keep it as an empty area" }));
    const area = canvas.getByTestId("css-grid-area");
    await expect(getComputedStyle(area).outlineStyle).toBe("solid");
    await waitFor(() => expect(getComputedStyle(area).outlineStyle).toBe("dashed"), { timeout: 2000 });
  },
};

/** regression: the head whose menu is open covers no "+" beside it, so a row or a column can be put on both of its ends. */
export const HeadPressed: Story = {
  play: async ({ canvas, userEvent }) => {
    await toolsOf(canvas);
    // A "+" stands on the line between two heads: so much of it lies over the one, and so much over the other.
    const over = { column: { x: [-6, 6], y: [4, 4] }, row: { x: [4, 4], y: [-6, 6] } };
    for (const [axis, { x, y }] of Object.entries(over)) {
      await userEvent.click(one(document, `[data-testid="css-grid-head-${axis}"][data-index="1"]`));
      for (const line of [1, 2]) {
        const plus = one(document, `[data-testid="css-grid-add-${axis}"][data-line="${line}"] > *`);
        const { clientX, clientY } = middleOf(plus);
        const seen = [0, 1].map((side) => plus.contains(at(clientX + (x[side] ?? 0), clientY + (y[side] ?? 0))));
        await expect([axis, line, ...seen]).toEqual([axis, line, true, true]);
      }
    }
  },
};

/** A picture the browser would not take: said in words, each with the button that puts it right. */
export const WrongPicture: Story = {
  args: {
    areas: ["title title state", "run nobody run", "form form steps"],
    cells: ["title", "state", "run", "form", "steps"],
  },
  play: async ({ canvas, userEvent }) => {
    await toolsOf(canvas);
    await expect(canvas.getAllByTestId("css-grid-fault")).toHaveLength(2);
    await expect(content("run")).toBeVisible();
    await userEvent.click(canvas.getByRole("button", { name: "Empty it" }));
    await userEvent.click(canvas.getByRole("button", { name: "Make it a rectangle" }));
    await expect(canvas.queryByTestId("css-grid-fault")).toBeNull();
  },
};

/** A page as wide as a phone: its names alone, and a press on one picks it up. */
export const Narrow: Story = {
  args: {
    areas: ["title title state", "run run steps", "form form steps", "empty-1 empty-1 empty-2"],
    emptyAreas: ["empty-1", "empty-2"],
  },
  decorators: [
    (Shown) => (
      <div style={{ width: 342 }}>
        <Shown />
      </div>
    ),
  ],
  play: async ({ canvas }) => {
    const tools = await toolsOf(canvas);
    await waitFor(() =>
      expect(canvas.getByRole("button", { name: "Only names" })).toHaveAttribute("aria-pressed", "true"),
    );
    // regression: nothing of the tools is wider than its place.
    await expect(tools.scrollWidth).toBeLessThanOrEqual(tools.clientWidth);
    const root = one(document, ".ww-css-grid-root");
    await expect(root.scrollWidth).toBeLessThanOrEqual(root.clientWidth + 12);
    // The number of an empty area is all that tells it from another one: it is never cut.
    for (const name of root.querySelectorAll('[data-kind="area"] .ww-css-grid-handle-label'))
      await expect(name.scrollWidth).toBeLessThanOrEqual(name.clientWidth);
  },
};

/** Where a letter of an element is on the screen, seen from the last one: the number at the end of a name. */
const lastLetterOf = (element: Element): DOMRect => {
  const text = element.lastChild;
  if (!(text instanceof Text)) throw new Error("no words");
  const range = document.createRange();
  range.setStart(text, text.length - 1);
  range.setEnd(text, text.length);
  return range.getBoundingClientRect();
};

/**
 * regression: the same on a phone as one has it, where a slot is 79 px wide, or 72: a name is cut and never gone, for a
 * finger has no tooltip, and an empty area shows its number.
 */
export const NarrowerStill: Story = {
  args: {
    areas: ["title title state", "run form steps", "empty-1 empty-1 empty-2"],
    names: { title: "Title", state: "Nightly regression", run: "Status run", steps: "Timeline run", form: "Retry" },
    emptyAreas: ["empty-1", "empty-2"],
    notShown: ["form"],
  },
  decorators: [
    (Shown) => (
      <div data-testid="phone" style={{ width: 285 }}>
        <Shown />
      </div>
    ),
  ],
  play: async ({ canvas, userEvent }) => {
    await toolsOf(canvas);
    const labelOf = (id: string) => one(bar(id), ".ww-css-grid-handle-label");
    for (const [phone, slot] of [
      [285, 79],
      [264, 72],
    ]) {
      canvas.getByTestId("phone").style.width = `${phone}px`;
      await waitFor(() => expect(frame("run").offsetWidth).toBe(slot));
      for (const id of ["title", "state", "run", "form", "steps"]) {
        await expect(labelOf(id)).toBeVisible();
        const { clientWidth, scrollWidth } = labelOf(id);
        await expect(clientWidth, `${id} at ${slot} px`).toBeGreaterThanOrEqual(Math.min(scrollWidth, 36));
      }
      const [, area] = canvas.getAllByTestId("css-grid-area");
      if (area === undefined) throw new Error("no second area");
      const number = lastLetterOf(one(area, ".ww-css-grid-brief"));
      const seen = at((number.left + number.right) / 2, (number.top + number.bottom) / 2);
      await expect(one(area, ".ww-css-grid-name").contains(seen), `the number at ${slot} px`).toBe(true);
    }
    // On the whole page the widget itself says what it is: there the bar keeps its room for the buttons.
    await userEvent.click(canvas.getByRole("button", { name: "Whole page" }));
    await expect(labelOf("run")).not.toBeVisible();
  },
};

/** Where something reaches from its left end to its middle, nothing else of the page lies over it. */
const lies = (control: Element) => {
  const { left, top, width, height } = control.getBoundingClientRect();
  const isFree = [left + 3, left + width / 2].every((x) => control.contains(at(x, top + height / 2)));
  return `${control.textContent} ${isFree ? "can be pressed" : "is covered"}`;
};
const LETTERS = [..."bcdefghijklmnopqrstuvwx"];
const PHONE: Story["parameters"] = {
  layout: "fullscreen",
  viewport: { options: { phone: { name: "A phone", styles: { width: "390px", height: "700px" } } } },
};

/** An application that keeps its menu at the window's left, above everything else. */
const besideAMenu =
  (menu: number): NonNullable<Exclude<Story["decorators"], readonly unknown[]>> =>
  (Shown) => (
    <div data-testid="phone" style={{ display: "flex", width: 390 }}>
      <nav
        style={{
          position: "sticky",
          top: 0,
          zIndex: 20,
          flex: "none",
          width: menu,
          height: "100vh",
          background: "#e5e7eb",
        }}
      >
        Menu
      </nav>
      <main style={{ flex: 1, minWidth: 0, isolation: "isolate" }}>
        <Shown />
      </main>
    </div>
  );

/** What a sheet holds stands inside it, and can be pressed. */
const holdsAll = async (sheet: HTMLElement) => {
  const own = sheet.getBoundingClientRect();
  await expect(own.left).toBeGreaterThanOrEqual(0);
  await expect(own.right).toBeLessThanOrEqual(document.documentElement.clientWidth);
  await expect(own.bottom).toBeLessThanOrEqual(window.innerHeight);
  await expect(sheet.scrollWidth).toBeLessThanOrEqual(sheet.clientWidth);
  // A long one scrolls: these are the ones in sight.
  const controls = [...sheet.querySelectorAll("button, input, select")].filter((control) => {
    const { top, bottom } = control.getBoundingClientRect();
    return control.checkVisibility() && top >= own.top && bottom <= own.bottom;
  });
  await expect(controls.length).toBeGreaterThan(3);
  await expect(controls.map(lies)).toEqual(controls.map((control) => `${control.textContent} can be pressed`));
};

/**
 * regression: a phone, and the menu is folded. The panel and whatever opens as a sheet stand beside it, at the window's
 * bottom, and what is chosen stays in sight above.
 */
export const BesideAMenu: Story = {
  args: {
    areas: ["z z .", "y . a", ...LETTERS.map((id) => `${id} ${id} .`)],
    columns: ["1fr", "1fr", "1fr"],
    names: {},
  },
  parameters: PHONE,
  globals: { viewport: { value: "phone", isRotated: false } },
  decorators: [besideAMenu(55)],
  play: async ({ canvas, userEvent }) => {
    await toolsOf(canvas);
    const root = one(document, ".ww-css-grid-root");
    const beside = async (sheet: HTMLElement) => {
      const [own, grid] = [sheet.getBoundingClientRect(), root.getBoundingClientRect()];
      await expect(own.left).toBeGreaterThanOrEqual(grid.left);
      await expect(own.right).toBeLessThanOrEqual(grid.right);
      await holdsAll(sheet);
    };
    for (const width of [390, 320]) {
      canvas.getByTestId("phone").style.width = `${width}px`;
      await waitFor(() => expect(root.offsetWidth).toBe(width - 55));
      window.scrollTo({ top: 0, behavior: "instant" });
      one(bar("a"), "button").focus();
      await userEvent.keyboard("{Enter}");
      const panel = canvas.getByTestId("css-grid-panel");
      await beside(panel);
      for (const [key, where] of [
        ["{End}", "the last slot"],
        ["{ArrowDown}", "a row below it"],
        ["{ArrowUp}{ArrowUp}{ArrowUp}{ArrowUp}", "between two rows"],
        ["{Home}", "the first row"],
      ] as const) {
        await userEvent.keyboard(key);
        const place = one(document, '.ww-css-grid-mark[data-kind="here"], .ww-css-grid-line[data-strong]');
        const { top } = panel.getBoundingClientRect();
        // What is written at it, too.
        for (const part of [place, ...place.querySelectorAll(".ww-css-grid-label")]) {
          const { bottom, right } = part.getBoundingClientRect();
          await expect([where, bottom <= top, right <= width]).toEqual([where, true, true]);
        }
        await beside(panel);
      }
      await userEvent.click(canvas.getByRole("button", { name: "More…" }));
      await beside(one(document, '[data-testid="css-grid-box"][data-open]'));
      await userEvent.keyboard("{Escape}");
      await userEvent.click(one(document, '[data-testid="css-grid-head-column"][data-index="1"]'));
      await beside(canvas.getByTestId("css-grid-head-menu"));
      await userEvent.keyboard("{Escape}");
      await userEvent.click(canvas.getByRole("button", { name: "Empty slot, row 3, column 3" }));
      await beside(canvas.getByTestId("css-grid-list"));
      await userEvent.keyboard("{Escape}");
    }
  },
};

/**
 * regression: the same phone with the menu unfolded, or with more columns than the window has room for. The grid does not
 * fit then and reaches out of its place: a sheet is as wide as the grid, not as the place, and nothing covers it.
 */
export const BesideAnUnfoldedMenu: Story = {
  args: { areas: ["a b c d e f", "a g h i j k"], columns: Array<string>(6).fill("1fr"), names: {} },
  parameters: PHONE,
  globals: { viewport: { value: "phone", isRotated: false } },
  decorators: [besideAMenu(280)],
  play: async ({ canvas, userEvent }) => {
    await toolsOf(canvas);
    const root = one(document, ".ww-css-grid-root");
    for (const menu of [280, 55]) {
      one(document, "nav").style.width = `${menu}px`;
      await waitFor(() => expect(root.offsetWidth).toBe(390 - menu));
      const fromTheLeft = () => window.scrollTo({ left: 0, behavior: "instant" });
      fromTheLeft();
      await userEvent.click(one(document, '[data-testid="css-grid-head-column"][data-index="0"]'));
      await holdsAll(canvas.getByTestId("css-grid-head-menu"));
      await userEvent.keyboard("{Escape}");
      fromTheLeft();
      one(bar("a"), "button").focus();
      await userEvent.keyboard("{Enter}");
      const panel = canvas.getByTestId("css-grid-panel");
      await holdsAll(panel);
      // To the last column, and back again: the window goes sideways, the panel stays.
      for (const key of ["{End}", "{Home}"]) {
        await userEvent.keyboard(key);
        // Back where it stood there is no mark: its own bar is what is chosen.
        const place = document.querySelector('.ww-css-grid-mark[data-kind="here"]') ?? frame("a");
        const { left, right } = place.getBoundingClientRect();
        await expect([key, left >= 0, right <= 391]).toEqual([key, true, true]);
        await holdsAll(panel);
      }
      await userEvent.click(canvas.getByRole("button", { name: "More…" }));
      await holdsAll(one(document, '[data-testid="css-grid-box"][data-open]'));
      await userEvent.keyboard("{Escape}");
    }
  },
};

/** The tools are on their way: the page as it is read, with a line above it. */
export const ToolsOnTheirWay: Story = {
  args: { view: gridViewWith(() => new Promise(() => undefined)) },
  play: async ({ canvas }) => {
    await expect(await canvas.findByRole("status")).toHaveTextContent("The tools for the layout are on their way…");
    await expect(content("run")).toBeVisible();
  },
};

/** The tools did not come: the page is as it was, and one can ask again. */
export const ToolsDidNotLoad: Story = {
  args: { view: gridViewWith(() => Promise.reject(new Error("the network is down"))) },
  play: async ({ canvas }) => {
    await expect(await canvas.findByRole("alert")).toHaveTextContent(
      "The tools for the layout could not be loaded. The page is unchanged. Load again",
    );
    await expect(content("run")).toBeVisible();
    await expect(canvas.queryByTestId("css-grid-handle")).toBeNull();
  },
};

/** "Load again" brings them: the page keeps what is typed in it and how far it is scrolled. */
export const LoadedAgain: Story = {
  args: {
    view: (() => {
      let asked = 0;
      return gridViewWith(() =>
        ++asked === 1 ? Promise.reject(new Error("the network is down")) : import("../edit/GridEditor"),
      );
    })(),
    heights: { run: 1200 },
  },
  decorators: [
    (Shown) => (
      <div data-testid="window" style={{ height: 300, overflow: "auto" }}>
        <Shown />
      </div>
    ),
  ],
  play: async ({ canvas, userEvent }) => {
    const again = await canvas.findByRole("button", { name: "Load again" });
    const field = content("run");
    await userEvent.type(field, "typed");
    const scrolled = canvas.getByTestId("window");
    scrolled.scrollTop = 400;
    await expect(scrolled.scrollTop).toBe(400);
    const before = field.getBoundingClientRect().top;
    again.click();
    await toolsOf(canvas);
    await expect(content("run")).toBe(field);
    await expect(field).toHaveValue("typed");
    // Heads and bars come above it; what one looks at stays where it is.
    await waitFor(() => expect(Math.abs(field.getBoundingClientRect().top - before)).toBeLessThan(2));
  },
};

/** regression: without a gap each edge is still the widget's own that it lies on. */
export const NoGap: Story = {
  args: { gap: "0px" },
  play: async ({ canvas }) => {
    await toolsOf(canvas);
    for (const id of ["title", "state", "run", "steps"]) {
      const { left, right, top, bottom } = frame(id).getBoundingClientRect();
      const inside = {
        e: [right - 2, top + 14],
        w: [left + 2, top + 14],
        s: [left + 40, bottom - 2],
        n: [left + 40, top + 2],
      };
      for (const [side, [x, y]] of Object.entries(inside)) {
        const edge = at(x ?? 0, y ?? 0);
        await expect([side, edge?.getAttribute("data-cell"), edge?.getAttribute("data-edge")]).toEqual([
          side,
          id,
          side,
        ]);
      }
    }
  },
};

/** regression: a widget that is no higher than its bar can be pulled at every side, and its buttons can be pressed. */
export const LowWidget: Story = {
  args: { heights: { title: 0, state: 0 }, rows: ["auto", "auto", "auto"] },
  play: async ({ canvas }) => {
    await toolsOf(canvas);
    const { left, right, top, bottom } = frame("title").getBoundingClientRect();
    await expect(bottom - top).toBeLessThan(28);
    const middle = (top + bottom) / 2;
    await expect(at(right - 2, middle)).toHaveAttribute("data-edge", "e");
    await expect(at(left + 2, middle)).toHaveAttribute("data-edge", "w");
    await expect(at(left + 60, bottom - 2)).toHaveAttribute("data-edge", "s");
    const more = canvas.getByRole("button", { name: "More: Title" });
    const { clientX, clientY } = middleOf(more);
    await expect(more.contains(at(clientX, clientY))).toBe(true);
  },
};

/** regression: a row lower than a bar does not lead the pointer astray in the rows below it. */
export const LowRow: Story = {
  args: { rows: ["10px", "auto", "auto"] },
  play: async ({ canvas }) => {
    await toolsOf(canvas);
    const pointer = await press(bar("form"));
    const { left, top } = frame("run").getBoundingClientRect();
    await pointer.to({ clientX: left + 60, clientY: top + 5 }, /with Run$/);
    await pointer.to(middleOf(one(document, '[data-head="row"][data-index="0"]')), /^Form/);
    await pointer.letGo();
  },
};

/** regression: what the host keeps at the window's top hides no head, and nothing that lies under it can be aimed at. */
export const BelowABar: Story = {
  // So high that the page, which scrolls by itself up there, does not come to its top while the sentence is waited for.
  args: { heights: { run: 3000, steps: 90 } },
  decorators: [
    (Shown) => (
      <div style={{ paddingBottom: 600 }}>
        <header style={{ position: "sticky", top: 0, zIndex: 20, height: 48, background: "#e5e7eb" }}>A bar</header>
        <Shown />
      </div>
    ),
  ],
  play: async ({ canvas, args }) => {
    await toolsOf(canvas);
    const top = frame("run").getBoundingClientRect().top + window.scrollY;
    window.scrollTo({ top: top + 2500, behavior: "instant" });
    const head = one(document, '[data-head="column"][data-index="0"]');
    await waitFor(() => expect(head.getBoundingClientRect().top).toBeGreaterThanOrEqual(48));
    const { clientX, clientY } = middleOf(head);
    await expect(head.contains(at(clientX, clientY))).toBe(true);
    const pointer = await press(bar("steps"));
    await pointer.to({ clientX, clientY: 24 }, /nothing changes/);
    await pointer.letGo();
    await expect(args.onChange).not.toHaveBeenCalled();
    window.scrollTo({ top: 0, behavior: "instant" });
  },
};

/** regression: the outlines take no room: the page keeps its size until the drop, and no widget reacts to the pointer. */
export const WhatWouldHappen: Story = {
  play: async ({ canvas, args }) => {
    await toolsOf(canvas);
    const grid = canvas.getByTestId("css-grid");
    const size = () => [grid.offsetWidth, grid.offsetHeight, grid.scrollWidth, document.body.scrollHeight];
    const before = size();
    const pointer = await press(bar("steps"));
    await pointer.to(middleOf(content("run")), /swaps places/);
    await expect(size()).toEqual(before);
    const { clientX, clientY } = middleOf(content("run"));
    await expect(at(clientX, clientY)).not.toBe(content("run"));
    await expect(getComputedStyle(content("run")).cursor).toBe("grabbing");
    const last = frame("form").getBoundingClientRect();
    await pointer.to({ clientX: last.left + 80, clientY: last.bottom + 2 }, /gets a row of its own below row 3/);
    await expect(size()).toEqual(before);
    await expect(args.onChange).not.toHaveBeenCalled();
    await pointer.letGo();
    await expect(args.onChange).toHaveBeenCalledTimes(1);
  },
};

/** A layer a widget puts on top of itself stays inside the widget: its bar and its corner can be reached. */
export const LayerInAWidget: Story = {
  play: async ({ canvas }) => {
    await toolsOf(canvas);
    const layer = document.createElement("div");
    layer.style.cssText = "position:absolute;inset:-40px 0 0;z-index:1000;background:#fde68a";
    const cell = content("run").parentElement;
    if (cell === null) throw new Error("no cell");
    cell.style.position = "relative";
    cell.append(layer);
    const { right, bottom } = frame("run").getBoundingClientRect();
    await expect(at(right - 4, bottom - 4)).toHaveAttribute("data-edge", "se");
    const { clientX, clientY } = middleOf(bar("run"));
    await expect(bar("run").contains(at(clientX, clientY))).toBe(true);
    layer.remove();
  },
};
