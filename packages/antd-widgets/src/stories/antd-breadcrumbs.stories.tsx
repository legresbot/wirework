import { useState } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { Breadcrumb, ConfigProvider, theme, type ThemeConfig } from "antd";
import { expect, fireEvent, fn, spyOn, userEvent, waitFor, within } from "storybook/test";
import { antdBreadcrumbs } from "../widgets/antd-breadcrumbs";
import { breadcrumbsConformance } from "./conformance";
import { WidgetStory } from "./harness";
import { playground } from "./playground";

const meta = { title: "Widgets/antd-breadcrumbs" } satisfies Meta;

export default meta;
type Story = StoryObj<typeof meta>;

/** Change the crumbs in `items`, what fills their places in `values`, and the width of the cell to see the line fold. */
export const Playground: Story = playground(antdBreadcrumbs);

// The `breadcrumbs` contract's conformance set.
const conformance = breadcrumbsConformance(antdBreadcrumbs);
export const Links: Story = conformance.Links;
export const ChoiceThatLeads: Story = conformance.ChoiceThatLeads;
export const ChoiceWithoutAddress: Story = conformance.ChoiceWithoutAddress;
export const NothingChosen: Story = conformance.NothingChosen;
export const DisabledOption: Story = conformance.DisabledOption;
export const OnItsWay: Story = conformance.OnItsWay;

const APPLICATIONS = [
  { value: "billing", label: "Billing", group: "Money", icon: "file" },
  { value: "checkout", label: "Checkout", group: "Money" },
  { value: "invoices", label: "Invoices", group: "Money" },
  { value: "payroll", label: "Payroll", group: "Money", disabled: true },
  { value: "shop", label: "Shop", group: "Storefront", icon: "home" },
  { value: "search", label: "Search", group: "Storefront" },
  { value: "catalog", label: "Product catalog", group: "Storefront" },
  { value: "alerts", label: "Alerts", group: "Operations" },
  { value: "deploys", label: "Deploys", group: "Operations" },
];

const ITEMS = [
  { key: "applications", label: "Applications", href: "/applications" },
  { key: "application", label: "Application", choice: true, to: "/applications/{application}/runs" },
  { key: "runs", label: "Runs", href: "/applications/{application}/runs" },
  { key: "run", label: "Run {run}" },
];

/** With an address too the name is a link, and the arrow beside it opens the list. */
const LINK_AND_CHOICE = ITEMS.map((item) =>
  item.key === "application" ? { ...item, href: "/applications/{application}" } : item,
);

interface StoryWants {
  viewModel?: Record<string, unknown>;
  seed?: object;
  cellWidth?: number;
  showStore?: boolean;
}

const story = (key: string, { viewModel, seed, ...cell }: StoryWants = {}) => (
  <WidgetStory
    key={key}
    definition={antdBreadcrumbs}
    seed={{ route: { application: "billing", run: "123456" }, applications: APPLICATIONS, ...seed }}
    viewModel={{
      inputs: { values: "route", options: "applications" },
      on: { selected: [{ set: "went", from: "href" }], chosen: [{ set: "route", from: "values" }] },
      label: "Where you are",
      items: ITEMS,
      ...viewModel,
    }}
    {...cell}
  />
);

const page = () => within(document.body);
type Canvas = ReturnType<typeof within>;
const choiceOf = (canvas: Canvas, name = "Application") => canvas.getByRole("combobox", { name });
const searchBox = () => page().getByRole("combobox", { name: "Search Application" });
const store = (canvas: Canvas) => canvas.getByTestId("story-store");

/* ------------------------------ antd's look ------------------------------ */

/** Something drawn in a line: a text or an icon, how it looks, and where it stands in its box, px. */
interface Part {
  look: string;
  place: readonly number[];
}

/** All that is drawn in `box`, in order: every text and every icon — not what is only there to be read aloud. */
function drawn(box: HTMLElement): Part[] {
  const from = box.getBoundingClientRect();
  const parts: Part[] = [];
  const add = (what: string, element: Element, at: DOMRect) => {
    const { color, fontSize, fontWeight, clipPath } = getComputedStyle(element);
    if (clipPath !== "none") return;
    const place = [at.left - from.left, at.top - from.top, at.width, at.height];
    parts.push({ look: `${what} ${color} ${fontSize} ${fontWeight}`, place });
  };
  const walker = document.createTreeWalker(box, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node !== null; node = walker.nextNode()) {
    if (node instanceof SVGSVGElement) add("icon", node, node.getBoundingClientRect());
    else if (node instanceof Text && node.parentElement !== null) {
      const range = document.createRange();
      range.selectNode(node);
      add(node.data, node.parentElement, range.getBoundingClientRect());
    }
  }
  return parts;
}

/** What of `ours` is not as in `own`: another look, or a pixel and more away. */
function differences(ours: readonly Part[], own: readonly Part[]): string[] {
  const said = (part: Part | undefined) => (part === undefined ? "nothing" : `${part.look} at ${part.place.join("/")}`);
  const near = (one: Part | undefined, other: Part | undefined) =>
    one?.look === other?.look &&
    (one?.place ?? []).every((pixels, side) => Math.abs(pixels - (other?.place[side] ?? Infinity)) < 1);
  return Array.from({ length: Math.max(ours.length, own.length) }, (_, index) => index)
    .filter((index) => !near(ours[index], own[index]))
    .map((index) => `${said(ours[index])}, in antd's: ${said(own[index])}`);
}

const link = (text: string, href: string) => ({ title: text, href });
const applicationMenu = { items: [{ key: "shop", label: "Shop" }] };

/** The same lines twice: the widget's, and antd's own Breadcrumb with the same crumbs. */
const LINES = [
  {
    name: "whole",
    widget: {},
    antd: [
      link("Applications", "/applications"),
      { title: "Billing", menu: applicationMenu },
      link("Runs", "/applications/billing/runs"),
      { title: "Run 123456" },
    ],
  },
  {
    name: "link-and-arrow",
    widget: { viewModel: { items: LINK_AND_CHOICE } },
    antd: [
      link("Applications", "/applications"),
      { ...link("Billing", "/applications/billing"), menu: applicationMenu },
      link("Runs", "/applications/billing/runs"),
      { title: "Run 123456" },
    ],
  },
  {
    // The last crumb is a link of the widget and none of antd's, and looks the same.
    name: "ends-in-a-link",
    widget: { seed: { route: { application: "billing" } } },
    antd: [link("Applications", "/applications"), { title: "Billing", menu: applicationMenu }, { title: "Runs" }],
  },
];

const beside = (own: ThemeConfig = {}) => (
  <ConfigProvider theme={own}>
    {LINES.map(({ name, widget, antd }) => (
      <div key={name} data-testid={name} style={{ padding: 16 }}>
        <div data-testid="widget">{story(name, { ...widget, showStore: false })}</div>
        <div data-testid="antd" style={{ marginTop: 16 }}>
          <Breadcrumb items={antd} />
        </div>
      </div>
    ))}
  </ConfigProvider>
);

const sameAsAntd: NonNullable<Story["play"]> = async ({ canvas }) => {
  for (const { name, antd } of LINES) {
    const pair = within(canvas.getByTestId(name));
    const own = drawn(pair.getByTestId("antd"));
    // Its crumbs, a separator between each two, and the arrow: the comparison compares something.
    await expect(own).toHaveLength(2 * antd.length);
    await waitFor(() => expect(differences(drawn(pair.getByTestId("widget")), own)).toEqual([]));
  }
};

/** At rest the line looks as antd's own Breadcrumb: every text, separator and arrow in the same place, as wide and in the same colour. */
export const LooksAsAntdDrawsIt: Story = { render: () => beside(), play: sameAsAntd };

/** What an application sets for Breadcrumb in its theme shows in the widget as it does in antd's own. */
export const TakesTheApplicationsTheme: Story = {
  render: () =>
    beside({
      algorithm: theme.darkAlgorithm,
      token: { fontSize: 16 },
      components: { Breadcrumb: { separatorMargin: 14, lastItemColor: "#d4380d", linkColor: "#13a8a8" } },
    }),
  parameters: { backgrounds: { default: "dark" } },
  play: sameAsAntd,
};

/* ------------------------------ the keyboard ------------------------------ */

/** A link pressed with the keyboard becomes the last crumb, and the keyboard is still on it: Tab goes on from there. */
export const KeyboardStaysOnTheLastCrumb: Story = {
  render: () =>
    story("keyboard-stays", {
      viewModel: {
        on: {
          selected: [
            { set: "went", from: "href" },
            { set: "route.run", value: "" },
          ],
        },
      },
    }),
  play: async ({ canvas }) => {
    const runs = canvas.getByRole("link", { name: "Runs" });
    runs.focus();
    await userEvent.keyboard("{Enter}");
    await waitFor(() => expect(canvas.queryByText("Run 123456")).toBeNull());
    await expect(canvas.getByRole("link", { name: "Runs" })).toHaveAttribute("aria-current", "page");
    await expect(canvas.getByRole("link", { name: "Runs" })).toHaveFocus();
  },
};

/** From eight options on there is a search: every word counts, the keyboard walks what was found, and Enter picks. */
export const FoundByTyping: Story = {
  render: () => story("found"),
  play: async ({ canvas }) => {
    choiceOf(canvas).focus();
    await userEvent.keyboard("{ArrowDown}");
    await waitFor(() => expect(searchBox()).toHaveFocus());
    await expect(page().getByRole("group", { name: "Storefront" })).toHaveTextContent("Shop");
    await userEvent.keyboard("no such thing");
    await expect(page().queryByRole("option")).toBeNull();
    await expect(page().getByRole("status")).toHaveTextContent("Nothing found for “no such thing”");
    await userEvent.clear(searchBox());
    await userEvent.keyboard("catalog prod");
    await expect(page().getAllByRole("option")).toHaveLength(1);
    await userEvent.keyboard("{Enter}");
    await waitFor(() => expect(store(canvas)).toHaveTextContent('"went": "/applications/catalog/runs"'));
    await expect(choiceOf(canvas)).toHaveFocus();
  },
};

/** The arrow keys start at what is chosen, go around, and pass by what is disabled. */
export const WalkedWithTheArrows: Story = {
  render: () => story("walked"),
  play: async ({ canvas }) => {
    const at = () => document.getElementById(searchBox().getAttribute("aria-activedescendant") ?? "");
    choiceOf(canvas).focus();
    await userEvent.keyboard("{ArrowDown}");
    await waitFor(() => expect(searchBox()).toHaveFocus());
    await expect(at()).toHaveTextContent("Billing");
    await userEvent.keyboard("{ArrowDown}{ArrowDown}{ArrowDown}");
    await expect(at()).toHaveTextContent("Shop");
    await userEvent.keyboard("{ArrowUp}{ArrowUp}{ArrowUp}{ArrowUp}");
    await expect(at()).toHaveTextContent("Deploys");
    await userEvent.keyboard("{ArrowDown}");
    await expect(at()).toHaveTextContent("Billing");
  },
};

/**
 * A short list has no search box: a letter goes to the next option that starts with it. Escape closes the list and
 * picks nothing; the keyboard is on the crumb again — and nothing around the line answers that Escape too.
 */
export const ShortListClosedByEscape: Story = {
  render: () => story("closed", { seed: { applications: APPLICATIONS.slice(0, 3) } }),
  play: async ({ canvas }) => {
    const choice = choiceOf(canvas);
    choice.focus();
    await userEvent.keyboard("{ArrowDown}");
    const list = await page().findByRole("listbox", { name: "Application" });
    await waitFor(() => expect(list).toHaveFocus());
    await expect(page().queryByRole("combobox", { name: "Search Application" })).toBeNull();
    await userEvent.keyboard("i");
    const at = document.getElementById(list.getAttribute("aria-activedescendant") ?? "");
    await expect(at).toHaveTextContent("Invoices");
    const heard = fn();
    window.addEventListener("keydown", heard);
    await userEvent.keyboard("{Escape}");
    window.removeEventListener("keydown", heard);
    await expect(heard).not.toHaveBeenCalled();
    await expect(choice).toHaveFocus();
    await expect(choice).toHaveAttribute("aria-expanded", "false");
    await expect(store(canvas)).not.toHaveTextContent("went");
  },
};

/** regression: with nothing in the list the keyboard is on the crumb, and the first Tab was lost there. It closes the list and goes on, as from a list with options. */
export const TabWithNothingInTheList: Story = {
  render: () => (
    <>
      {[undefined, []].map((applications, index) => (
        <div key={index} data-testid={`line-${index}`}>
          {story(`tab-${index}`, { seed: { applications }, showStore: false })}
        </div>
      ))}
    </>
  ),
  play: async ({ canvas }) => {
    for (const [index, note] of ["Loading…", "Nothing to choose from"].entries()) {
      const line = within(canvas.getByTestId(`line-${index}`));
      for (const [keys, next] of [
        ["{Tab}", "Runs"],
        ["{Shift>}{Tab}{/Shift}", "Applications"],
      ] as const) {
        choiceOf(line).focus();
        await userEvent.keyboard("{Enter}");
        await waitFor(() => expect(page().getByText(note)).toBeVisible());
        await expect(choiceOf(line)).toHaveFocus();
        await userEvent.keyboard(keys);
        await expect(line.getByRole("link", { name: next })).toHaveFocus();
        await expect(choiceOf(line)).toHaveAttribute("aria-expanded", "false");
        await waitFor(() => expect(page().queryByText(note)).toBeNull());
      }
    }
  },
};

/** regression: opened again while it still fades away, the list is the same element — and takes the keyboard all the same. */
export const OpenedAgainAtOnce: Story = {
  render: () => story("again"),
  play: async ({ canvas }) => {
    choiceOf(canvas).focus();
    await userEvent.keyboard("{ArrowDown}");
    await waitFor(() => expect(searchBox()).toHaveFocus());
    await userEvent.keyboard("shop{Escape}{ArrowDown}");
    await waitFor(() => expect(searchBox()).toHaveFocus());
    // With nothing typed: what was looked for is of the time before.
    await expect(searchBox()).toHaveValue("");
    await expect(page().getAllByRole("option")).toHaveLength(APPLICATIONS.length);
  },
};

/** Going there may open the page anew, and the line on it: the keyboard comes back to the crumb it picked at. */
function PageOpenedAnew() {
  const [went, setWent] = useState("");
  return (
    <WidgetStory
      key={went}
      definition={antdBreadcrumbs}
      seed={{ route: { application: went === "" ? "billing" : "shop" }, applications: APPLICATIONS }}
      data={{ went }}
      onData={(_, href) => setWent(String(href))}
      viewModel={{
        inputs: { values: "route", options: "applications" },
        on: { selected: [{ set: "went", from: "href" }] },
        items: ITEMS,
      }}
    />
  );
}
export const PageOpensAnewAfterAPick: Story = {
  render: () => <PageOpenedAnew />,
  play: async ({ canvas }) => {
    const before = choiceOf(canvas);
    before.focus();
    await userEvent.keyboard("{ArrowDown}");
    await waitFor(() => expect(searchBox()).toHaveFocus());
    await userEvent.keyboard("shop{Enter}");
    await waitFor(() => expect(choiceOf(canvas)).toHaveTextContent("Shop"));
    await expect(before).not.toBeInTheDocument();
    await waitFor(() => expect(choiceOf(canvas)).toHaveFocus());
  },
};

/* ------------------------------- the choice ------------------------------- */

/** With an address the name leads there, and the arrow beside it opens the list — to a screen reader with what is chosen. */
export const LinkAndChoice: Story = {
  render: () => story("both", { viewModel: { items: LINK_AND_CHOICE } }),
  play: async ({ canvas }) => {
    await userEvent.click(canvas.getByRole("link", { name: "Billing" }));
    await waitFor(() => expect(store(canvas)).toHaveTextContent('"went": "/applications/billing"'));
    await expect(page().queryByRole("listbox")).toBeNull();
    const arrow = choiceOf(canvas);
    await expect(arrow).toHaveTextContent("Billing");
    await userEvent.click(arrow);
    await userEvent.click(await page().findByRole("option", { name: "Shop" }));
    await waitFor(() => expect(store(canvas)).toHaveTextContent('"went": "/applications/shop/runs"'));
    await expect(arrow).toHaveFocus();
  },
};

/** Two crumbs choose, each from its own list; what was chosen behind the first is gone when that one changes. */
export const TwoChoices: Story = {
  render: () =>
    story("two", {
      seed: {
        route: { application: "billing", environment: "production" },
        applications: {
          application: APPLICATIONS.slice(0, 3),
          environment: [
            { value: "production", label: "Production" },
            { value: "staging", label: "Staging" },
          ],
        },
      },
      viewModel: {
        items: [
          { key: "application", label: "Application", choice: true },
          { key: "environment", label: "Environment", choice: true },
        ],
      },
    }),
  play: async ({ canvas }) => {
    await userEvent.click(choiceOf(canvas, "Environment"));
    await userEvent.click(await page().findByRole("option", { name: "Staging" }));
    await waitFor(() => expect(choiceOf(canvas, "Environment")).toHaveTextContent("Staging"));
    await expect(choiceOf(canvas)).toHaveTextContent("Billing");
    await userEvent.click(choiceOf(canvas));
    await userEvent.click(await page().findByRole("option", { name: "Checkout" }));
    await waitFor(() => expect(choiceOf(canvas)).toHaveTextContent("Checkout"));
    await expect(choiceOf(canvas, "Environment")).toHaveTextContent("Select…");
  },
};

/** The list arrives while it is open, and becomes another one: each press on the button is the server's next answer. */
const ANSWERS = [undefined, APPLICATIONS, APPLICATIONS.slice(0, 3), [], APPLICATIONS.slice(0, 3)];
function ListArrives() {
  const [answer, setAnswer] = useState(0);
  return (
    <>
      <WidgetStory
        definition={antdBreadcrumbs}
        seed={{ route: { application: "billing" } }}
        data={{ applications: ANSWERS[answer] }}
        viewModel={{
          inputs: { values: "route", options: "applications" },
          on: { selected: [{ set: "went", from: "href" }] },
          items: ITEMS,
        }}
      />
      <button type="button" onClick={() => setAnswer((before) => before + 1)}>
        The next answer
      </button>
    </>
  );
}
/** The options stand where "Loading…" stood, and the keyboard is always where it can be used: in the search, in the list, or on the crumb. */
export const ListArrivesWhileOpen: Story = {
  render: () => <ListArrives />,
  play: async ({ canvas }) => {
    // Only the click: a real press on the button would take the keyboard, and close the list.
    const answer = () => fireEvent.click(canvas.getByRole("button", { name: "The next answer" }));
    choiceOf(canvas).focus();
    await userEvent.keyboard("{Enter}");
    // The list opens with a fade: visible when it ends.
    await waitFor(() => expect(page().getByText("Loading…")).toBeVisible());
    await answer();
    await waitFor(() => expect(searchBox()).toHaveFocus());
    await expect(page().queryByText("Loading…")).toBeNull();
    await expect(choiceOf(canvas)).toHaveTextContent("Billing");
    await userEvent.keyboard("shop");
    await expect(page().getAllByRole("option")).toHaveLength(1);
    // Fewer options: no search any more, so nothing is looked for.
    await answer();
    await waitFor(() => expect(page().getByRole("listbox", { name: "Application" })).toHaveFocus());
    await expect(page().getAllByRole("option")).toHaveLength(3);
    await answer();
    await expect(await page().findByText("Nothing to choose from")).toBeInTheDocument();
    await expect(choiceOf(canvas)).toHaveFocus();
    await answer();
    await waitFor(() => expect(page().getByRole("listbox", { name: "Application" })).toHaveFocus());
    await userEvent.keyboard("{ArrowDown}{Enter}");
    await waitFor(() => expect(store(canvas)).toHaveTextContent('"went": "/applications/checkout/runs"'));
    await expect(choiceOf(canvas)).toHaveFocus();
  },
};

/** regression: a list wrong at one place was "Loading…" for ever. What is good in it is offered, and the console says what is not. */
export const ListWrongAtOnePlace: Story = {
  render: () => {
    const [billing, checkout, invoices] = APPLICATIONS;
    const halfAnEmoji = { value: "\uD83D", label: "Cut in two" };
    return (
      <>
        {story("wrong", {
          seed: {
            applications: [
              billing,
              { ...checkout, id: 7 },
              { ...invoices, href: "https://elsewhere.example" },
              halfAnEmoji,
            ],
          },
        })}
        {story("no-list", {
          seed: { applications: "an error page" },
          viewModel: { items: [{ key: "region", label: "Region", choice: true }] },
        })}
      </>
    );
  },
  beforeEach: () => {
    spyOn(console, "warn").mockImplementation(() => undefined);
  },
  play: async ({ canvas }) => {
    await userEvent.click(choiceOf(canvas));
    await expect(await page().findAllByRole("option")).toHaveLength(3);
    // Its value cannot be written into an address: there is nowhere to go.
    await expect(page().getByRole("option", { name: "Cut in two" })).toHaveAttribute("aria-disabled", "true");
    await userEvent.click(page().getByRole("option", { name: "Checkout" }));
    await waitFor(() =>
      expect(canvas.getAllByTestId("story-store")[0]).toHaveTextContent("/applications/checkout/runs"),
    );
    await userEvent.click(choiceOf(canvas, "Region"));
    await expect(await page().findByText("The list cannot be shown")).toBeInTheDocument();
    await expect(page().queryByText("Loading…")).toBeNull();
    const said = (words: RegExp) => expect(console.warn).toHaveBeenCalledWith(expect.stringMatching(words));
    await said(/^breadcrumbs: "applications": an option has no "id" — it is ignored$/);
    await said(/^breadcrumbs: "applications": option 3 is left out — href: /);
    await said(/^breadcrumbs: "applications": not a list of options$/);
  },
};

/* -------------------------------- the room -------------------------------- */

/** No room: the outermost are folded into one button, where one is and the choice stay — and come back with the room. */
export const Narrow: Story = {
  render: () => story("narrow", { cellWidth: 260 }),
  play: async ({ canvas }) => {
    const fold = await canvas.findByRole("button", { name: "Show Applications" });
    await expect(choiceOf(canvas)).toBeVisible();
    await expect(canvas.getByText("Run 123456")).toBeVisible();
    await expect(canvas.queryByRole("link", { name: "Applications" })).toBeNull();
    await userEvent.click(fold);
    await userEvent.click(await page().findByRole("menuitem", { name: "Applications" }));
    await waitFor(() => expect(store(canvas)).toHaveTextContent('"went": "/applications"'));
    const cell = canvas.getByRole("navigation").closest<HTMLElement>(".ww-cell");
    if (cell === null) throw new Error("The line stands in no cell");
    cell.style.width = "700px";
    await waitFor(() => expect(canvas.getByRole("link", { name: "Applications" })).toBeVisible());
    await expect(canvas.queryByRole("button", { name: /^Show / })).toBeNull();
  },
};

/**
 * regression: the builder's preview draws the line smaller. It folds there what it folds at full size, and then rests:
 * measured as it was drawn, it folded and unfolded without end.
 */
export const DrawnSmaller: Story = {
  render: () => (
    <>
      {[1, 0.6].map((scale) => (
        <div
          key={scale}
          data-testid={`scale-${scale}`}
          style={{ transform: `scale(${scale})`, transformOrigin: "0 0" }}
        >
          {story("drawn", { cellWidth: 400, showStore: false })}
        </div>
      ))}
    </>
  ),
  play: async ({ canvas }) => {
    const full = canvas.getByTestId("scale-1");
    const smaller = canvas.getByTestId("scale-0.6");
    const frames = async (count: number) => {
      for (let left = count; left > 0; left -= 1) await new Promise(requestAnimationFrame);
    };
    const foldedIn = (line: HTMLElement) =>
      within(line)
        .queryAllByRole("button", { name: /^Show / })
        .map((button) => button.getAttribute("aria-label"));
    const seen = new Set<string>();
    for (const width of [400, 280, 250, 220, 190, 160]) {
      for (const cell of canvas.getAllByRole("navigation").map((line) => line.closest<HTMLElement>(".ww-cell")))
        cell?.style.setProperty("width", `${width}px`);
      await frames(4);
      const changed = fn();
      const watch = new MutationObserver(changed);
      watch.observe(smaller, { subtree: true, childList: true });
      await frames(6);
      watch.disconnect();
      await expect(changed, `at ${width} px`).not.toHaveBeenCalled();
      await expect(foldedIn(smaller), `at ${width} px`).toEqual(foldedIn(full));
      seen.add(foldedIn(full).join());
    }
    // The widths are such that something is folded at one and nothing at another: the comparison compares something.
    await expect(seen.size).toBeGreaterThan(1);
  },
};

/**
 * regression: a line that gets narrower takes the room from the last crumb first, and then from the choice, pixel by
 * pixel: neither jumps, and the last one never gets wider again. A short last crumb is not cut for it.
 */
export const NarrowerAndNarrower: Story = {
  render: () => {
    const applications = [{ value: "notify", label: "Customer notification service" }];
    const line = (key: string, run: object) => (
      <div data-testid={key}>
        {story(key, { seed: { route: { application: "notify", ...run }, applications }, showStore: false })}
      </div>
    );
    return (
      <>
        {line("long-last", { run: "a run with a name as long as somebody likes to make it" })}
        {line("short-last", {})}
      </>
    );
  },
  play: async ({ canvas }) => {
    const widths = (line: string) => {
      const crumbs = within(canvas.getByTestId(line)).getAllByTestId("breadcrumb");
      const wide = (key: string) =>
        crumbs.find((crumb) => crumb.dataset["key"] === key)?.getBoundingClientRect().width ?? 0;
      return { choice: wide("application"), last: wide(line === "long-last" ? "run" : "runs") };
    };
    const cells = canvas.getAllByRole("navigation").map((line) => line.closest<HTMLElement>(".ww-cell"));
    const jumps: string[] = [];
    let before: Record<string, { choice: number; last: number }> = {};
    const STEP = 6;
    for (let room = 480; room >= 234; room -= STEP) {
      for (const cell of cells) cell?.style.setProperty("width", `${room}px`);
      for (let frames = 3; frames > 0; frames -= 1) await new Promise(requestAnimationFrame);
      const now = { "long-last": widths("long-last"), "short-last": widths("short-last") };
      for (const [line, { choice, last }] of Object.entries(now)) {
        const was = before[line] ?? { choice, last };
        if (was.choice - choice > STEP + 1)
          jumps.push(`${line} at ${room}: the choice from ${was.choice} to ${choice}`);
        // It grows where a crumb was just folded and gives it its room — never at the cost of the choice.
        if (choice < was.choice && last > was.last + 1)
          jumps.push(`${line} at ${room}: the last from ${was.last} to ${last}`);
      }
      before = now;
    }
    await expect(jumps).toEqual([]);
    // It came so far that the choices were cut: the last crumb has its 80 pixels then, a short one its own.
    await expect(before["long-last"]?.choice).toBeLessThan(100);
    await expect(before["long-last"]?.last).toBeGreaterThan(75);
    await expect(before["long-last"]?.last).toBeLessThan(81);
    await expect(before["short-last"]?.last).toBeLessThan(50);
    const short = within(canvas.getByTestId("short-last")).getByText("Runs");
    await expect(short.scrollWidth).toBeLessThanOrEqual(short.clientWidth);
  },
};

/** A name longer than the line is cut and still whole in its tip; the choice before it can be pressed. */
export const LongNames: Story = {
  render: () =>
    story("long", {
      cellWidth: 320,
      seed: { route: { application: "billing", run: "a run with a name as long as somebody likes to make it" } },
    }),
  play: async ({ canvas }) => {
    const last = canvas.getByText("Run a run with a name as long as somebody likes to make it");
    await expect(last).toHaveAttribute("title", last.textContent);
    await waitFor(() => expect(last.scrollWidth).toBeGreaterThan(last.clientWidth));
    const line = canvas.getByRole("navigation").getBoundingClientRect();
    await expect(last.getBoundingClientRect().right).toBeLessThanOrEqual(line.right + 0.5);
    await expect(choiceOf(canvas)).toBeVisible();
  },
};
