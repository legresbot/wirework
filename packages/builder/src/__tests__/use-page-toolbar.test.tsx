/**
 * The toolbar: "add a role" (what name is a role name, and what is refused with a reason), and WHO THE PAGE IS
 * CUSTOMIZED FOR — one choice in place of the overlay switch and the role (doc/ADR/0026-customization-ux.md).
 */
import { renderHook } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { audienceOf, roleNameProblem } from "../index";
import { usePageToolbar, type PageToolbarInput } from "../use-page-toolbar";
import type { EditTarget } from "../page-edits";
import type { LayoutLevel } from "../page-levels";

describe("roleNameProblem", () => {
  const known = ["app-user", "admin"];

  it("accepts a kebab-case name the application does not grant yet", () => {
    expect(roleNameProblem("reviewer", known)).toBeUndefined();
    expect(roleNameProblem("ops/on-call", known)).toBeUndefined();
  });

  it("refuses an empty name, a name that is not kebab-case, and a role already there — each with its reason", () => {
    expect(roleNameProblem("", known)).toBe("type a role name");
    expect(roleNameProblem("App User", known)).toMatch(/kebab-case/);
    expect(roleNameProblem("Admin", known)).toMatch(/kebab-case/);
    expect(roleNameProblem("admin", known)).toBe('the role "admin" is already there');
  });
});

describe("audienceOf", () => {
  it("names the edit target as the person chooses it", () => {
    expect(audienceOf("user")).toBe("me");
    expect(audienceOf("base")).toBe("everyone");
    expect(audienceOf({ role: "admin" })).toBe("role:admin");
  });
});

describe("usePageToolbar — whom Save reaches", () => {
  const reached = (more: Partial<PageToolbarInput>) => {
    const { result } = renderHook(() =>
      usePageToolbar({
        page: "demo",
        engines: ["list"],
        engine: "list",
        engineLock: "configured",
        onSelectEngine: vi.fn(),
        pendingChanges: 0,
        onEdit: vi.fn(),
        onSave: vi.fn(),
        onCancel: vi.fn(),
        editing: true,
        editLock: undefined,
        overlay: false,
        overlayLock: undefined,
        onToggleOverlay: vi.fn(),
        target: "base",
        ...more,
      }),
    );
    const { reachesEveryone, alsoRoles, alsoPages } = result.current;
    return { reachesEveryone, alsoRoles, alsoPages };
  };

  it("is nobody else where the host says nothing", () => {
    expect(reached({})).toEqual({ reachesEveryone: false, alsoRoles: [], alsoPages: [] });
  });

  it("is what the edit says of it, whichever way the host tells that everyone is among them", () => {
    const reach = { everyone: true, roles: ["admin"], pages: ["runs"] };
    expect(reached({ reach })).toEqual({ reachesEveryone: true, alsoRoles: ["admin"], alsoPages: ["runs"] });
    expect(reached({ reachesEveryone: true }).reachesEveryone).toBe(true);
    expect(reached({ reachesEveryone: false, reach }).reachesEveryone).toBe(true);
  });
});

/** The levels down to a tab inside a card, as the edit session tells them. */
const levels: readonly LayoutLevel[] = [
  { at: undefined },
  {
    at: "card-1",
    cell: {
      key: "card-1",
      widget: "card",
      model: "widgets.card-1",
      problem: { kind: "unknown-widget", widget: "card" },
    },
  },
  { at: "card-1/tabs-1/tabs.0.content", part: { number: 1, label: "Runs" } },
];

describe("usePageToolbar — where one is", () => {
  const toolbar = (more: Partial<PageToolbarInput>) =>
    renderHook(() =>
      usePageToolbar({
        page: "demo",
        engines: [],
        engine: "list",
        engineLock: "configured",
        onSelectEngine: vi.fn(),
        editing: true,
        pendingChanges: 1,
        editLock: undefined,
        onEdit: vi.fn(),
        onSave: vi.fn(),
        onCancel: vi.fn(),
        overlay: true,
        overlayLock: undefined,
        onToggleOverlay: vi.fn(),
        target: "user",
        ...more,
      }),
    ).result.current;
  const at = "card-1/tabs-1/tabs.0.content";
  const place = { levels, changedIn: [], lost: 0, gone: undefined, everyVersion: undefined };

  it("names the steps by id for a host that says no more, and is asked to save on the way", () => {
    const { crumbs, keepsEdit, changedIn } = toolbar({ at });
    expect(crumbs).toEqual([
      { label: "demo", at: undefined },
      { label: "card-1", at: "card-1" },
      { label: "tabs-1 · tabs.0.content", at },
    ]);
    expect(keepsEdit).toBe(false);
    expect(changedIn).toEqual([]);
  });

  it("names them as the host does, each told by its widget and its tab; an id stands where it says nothing", () => {
    const titleOf = (level: LayoutLevel) => (level.at === undefined ? "The page" : level.part?.label);
    const { crumbs, keepsEdit } = toolbar({ at, place, titleOf });
    expect(crumbs.map(({ label }) => label)).toEqual(["The page", "card-1", "Runs"]);
    expect(keepsEdit).toBe(true);
  });

  it("names the layouts with changes only where one of them is not the shown one", () => {
    const [page = { at: undefined }, card = { at: "card-1" }] = levels;
    const here = toolbar({ at: "card-1", place: { ...place, changedIn: [card] } });
    expect(here.changedIn).toEqual([]);
    const both = toolbar({ at: "card-1", place: { ...place, changedIn: [page, card] } });
    expect(both.changedIn.map(({ label }) => label)).toEqual(["demo", "card-1"]);
    const above = toolbar({ place: { ...place, changedIn: [card] } });
    expect(above.changedIn.map(({ label }) => label)).toEqual(["card-1"]);
  });

  it("says that what is edited is every version's: as the edit says it, and inside a widget for a host that tells no place", () => {
    const why = (more: Partial<PageToolbarInput>) => toolbar({ target: "base", ...more }).everyVersion;
    expect(why({ place: { ...place, everyVersion: "taken" } })).toBe("taken");
    expect(why({ at, place })).toBeUndefined();
    expect([why({ at }), why({})]).toEqual(["here", undefined]);
    expect([why({ at, editing: false }), why({ at, target: "user" })]).toEqual([undefined, undefined]);
  });
});

describe("usePageToolbar — the audience", () => {
  const toolbar = (target: EditTarget, more: Partial<PageToolbarInput> = {}) => {
    const onToggleOverlay = vi.fn();
    const onSelectRole = vi.fn();
    const { result } = renderHook(() =>
      usePageToolbar({
        page: "demo",
        engines: [],
        engine: "list",
        engineLock: "configured",
        onSelectEngine: vi.fn(),
        editing: false,
        pendingChanges: 0,
        editLock: undefined,
        onEdit: vi.fn(),
        onSave: vi.fn(),
        onCancel: vi.fn(),
        overlay: target === "user",
        overlayLock: undefined,
        onToggleOverlay,
        target,
        knownRoles: ["qa", "admin"],
        onSelectRole,
        ...more,
      }),
    );
    return { audience: result.current.audience, onToggleOverlay, onSelectRole };
  };

  it("offers me, everyone and every role the host lists, the target chosen", () => {
    const { audience } = toolbar({ role: "admin" });
    expect(audience.value).toBe("role:admin");
    expect(audience.options.map((option) => option.value)).toEqual(["me", "everyone", "role:qa", "role:admin"]);
  });

  it("turns the overlay on for me, off with no role for everyone, and chooses the role for a role", () => {
    const me = toolbar("base");
    me.audience.choose("me");
    expect(me.onToggleOverlay).toHaveBeenCalledWith(true);
    expect(me.onSelectRole).not.toHaveBeenCalled();

    const everyone = toolbar({ role: "admin" });
    everyone.audience.choose("everyone");
    expect(everyone.onSelectRole).toHaveBeenCalledWith(undefined);
    expect(everyone.onToggleOverlay).toHaveBeenCalledWith(false);

    const role = toolbar("user");
    role.audience.choose("role:qa");
    expect(role.onSelectRole).toHaveBeenCalledWith("qa");
    expect(role.onToggleOverlay).not.toHaveBeenCalled();
  });

  it("keeps me out of reach while the overlay is locked, saying why — and a choice of it does nothing", () => {
    const { audience, onToggleOverlay } = toolbar("base", { overlayLock: "no-widgets" });
    expect(audience.options[0]).toEqual({ value: "me", kind: "me", lock: "no-widgets" });
    audience.choose("me");
    expect(onToggleOverlay).not.toHaveBeenCalled();
  });

  it("offers the role edited for even when the host no longer lists it — the list shows what is chosen", () => {
    const { audience } = toolbar({ role: "reviewer" });
    expect(audience.options.map((option) => option.value)).toEqual([
      "me",
      "everyone",
      "role:qa",
      "role:admin",
      "role:reviewer",
    ]);
  });

  it("offers no role when the host takes no role choice", () => {
    const { audience } = toolbar("user", { onSelectRole: undefined });
    expect(audience.options.map((option) => option.value)).toEqual(["me", "everyone"]);
  });
});
