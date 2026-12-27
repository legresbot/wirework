import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, userEvent, waitFor, within } from "storybook/test";
import { antdBreadcrumbs } from "../widgets/antd-breadcrumbs";
import { WidgetStory } from "./harness";
import { playground } from "./playground";

const meta = { title: "Widgets/antd-breadcrumbs" } satisfies Meta;

export default meta;
type Story = StoryObj<typeof meta>;

/** Change the crumbs in `items`, what fills their places in `values`, and the width of the cell to see the line fold. */
export const Playground: Story = playground(antdBreadcrumbs);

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

const story = (key: string, more: { viewModel?: Record<string, unknown>; seed?: object; cellWidth?: number } = {}) => (
  <WidgetStory
    key={key}
    definition={antdBreadcrumbs}
    seed={{ route: { application: "billing", run: "123456" }, applications: APPLICATIONS, ...more.seed }}
    viewModel={{
      inputs: { values: "route", options: "applications" },
      on: { selected: [{ set: "went", from: "href" }], chosen: [{ set: "route", from: "values" }] },
      label: "Where you are",
      items: ITEMS,
      ...more.viewModel,
    }}
    {...(more.cellWidth === undefined ? {} : { cellWidth: more.cellWidth })}
  />
);

const page = () => within(document.body);

/** The line, and what a press and a pick say: the address of a crumb, and the address of the option with the run gone. */
export const Line: Story = {
  render: () => story("line"),
  play: async ({ canvas }) => {
    const line = canvas.getByRole("navigation", { name: "Where you are" });
    await expect(within(line).getByText("Run 123456")).toHaveAttribute("aria-current", "page");
    await userEvent.click(within(line).getByRole("link", { name: "Runs" }));
    const store = canvas.getByTestId("story-store");
    await waitFor(() => expect(store).toHaveTextContent('"went": "/applications/billing/runs"'));
    await userEvent.click(within(line).getByRole("combobox", { name: "Application" }));
    await userEvent.click(await page().findByRole("option", { name: "Shop" }));
    await waitFor(() => expect(store).toHaveTextContent('"went": "/applications/shop/runs"'));
  },
};

/** Without an address the choice is a value of the page: the page's own reaction keeps it, and the run is gone from the line. */
export const ChoiceKeptByThePage: Story = {
  render: () =>
    story("kept", {
      viewModel: { items: ITEMS.map((item) => (item.key === "application" ? { ...item, to: undefined } : item)) },
    }),
  play: async ({ canvas }) => {
    const choice = canvas.getByRole("combobox", { name: "Application" });
    choice.focus();
    await userEvent.keyboard("{ArrowDown}");
    await waitFor(() => expect(page().getByRole("combobox", { name: "Search Application" })).toHaveFocus());
    await userEvent.keyboard("sea");
    await expect(page().getAllByRole("option")).toHaveLength(1);
    await userEvent.keyboard("{Enter}");
    await waitFor(() => expect(choice).toHaveTextContent("Search"));
    await expect(choice).toHaveFocus();
    await expect(canvas.queryByText("Run 123456")).toBeNull();
    await expect(canvas.getByText("Runs")).toHaveAttribute("aria-current", "page");
  },
};

/** With an address too the name is a link and the arrow beside it opens the choice. */
export const LinkAndChoice: Story = {
  render: () =>
    story("both", {
      viewModel: {
        items: ITEMS.map((item) =>
          item.key === "application" ? { ...item, href: "/applications/{application}" } : item,
        ),
      },
    }),
};

/** The list is on its way. */
export const Loading: Story = { render: () => story("loading", { seed: { applications: undefined } }) };

/** No room: the outermost are folded, where one is and the choice stay. */
export const Narrow: Story = {
  render: () => story("narrow", { cellWidth: 260 }),
  play: async ({ canvas }) => {
    await waitFor(() => expect(canvas.getByRole("button", { name: "Show Applications" })).toBeVisible());
    await expect(canvas.getByRole("combobox", { name: "Application" })).toBeVisible();
    await expect(canvas.getByText("Run 123456")).toBeVisible();
  },
};
