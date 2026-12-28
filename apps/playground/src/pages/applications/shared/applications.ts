/**
 * The applications of this page and their runs — what a server would answer:
 * which applications the person may open (Payroll is shown and may not be
 * chosen), and the runs of one, the same every time.
 */
import type { BreadcrumbOption } from "@wirework/widget-contracts";

export const APPLICATIONS: readonly BreadcrumbOption[] = [
  { value: "billing", label: "Billing", group: "Money", icon: "file" },
  { value: "checkout", label: "Checkout", group: "Money", icon: "table" },
  { value: "invoices", label: "Invoices", group: "Money", icon: "list" },
  { value: "payroll", label: "Payroll", group: "Money", icon: "team", disabled: true },
  { value: "shop", label: "Shop", group: "Storefront", icon: "home" },
  { value: "search", label: "Search", group: "Storefront", icon: "star" },
  { value: "catalog", label: "Product catalog", group: "Storefront", icon: "grid" },
  { value: "alerts", label: "Alerts", group: "Operations", icon: "dashboard" },
  { value: "deploys", label: "Deploys", group: "Operations", icon: "build" },
  { value: "settings", label: "Shared settings", group: "Operations", icon: "settings" },
];

export interface ApplicationRun {
  id: string;
  application: string;
  name: string;
  status: string;
  started: string;
}

const SUITES = ["smoke", "regression", "nightly", "migration"];
const STATUSES = ["Success", "Failed", "Running", "Success"];

export const runsOf = (application: string): ApplicationRun[] => {
  const at = APPLICATIONS.findIndex(({ value }) => value === application);
  const label = APPLICATIONS[at]?.label;
  if (label === undefined) return [];
  return SUITES.map((suite, index) => ({
    id: String(123456 + at * 100 + index),
    application,
    name: `${label} ${suite}`,
    status: STATUSES[(at + index) % STATUSES.length] ?? "Success",
    started: `2026-12-${String(20 - index).padStart(2, "0")} 09:00`,
  }));
};
