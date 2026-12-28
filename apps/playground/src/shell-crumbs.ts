/**
 * WHERE ONE IS, IN THE BAR: the crumbs of every page — pure, no React.
 *
 * A page that is not named here has one crumb, its title: somebody who adds a
 * page does nothing. A page with something above it, or with a choice, has its
 * line here, by the page's name, in the words of the breadcrumbs widget.
 */
import { matchPath } from "react-router";
import type { BreadcrumbItem, BreadcrumbValues } from "@wirework/widget-contracts";
import { PAGE_ROUTES, type PageRoute } from "./host/routes";

interface CrumbLine {
  items: BreadcrumbItem[];
  /** Where the page that is open has what its choice offers. */
  options?: string;
}

const LINES: Partial<Record<PageRoute["page"], CrumbLine>> = {
  // A run is reached from the runs of the first page.
  run: {
    items: [
      { key: "runs", label: "Pagination", href: "/demo/pagination" },
      { key: "runId", label: "Run {runId}" },
    ],
  },
  applications: {
    options: "applications.options",
    items: [
      { key: "applications", label: "Applications", href: "/demo/applications" },
      // The whole name opens the list. With an `href` too the name is a link, and an arrow beside it opens the list.
      { key: "application", label: "Application", choice: true, to: "/demo/applications/{application}/runs" },
      { key: "runs", label: "Runs", href: "/demo/applications/{application}/runs" },
      { key: "run", label: "Run {run}" },
    ],
  },
};

/** A part of an address as the word it stands for: a space, not `%20`. One that is no proper encoding is taken as it is. */
function decoded(part: string | undefined): string | undefined {
  if (part === undefined) return undefined;
  try {
    return decodeURIComponent(part);
  } catch {
    return part;
  }
}

/** The line of an address, and what the address fills its places with. */
export function crumbsAt(pathname: string): CrumbLine & { values: BreadcrumbValues } {
  for (const { page, path, title } of PAGE_ROUTES) {
    const match = matchPath(path, pathname);
    if (match === null) continue;
    // The router has the address as the browser wrote it; the widget shows a value, and writes it into an address itself.
    const values = Object.fromEntries(Object.entries(match.params).map(([name, part]) => [name, decoded(part)]));
    return { ...(LINES[page] ?? { items: [{ key: page, label: title }] }), values };
  }
  return { items: [], values: {} };
}
