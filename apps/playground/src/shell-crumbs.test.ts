/** What the bar says at every address of the playground, through the widget's own reading of the line. */
import { describe, expect, it } from "vitest";
import { matchPath } from "react-router";
import { crumbsOf } from "@wirework/widget-contracts";
import { PAGE_ROUTES } from "./host/routes";
import { crumbsAt } from "./shell-crumbs";

const OPTIONS = [{ value: "billing", label: "Billing" }, { value: "shop" }];
const lineAt = (pathname: string) => {
  const { items, values } = crumbsAt(pathname);
  return crumbsOf(items, values, OPTIONS, "Select…");
};
const texts = (pathname: string) => lineAt(pathname).map((crumb) => crumb.text);

describe("crumbsAt", () => {
  it("says where one is on every page: a page nobody wrote a line for has its title", () => {
    for (const { path, title } of PAGE_ROUTES) {
      const line = texts(path.replace(/\/:\w+\?/g, "").replace(/:\w+/g, "1"));
      expect(line.length, path).toBeGreaterThan(0);
      if (line.length === 1) expect(line).toEqual([title]);
    }
  });

  it("names a run under the page its runs are listed on", () => {
    expect(texts("/demo/runs/123456")).toEqual(["Pagination", "Run 123456"]);
  });

  it("ends where the address ends", () => {
    expect(texts("/demo/applications")).toEqual(["Applications", "Select…"]);
    expect(texts("/demo/applications/billing/runs")).toEqual(["Applications", "Billing", "Runs"]);
    expect(texts("/demo/applications/billing/runs/123")).toEqual(["Applications", "Billing", "Runs", "Run 123"]);
  });

  it("shows a name as it is, not as the address writes it, and leads to the same address again", () => {
    const names = { "my%20app": "my app", "caf%C3%A9": "café", "100%25": "100%", "a%2Fb": "a/b" };
    for (const [written, name] of Object.entries(names)) {
      const runs = `/demo/applications/${written}/runs`;
      expect(texts(`${runs}/7`)).toEqual(["Applications", name, "Runs", "Run 7"]);
      expect(lineAt(`${runs}/7`).map((crumb) => crumb.href)).toContain(runs);
      expect(texts(`/demo/runs/${written}`)).toEqual(["Pagination", `Run ${name}`]);
    }
    // Typed by hand, and no proper encoding: taken as it is, and no page fails on it.
    expect(texts("/demo/runs/100%")).toEqual(["Pagination", "Run 100%"]);
  });

  it("names a crumb as the place it fills, so that a choice before it empties that place", () => {
    for (const { path } of PAGE_ROUTES) {
      for (const { key, label } of crumbsAt(path).items) {
        const places = [...label.matchAll(/\{(\w+)\}/g)].map(([, name]) => name);
        if (places.length > 0) expect(places, path).toContain(key);
      }
    }
  });

  it("leads only to pages there are, and an application to the same place of another one", () => {
    const shown = PAGE_ROUTES.flatMap(({ path }) => lineAt(path.replace(/:\w+\??/g, "1")));
    const addresses = shown.flatMap((crumb) => [
      ...(crumb.href === undefined ? [] : [crumb.href]),
      ...(crumb.choice?.options ?? []).map((option) => option.href ?? "an option that leads nowhere"),
    ]);
    expect(addresses).toContain("/demo/applications/shop/runs");
    for (const address of addresses) {
      expect(
        PAGE_ROUTES.some(({ path }) => matchPath(path, address) !== null),
        address,
      ).toBe(true);
    }
  });
});
