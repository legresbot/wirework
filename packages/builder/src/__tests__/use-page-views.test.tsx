/**
 * usePageViews — the list of a page's views and what a user does with them:
 * choosing one (no permission needed, overlay on), Save as / Import where
 * the edit target says, Rename and Delete of their own only, Share as a
 * file; every refusal a code on the panel, every write through `commit`.
 */
import { act, renderHook } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { createMigrations, defineMigration, renameWidget } from "@wirework/engine";
import type { EditLock } from "../locks";
import type { Commit, EditableTrees } from "../use-commit";
import { personalDocumentLock, type EditTarget } from "../page-edits";
import { exportPageView, pageViewFile, type ViewFileDoor } from "../page-views";
import { usePageViews } from "../use-page-views";
import {
  box,
  cell,
  counter,
  enginesWith,
  listEngine,
  registryWith,
  treesWithBoxedCounter,
  treesWithCounter,
} from "./fixtures";

interface Props {
  editLock: EditLock | undefined;
  target: EditTarget;
  roles?: readonly string[] | undefined;
  shown: string | undefined;
  trees: EditableTrees;
  chooseForRole?: (name: string) => void;
  door?: ViewFileDoor | undefined;
}

const compact = { engine: "list", cells: [] };

/** The page "demo": the counter's default, a prebuilt "compact", and the user's "mine", shown. */
const treesWithViews = (): EditableTrees => {
  const trees = treesWithCounter();
  trees.viewModels.pages["demo"] = { ...trees.viewModels.pages["demo"], compact };
  trees.userViewModels = { pages: { demo: { view: "mine", templates: { mine: compact } } } };
  return trees;
};

function setup(overrides: Partial<Props> = {}) {
  const commit = vi.fn<Commit>();
  const cancelEditing = vi.fn();
  const initialProps: Props = {
    editLock: undefined,
    target: "user",
    shown: "mine",
    trees: treesWithViews(),
    ...overrides,
  };
  const registry = registryWith(counter, box);
  const layoutEngines = enginesWith(listEngine);
  const hook = renderHook(
    (props: Props) => usePageViews({ commit, registry, layoutEngines, page: "demo", cancelEditing, ...props }),
    { initialProps },
  );
  return { commit, cancelEditing, initialProps, ...hook };
}

const committedUser = (commit: ReturnType<typeof vi.fn<Commit>>) => {
  const change = commit.mock.calls[0]?.[0];
  return change && "userViewModels" in change ? change.userViewModels.pages?.["demo"] : undefined;
};

describe("usePageViews — the list", () => {
  it("lists prebuilt views and the user's own, and knows which is shown", () => {
    const { result } = setup();
    expect(result.current.views).toEqual([
      { name: "default", kind: "base" },
      { name: "compact", kind: "base" },
      { name: "mine", kind: "user" },
    ]);
    expect(result.current.shown).toEqual({ name: "mine", kind: "user" });
    expect(result.current.viewsLock).toBeUndefined();
    expect(result.current.canRename).toBe(true);
    expect(result.current.canShare).toBe(true);
  });

  it("locks the choice while the overlay is off, and when the page has no views", () => {
    expect(setup({ target: "base" }).result.current.viewsLock).toBe("overlay-off");
    const trees = treesWithCounter();
    trees.viewModels.pages = {};
    expect(setup({ trees, shown: undefined }).result.current.viewsLock).toBe("no-page");
  });

  it("regression: an open edit that makes a version not kept yet is of the view it began with", () => {
    // The session's first change made "my-own"; the page as it is stored has no such view.
    const trees = treesWithViews();
    trees.userViewModels = {};
    const { result } = setup({ trees, shown: "my-own" });
    expect(result.current.shown).toEqual({ name: "default", kind: "base" });
    expect(result.current.canRename).toBe(false);
  });

  it("chooses a view without any permission, ending an open session", () => {
    const { result, commit, cancelEditing } = setup({ editLock: "permission", shown: "compact" });
    expect(result.current.canManage).toBe(false);
    act(() => result.current.select("compact"));
    expect(cancelEditing).toHaveBeenCalledTimes(1);
    expect(committedUser(commit)).toMatchObject({ view: "compact" });
  });

  it("regression: offers, copies, shares and keeps nothing of a personal document the page refuses", () => {
    const trees = treesWithViews();
    const own = trees.userViewModels.pages?.["demo"];
    trees.userViewModels = {
      pages: { demo: { ...own, cells: { "custom-1": { settings: { default: { on: {} } } } } } },
    };
    const { result, commit } = setup({ trees, shown: "default" });
    expect(result.current.views.map(({ name }) => name)).toEqual(["default", "compact"]);
    expect(result.current.editLock).toBe("refused-data");
    act(() => result.current.openSaveAs());
    expect(result.current.panel).toBeUndefined();
    act(() => result.current.openImport());
    expect(result.current.panel).toBeUndefined();
    act(() => result.current.select("compact"));
    expect(commit).not.toHaveBeenCalled();
    // The view on screen is the page's own: that one may be shared.
    act(() => result.current.openShare());
    expect(result.current.panel?.text).toContain('"name": "default"');
    // And a view that is only in the refused document is no view.
    expect(setup({ trees, shown: "mine" }).result.current.canShare).toBe(false);
  });

  it("reads the user's document in the application's data format, which the door gives", () => {
    const migrations = createMigrations();
    migrations.register(defineMigration({ owner: "app", to: 2, cell: renameWidget("old-counter", "counter") }));
    const trees = treesWithViews();
    trees.userViewModels = { ...trees.userViewModels, versions: { app: 2 } };
    const { result, commit } = setup({ trees, door: { migrations, registry: registryWith(counter) } });
    expect(result.current.editLock).toBeUndefined();
    expect(result.current.shown).toEqual({ name: "mine", kind: "user" });
    act(() => result.current.select("compact"));
    expect(committedUser(commit)).toMatchObject({ view: "compact" });
    // Without it nobody can say what the document means: it is kept, and locked.
    expect(setup({ trees }).result.current.editLock).toBe("newer-data");
  });

  it("chooses nothing while the overlay is off", () => {
    const { result, commit } = setup({ target: "base" });
    act(() => result.current.select("compact"));
    expect(commit).not.toHaveBeenCalled();
  });
});

describe("usePageViews — for a ROLE (doc/ADR/0012-roles.md)", () => {
  const admin = { engine: "list", cells: [] };
  /** The admin's own "admin" view, chosen by the admin; the user holds qa and admin. */
  const treesWithRole = (): EditableTrees => {
    const trees = treesWithViews();
    trees.viewModels.roles = { admin: { pages: { demo: { view: "admin", templates: { admin } } } } };
    return trees;
  };
  const committedRole = (commit: ReturnType<typeof vi.fn<Commit>>) => {
    const change = commit.mock.calls[0]?.[0];
    return change && "viewModels" in change ? change.viewModels.roles?.["admin"]?.pages?.["demo"] : undefined;
  };

  it("lists the held roles' templates as the role's, prebuilt for them — and the user never renames them", () => {
    const { result } = setup({ trees: treesWithRole(), roles: ["qa", "admin"], shown: "admin" });
    expect(result.current.views).toEqual([
      { name: "default", kind: "base" },
      { name: "compact", kind: "base" },
      { name: "admin", kind: "role", role: "admin" },
      { name: "mine", kind: "user" },
    ]);
    expect(result.current.shown).toEqual({ name: "admin", kind: "role", role: "admin" });
    expect(result.current.canRename).toBe(false);
    expect(result.current.canShare).toBe(true);
  });

  const forAdmin = () => ({ trees: treesWithRole(), target: { role: "admin" }, roles: ["admin"], shown: "admin" });

  it("looking at the page as the role writes nothing — its view is chosen in an edit", () => {
    const looking = setup(forAdmin());
    expect(looking.result.current.viewsLock).toBe("look-only");
    act(() => looking.result.current.select("compact"));
    expect(looking.commit).not.toHaveBeenCalled();
    expect(looking.cancelEditing).not.toHaveBeenCalled();

    const chooseForRole = vi.fn();
    const { result, commit } = setup({ ...forAdmin(), chooseForRole });
    expect(result.current.viewsLock).toBeUndefined();
    act(() => result.current.select("compact"));
    expect(chooseForRole).toHaveBeenCalledExactlyOnceWith("compact");
    expect(commit).not.toHaveBeenCalled();
  });

  it("offers a role's views to look at only while the page is locked", () => {
    const chooseForRole = vi.fn();
    const { result, commit } = setup({ ...forAdmin(), chooseForRole, editLock: "permission" });
    expect(result.current.viewsLock).toBe("look-only");
    act(() => result.current.select("compact"));
    expect(chooseForRole).not.toHaveBeenCalled();
    expect(commit).not.toHaveBeenCalled();
  });

  it("knows the view an open edit chose for the role from the one it has, and from a copy that is not kept yet", () => {
    const { result, rerender, initialProps } = setup(forAdmin());
    expect(result.current.chosen).toBe(false);
    rerender({ ...initialProps, shown: "default" });
    expect(result.current.shown).toEqual({ name: "default", kind: "base" });
    expect(result.current.chosen).toBe(true);
    // The chosen view's layout was changed: that is a new view of the role's, begun with it.
    rerender({ ...initialProps, shown: "admin-2" });
    expect(result.current.chosen).toBe(false);
    // One's own is chosen at once.
    expect(setup({ trees: treesWithRole(), shown: "compact" }).result.current.chosen).toBe(false);
  });

  it("names the roles that see another page than the shared one: a view of their own, or another chosen for them", () => {
    const trees = treesWithRole();
    const settings = { cells: { "counter-1": { settings: { default: { label: "Theirs" } } } } };
    trees.viewModels.roles = {
      ...trees.viewModels.roles,
      qa: { pages: { demo: settings } },
      sales: { pages: { demo: { view: "compact" } } },
      support: { pages: { other: { view: "compact" } } },
    };
    expect(setup({ trees, target: "base", shown: "default" }).result.current.rolesApart).toEqual(["admin", "sales"]);
    expect(setup({ target: "base", shown: "default" }).result.current.rolesApart).toEqual([]);
  });

  it("editing for the role: Save as makes the role's own, Rename and Delete work on it", () => {
    const { result, commit } = setup(forAdmin());
    expect(result.current.canRename).toBe(true);
    expect(result.current.done).toBeUndefined();
    act(() => result.current.openSaveAs());
    act(() => result.current.setName("wide"));
    act(() => result.current.submit());
    expect(committedRole(commit)).toEqual({ view: "wide", templates: { admin, wide: admin } });
    // What succeeded, to confirm it — once per success.
    expect(result.current.done).toEqual({ kind: "save-as", name: "wide", seq: 1 });

    commit.mockClear();
    act(() => result.current.remove());
    expect(committedRole(commit)).toEqual({ templates: {} });
    expect(result.current.done).toEqual({ kind: "delete", name: "admin", seq: 2 });
    // The user's overlay is never touched when editing for a role.
    const { userViewModels } = treesWithRole();
    expect(
      commit.mock.calls.every(
        ([change]) =>
          !("userViewModels" in change) || JSON.stringify(change.userViewModels) === JSON.stringify(userViewModels),
      ),
    ).toBe(true);
  });

  it("a prebuilt view shown for the role is not the role's to rename", () => {
    const { result } = setup({ trees: treesWithRole(), target: { role: "admin" }, roles: ["admin"], shown: "compact" });
    expect(result.current.canRename).toBe(false);
    expect(result.current.canRemove).toBe(false);
  });
});

describe("usePageViews — Save as", () => {
  it("copies the shown view under the typed name as the user's own, and shows it", () => {
    const { result, commit } = setup({ shown: "compact" });
    act(() => result.current.openSaveAs());
    expect(result.current.panel).toEqual({ kind: "save-as", name: "compact-copy", text: "" });
    act(() => result.current.setName("tight"));
    act(() => result.current.submit());
    expect(result.current.panel).toBeUndefined();
    expect(committedUser(commit)).toEqual({ view: "tight", templates: { mine: compact, tight: compact } });
  });

  it("makes a PREBUILT view when the target is the shared page", () => {
    const { result, commit } = setup({ target: "base", shown: "default" });
    act(() => result.current.openSaveAs());
    act(() => result.current.setName("team-wide"));
    act(() => result.current.submit());
    const change = commit.mock.calls[0]?.[0];
    expect(change && "viewModels" in change ? Object.keys(change.viewModels.pages["demo"] ?? {}) : []).toEqual([
      "default",
      "compact",
      "team-wide",
    ]);
  });

  it("refuses a name a view of either kind has, an empty one and a dotted one — and keeps the panel open", () => {
    const { result, commit } = setup();
    act(() => result.current.openSaveAs());
    act(() => result.current.setName("compact"));
    act(() => result.current.submit());
    expect(result.current.panel?.problem).toEqual({ kind: "name-taken", name: "compact" });
    act(() => result.current.setName(" "));
    expect(result.current.panel?.problem).toBeUndefined();
    act(() => result.current.submit());
    expect(result.current.panel?.problem).toEqual({ kind: "empty-name" });
    act(() => result.current.setName("v1.0"));
    act(() => result.current.submit());
    expect(result.current.panel?.problem).toEqual({ kind: "dotted-name" });
    expect(commit).not.toHaveBeenCalled();
  });

  it("does not open without the permission", () => {
    const { result } = setup({ editLock: "loading" });
    act(() => result.current.openSaveAs());
    expect(result.current.panel).toBeUndefined();
  });
});

describe("usePageViews — Rename and Delete", () => {
  it("renames the user's shown view", () => {
    const { result, commit } = setup();
    act(() => result.current.openRename());
    expect(result.current.panel).toMatchObject({ kind: "rename", name: "mine" });
    act(() => result.current.setName("kept"));
    act(() => result.current.submit());
    expect(committedUser(commit)).toEqual({ view: "kept", templates: { kept: compact } });
  });

  it("never renames or deletes a prebuilt view", () => {
    const { result, commit } = setup({ shown: "compact" });
    expect(result.current.canRename).toBe(false);
    expect(result.current.canRemove).toBe(false);
    act(() => result.current.openRename());
    expect(result.current.panel).toBeUndefined();
    act(() => result.current.remove());
    expect(commit).not.toHaveBeenCalled();
  });

  it("deletes the user's shown view, so the page goes back to its default", () => {
    const { result, commit, cancelEditing } = setup();
    act(() => result.current.remove());
    expect(cancelEditing).toHaveBeenCalledTimes(1);
    expect(committedUser(commit)).toEqual({ templates: {} });
  });
});

describe("usePageViews — the original page (doc/ADR/0026-customization-ux.md)", () => {
  const settings = { "custom-1": { settings: { default: { label: "Mine" } } } };
  const withOwn = (page: NonNullable<EditableTrees["userViewModels"]["pages"]>[string]): EditableTrees => ({
    ...treesWithViews(),
    userViewModels: { pages: { demo: page } },
  });

  it("is what somebody sees who changed nothing, and nothing is offered to give back", () => {
    const { result, commit } = setup({ shown: "default", trees: { ...treesWithViews(), userViewModels: {} } });
    expect(result.current.customized).toBeUndefined();
    act(() => result.current.backToOriginal());
    expect(commit).not.toHaveBeenCalled();
  });

  it("comes back whole: the version nobody named goes, the widgets' settings go, a named version stays", () => {
    const { result, commit, cancelEditing } = setup({
      shown: "my-own",
      trees: withOwn({
        view: "my-own",
        templates: { "my-own": compact, "my-own-2": compact, mine: compact },
        cells: settings,
        viewCells: { "my-own": settings, mine: settings },
      }),
    });
    expect(result.current.customized).toEqual({ settings: true, unnamed: ["my-own", "my-own-2"], named: ["mine"] });
    act(() => result.current.backToOriginal());
    expect(cancelEditing).toHaveBeenCalledTimes(1);
    expect(committedUser(commit)).toEqual({ templates: { mine: compact }, viewCells: { mine: settings } });
    expect(result.current.done).toMatchObject({ kind: "original" });
  });

  it("is not what somebody sees who only changed a widget: that comes back too", () => {
    const { result, commit } = setup({ shown: "default", trees: withOwn({ cells: settings }) });
    expect(result.current.customized).toEqual({ settings: true, unnamed: [], named: [] });
    act(() => result.current.backToOriginal());
    expect(committedUser(commit)).toEqual({});
  });

  it("is the user's own to go back to: not a role's, not everyone's, and not without the permission", () => {
    const trees = withOwn({ view: "mine", templates: { mine: compact } });
    expect(setup({ target: "base", trees }).result.current.customized).toBeUndefined();
    expect(setup({ target: { role: "qa" }, trees }).result.current.customized).toBeUndefined();
    const locked = setup({ editLock: "permission", trees });
    expect(locked.result.current.canGoBack).toBe(false);
    act(() => locked.result.current.backToOriginal());
    expect(locked.commit).not.toHaveBeenCalled();
  });

  describe("of a personal document the page refuses (doc/ADR/0019-security.md)", () => {
    const wired = { "custom-1": { settings: { default: { on: {} } } } };
    const other = { view: "mine", templates: { mine: compact } };
    const refused = (overrides: object = {}): EditableTrees => ({
      ...treesWithViews(),
      userViewModels: {
        pages: { demo: { view: "mine", templates: { mine: compact }, cells: wired }, other },
        ...overrides,
      },
    });

    it.each([undefined, "refused-data"] as const)(
      "is the way out: all that is stored for this page goes, named views too, and nothing else (host: %s)",
      (editLock) => {
        const { result, commit } = setup({ shown: "default", trees: refused(), editLock });
        expect(result.current).toMatchObject({ editLock: "refused-data", viewsLock: "look-only", canManage: false });
        expect(result.current.canGoBack).toBe(true);
        expect(result.current.customized).toEqual({
          settings: false,
          unnamed: [],
          named: [],
          refused: { pages: ["demo"], here: true },
        });
        let outcome;
        act(() => {
          outcome = result.current.backToOriginal();
        });
        expect(outcome).toBe("committed");
        // The person's tree alone, without a word of this page.
        expect(commit.mock.calls).toEqual([[{ userViewModels: { pages: { other } } }]]);
        expect(result.current.done).toMatchObject({ kind: "original" });
      },
    );

    it.each([
      ["another page's part is", { demo: other, orders: { cells: wired } }, ["orders"], false, { demo: other }],
      ["the application has the page no more", { gone: { cells: wired } }, ["gone"], false, {}],
      [
        "two pages are",
        { orders: { cells: wired }, demo: { cells: wired }, other },
        ["orders", "demo"],
        true,
        { other },
      ],
    ])(
      "regression: leads out from every page, once and at once, when %s refused — and what is good stays",
      (_what, stored, pages, here, left) => {
        const { result, commit } = setup({ shown: "default", trees: refused({ pages: stored }) });
        expect(result.current).toMatchObject({ editLock: "refused-data", canGoBack: true });
        expect(result.current.customized?.refused).toEqual({ pages, here });
        act(() => void result.current.backToOriginal());
        expect(commit.mock.calls).toEqual([[{ userViewModels: { pages: left } }]]);
        // What is left is read again: nothing is locked by it, so it is true that it is done — and what was.
        expect(personalDocumentLock({ pages: left })).toBeUndefined();
        expect(result.current.done).toMatchObject({ kind: here ? "original" : "released" });
      },
    );

    it("is not theirs to take without the permission, nor before it is known", () => {
      for (const editLock of ["permission", "loading"] as const) {
        const { result, commit } = setup({ shown: "default", trees: refused(), editLock });
        expect(result.current.canGoBack).toBe(false);
        let outcome;
        act(() => {
          outcome = result.current.backToOriginal();
        });
        expect(outcome).toBe("refused");
        expect(commit).not.toHaveBeenCalled();
      }
    });

    it.each<[string, EditableTrees, EditLock]>([
      ["a newer version saved it", refused({ versions: { wirework: 99 } }), "newer-data"],
      ["the fault is no page's", refused({ surprise: 1 }), "refused-data"],
    ])("is not offered where it leads nowhere: %s", (_why, trees, lock) => {
      const { result, commit } = setup({ shown: "default", trees });
      expect(result.current).toMatchObject({ editLock: lock, canGoBack: false });
      expect(result.current.customized).toBeUndefined();
      act(() => void result.current.backToOriginal());
      expect(commit).not.toHaveBeenCalled();
    });

    it("is nobody's concern who changes the page for others: their views are offered, and the document stays", () => {
      const chooseForRole = vi.fn();
      const target = { role: "qa" };
      const { result } = setup({ target, roles: ["qa"], shown: "default", trees: refused(), chooseForRole });
      expect(result.current).toMatchObject({ editLock: undefined, viewsLock: undefined, customized: undefined });
      const { result: everyones, commit } = setup({ target: "base", shown: "default", trees: refused() });
      act(() => everyones.current.openSaveAs());
      act(() => everyones.current.setName("team-wide"));
      act(() => everyones.current.submit());
      expect(Object.keys(commit.mock.calls[0]?.[0] ?? {})).toEqual(["viewModels"]);
    });
  });

  it("regression: nobody names a version as an edit does — Back to the original would take it for an unnamed one", () => {
    const { result, commit } = setup({ shown: "compact" });
    act(() => result.current.openSaveAs());
    act(() => result.current.setName("my-own"));
    act(() => result.current.submit());
    expect(result.current.panel?.problem).toEqual({ kind: "reserved-name", name: "my-own" });

    act(() => result.current.openImport());
    act(() => result.current.setText(exportPageView(pageViewFile("demo", "from Bob", compact))));
    act(() => result.current.setName("my-own-3"));
    act(() => result.current.submit());
    expect(result.current.panel?.problem).toEqual({ kind: "reserved-name", name: "my-own-3" });
    expect(commit).not.toHaveBeenCalled();
    act(() => result.current.setName("from Ann"));
    act(() => result.current.submit());
    expect(committedUser(commit)?.view).toBe("from Ann");
  });

  it("gives no view a name the UI says for one that nobody named — typed or in a file, whoever the view is for", () => {
    const isTitle = (name: string) => name === "Original page";
    for (const target of ["user", "base", { role: "qa" }] as const) {
      const { result, commit } = setup({ target, shown: "compact" });
      act(() => result.current.openSaveAs());
      act(() => result.current.setName("  Original page "));
      act(() => result.current.submitUnless(isTitle));
      expect(result.current.panel?.problem).toEqual({ kind: "reserved-name", name: "Original page" });

      act(() => result.current.openImport());
      act(() => result.current.setText(exportPageView(pageViewFile("demo", "Original page", compact))));
      act(() => result.current.submitUnless(isTitle));
      expect(result.current.panel?.problem).toEqual({ kind: "reserved-name", name: "Original page" });
      expect(commit).not.toHaveBeenCalled();
    }
    const { result, commit } = setup();
    act(() => result.current.openRename());
    act(() => result.current.setName("Original page"));
    act(() => result.current.submitUnless(isTitle));
    expect(result.current.panel?.problem).toEqual({ kind: "reserved-name", name: "Original page" });
    act(() => result.current.setName("Original"));
    act(() => result.current.submitUnless(isTitle));
    expect(committedUser(commit)?.view).toBe("Original");
  });

  it("gives a version without a name its first one: the field is empty, and the edit's name is refused", () => {
    const { result, commit } = setup({
      shown: "my-own",
      trees: withOwn({ view: "my-own", templates: { "my-own": compact } }),
    });
    act(() => result.current.openRename());
    expect(result.current.panel).toEqual({ kind: "rename", name: "", text: "" });
    act(() => result.current.setName("my-own-2"));
    act(() => result.current.submit());
    expect(result.current.panel?.problem).toEqual({ kind: "reserved-name", name: "my-own-2" });
    act(() => result.current.setName("Monday"));
    act(() => result.current.submit());
    expect(committedUser(commit)).toEqual({ view: "Monday", templates: { Monday: compact } });
  });
});

describe("usePageViews — a write that is refused", () => {
  type Views = ReturnType<typeof setup>["result"]["current"];
  const named = (views: Views) => views.setName("other");

  it.each<[string, (views: Views) => void, (views: Views) => void]>([
    ["Save as", (views) => views.openSaveAs(), named],
    ["Rename", (views) => views.openRename(), named],
    [
      "Import",
      (views) => views.openImport(),
      (views) => views.setText(exportPageView(pageViewFile("demo", "x", compact))),
    ],
  ])("regression: %s says so on the panel, and the open edit is not lost", (_what, open, fill) => {
    const { result, commit, cancelEditing } = setup();
    commit.mockReturnValue(false);
    act(() => open(result.current));
    act(() => fill(result.current));
    act(() => result.current.submit());
    expect(commit).toHaveBeenCalledTimes(1);
    expect(result.current.panel?.problem).toEqual({ kind: "refused" });
    expect(result.current.done).toBeUndefined();
    expect(cancelEditing).not.toHaveBeenCalled();
  });

  it.each<[string, (views: Views) => unknown]>([
    ["Delete", (views) => views.remove()],
    ["Back to the original", (views) => views.backToOriginal()],
    ["another view chosen", (views) => views.select("compact")],
  ])("regression: %s answers it, and the open edit is not lost", (_what, act_) => {
    const { result, commit, cancelEditing } = setup();
    commit.mockReturnValue(false);
    let outcome;
    act(() => {
      outcome = act_(result.current);
    });
    expect(outcome).toBe("refused");
    expect(result.current.done).toBeUndefined();
    expect(cancelEditing).not.toHaveBeenCalled();
  });

  it("answers the same to Delete and Back to the original when the permission went while their question stood", () => {
    const { result, commit } = setup({ editLock: "permission" });
    expect([result.current.remove(), result.current.backToOriginal()]).toEqual(["refused", "refused"]);
    expect(commit).not.toHaveBeenCalled();
  });
});

describe("usePageViews — Share and Import", () => {
  it("shares the shown view as a file, whatever its kind", () => {
    const { result } = setup({ shown: "compact" });
    act(() => result.current.openShare());
    expect(result.current.panel?.kind).toBe("share");
    expect(JSON.parse(result.current.panel?.text ?? "")).toEqual({
      kind: "wirework-page-view",
      version: 1,
      page: "demo",
      name: "compact",
      template: compact,
    });
    act(() => result.current.submit());
    expect(result.current.panel).toBeUndefined();
  });

  it("imports a file as a new view under the file's name, or the typed one", () => {
    const { result, commit } = setup({ shown: "compact" });
    act(() => result.current.openShare());
    const text = result.current.panel?.text ?? "";
    act(() => result.current.openImport());
    act(() => result.current.setText(text));
    act(() => result.current.submit());
    expect(result.current.panel?.problem).toEqual({ kind: "name-taken", name: "compact" });
    act(() => result.current.setName("pasted"));
    act(() => result.current.submit());
    expect(result.current.panel).toBeUndefined();
    expect(committedUser(commit)).toEqual({ view: "pasted", templates: { mine: compact, pasted: compact } });
  });

  it.each<[string, Partial<Props>, readonly string[], string]>([
    ["is one more of mine that nobody named", { target: "user" }, ["my-own"], "my-own-2"],
    ["is my own when I have none", { target: "user" }, [], "my-own"],
    ["is the role's", { target: { role: "qa" }, roles: ["qa"] }, [], "qa"],
    ["is one of the team's", { target: "base" }, [], "shared-view"],
  ])("regression: a version nobody named, shared, is imported as it is: it %s", (_what, whose, mine, name) => {
    const trees = treesWithViews();
    const templates = Object.fromEntries(mine.map((view) => [view, compact]));
    trees.userViewModels = { pages: { demo: { templates } } };
    const { result, commit } = setup({ ...whose, trees, shown: "default" });
    act(() => result.current.openImport());
    act(() => result.current.setText(exportPageView(pageViewFile("demo", "my-own", compact))));
    act(() => result.current.submit());
    expect(result.current.panel).toBeUndefined();
    expect(result.current.done).toMatchObject({ kind: "import", name });
    // The view that was there keeps its place, and its layout.
    if (whose.target === "user") {
      expect(committedUser(commit)).toEqual({ view: name, templates: { ...templates, [name]: compact } });
    }
  });

  it("regression: a colleague's “My version” is held to what I am given as any file is: their role's widget is no mine", () => {
    const trees = treesWithViews();
    const added = cell({ id: "added", model: "widgets.custom.custom-1" });
    const theirs = { engine: "list", cells: [cell(), added] };
    trees.viewModels.roles = { admin: { pages: { demo: { templates: { admin: theirs } } } } };
    trees.userViewModels = {};
    const importing = (template: { engine: string; cells: unknown[] }, roles: string[]) => {
      const hook = setup({ trees, roles, shown: "default" });
      act(() => hook.result.current.openImport());
      act(() => hook.result.current.setText(exportPageView(pageViewFile("demo", "my-own", template))));
      act(() => hook.result.current.submit());
      return hook;
    };
    const refused = importing(theirs, ["qa"]);
    expect(refused.result.current.panel?.problem).toEqual({ kind: "foreign-cell", cell: "added" });
    expect(refused.commit).not.toHaveBeenCalled();
    const taken = importing(theirs, ["qa", "admin"]);
    expect(committedUser(taken.commit)).toEqual({ view: "my-own", templates: { "my-own": theirs } });
    // Without it, it is one more of mine that nobody named.
    const plain = { engine: "list", cells: [cell()] };
    expect(committedUser(importing(plain, ["qa"]).commit)).toEqual({ view: "my-own", templates: { "my-own": plain } });
  });

  it("refuses a file that is not a view, one for another page, and one its engine rejects", () => {
    const { result, commit } = setup();
    act(() => result.current.openImport());
    act(() => result.current.setText("not json"));
    act(() => result.current.submit());
    expect(result.current.panel?.problem).toMatchObject({ kind: "not-a-view" });
    act(() =>
      result.current.setText(
        JSON.stringify({ kind: "wirework-page-view", version: 1, page: "other", name: "x", template: compact }),
      ),
    );
    act(() => result.current.submit());
    expect(result.current.panel?.problem).toEqual({ kind: "other-page", page: "other" });
    act(() =>
      result.current.setText(
        JSON.stringify({
          kind: "wirework-page-view",
          version: 1,
          page: "demo",
          name: "x",
          template: { engine: "nope" },
        }),
      ),
    );
    act(() => result.current.submit());
    expect(result.current.panel?.problem).toMatchObject({ kind: "invalid-template" });
    expect(commit).not.toHaveBeenCalled();
  });
});

describe("usePageViews — a shared view carries the layouts inside its containers (doc/ADR/0006-page-views.md)", () => {
  const inside = { engine: "list", cells: [] };
  const held = { "custom-2": { settings: { default: { content: inside } } } };
  /** The page with a box, and the user's "mine": the page's layout as it is, the box emptied — and a title of their own. */
  const treesWithBox = (): EditableTrees => {
    const trees = treesWithBoxedCounter();
    const boxed = trees.viewModels.pages["demo"]?.["default"];
    if (boxed === undefined) throw new Error("no page");
    trees.userViewModels = {
      pages: {
        demo: {
          view: "mine",
          templates: { mine: boxed },
          cells: { "custom-2": { settings: { default: { title: "Mine" } } } },
          viewCells: { mine: held },
        },
      },
    };
    return trees;
  };
  const shared = (result: { current: ReturnType<typeof usePageViews> }): string => {
    act(() => result.current.openShare());
    return result.current.panel?.text ?? "";
  };
  /** The file of "mine" with its `cells` replaced: what somebody else may have written into it. */
  const tampered = (cells: unknown): string => {
    const { result } = setup({ trees: treesWithBox() });
    return JSON.stringify({ ...(JSON.parse(shared(result)) as object), cells });
  };
  const importing = (text: string, overrides: Partial<Props> = {}) => {
    const hook = setup({ trees: treesWithBox(), ...overrides });
    act(() => hook.result.current.openImport());
    act(() => hook.result.current.setText(text));
    act(() => hook.result.current.setName("pasted"));
    act(() => hook.result.current.submit());
    return hook;
  };

  it("shares the layouts the view has inside its containers — and none of the user's settings", () => {
    const { result } = setup({ trees: treesWithBox() });
    const file = JSON.parse(shared(result)) as Record<string, unknown>;
    expect(file["cells"]).toEqual(held);
    expect(JSON.stringify(file)).not.toContain("Mine");
    // A view with nothing of its own inside its containers says nothing of them.
    const plain = setup({ trees: treesWithBox(), shown: "default" });
    expect(JSON.parse(shared(plain.result))).not.toHaveProperty("cells");
  });

  it("copies and shares them from a document in the application's own data format, which the door gives", () => {
    const migrations = createMigrations();
    migrations.register(defineMigration({ owner: "app", to: 2, cell: renameWidget("old-counter", "counter") }));
    const trees = treesWithBox();
    trees.userViewModels = { ...trees.userViewModels, versions: { app: 2 } };
    const template = trees.viewModels.pages["demo"]?.["default"];
    const { result, commit } = setup({ trees, door: { migrations, registry: registryWith(counter, box) } });
    expect(JSON.parse(shared(result))).toMatchObject({ name: "mine", versions: { app: 2 }, template, cells: held });
    act(() => result.current.openSaveAs());
    act(() => result.current.setName("copy"));
    act(() => result.current.submit());
    expect(committedUser(commit)).toMatchObject({
      view: "copy",
      templates: { copy: template },
      viewCells: { mine: held, copy: held },
    });
  });

  it("imports them with the view: the new view shows its containers as the shared one did", () => {
    const { result } = setup({ trees: treesWithBox() });
    const { commit, result: imported } = importing(shared(result));
    expect(imported.current.panel).toBeUndefined();
    expect(committedUser(commit)).toMatchObject({
      view: "pasted",
      templates: { pasted: { engine: "list" } },
      viewCells: { mine: held, pasted: held },
      // What the user set for every view is theirs, and untouched.
      cells: { "custom-2": { settings: { default: { title: "Mine" } } } },
    });
  });

  it("imports them for a role, into the role's own view", () => {
    const { result } = setup({ trees: treesWithBox() });
    const { commit } = importing(shared(result), { target: { role: "admin" }, roles: ["admin"], shown: "default" });
    const change = commit.mock.calls[0]?.[0];
    const role = change && "viewModels" in change ? change.viewModels.roles?.["admin"]?.pages?.["demo"] : undefined;
    expect(role).toMatchObject({ view: "pasted", viewCells: { pasted: held } });
  });

  it("refuses a file whose cells hold more than layouts: a widget template chosen, a setting, wiring", () => {
    const chosen = importing(tampered({ "custom-2": { view: "loud", ...held["custom-2"] } }));
    expect(chosen.result.current.panel?.problem).toEqual({ kind: "not-a-layout", detail: "custom-2: view" });
    const titled = importing(tampered({ "custom-2": { settings: { default: { content: inside, title: "Theirs" } } } }));
    expect(titled.result.current.panel?.problem).toEqual({
      kind: "not-a-layout",
      detail: "custom-2: settings.default.title",
    });
    const wired = importing(tampered({ "custom-2": { settings: { default: { inputs: { value: "app.user" } } } } }));
    expect(wired.result.current.panel?.problem).toMatchObject({ kind: "not-a-view" });
    for (const { commit } of [chosen, titled, wired]) expect(commit).not.toHaveBeenCalled();
  });

  it("refuses a layout inside a container that its engine does not accept", () => {
    const { result, commit } = importing(
      tampered({ "custom-2": { settings: { default: { content: { engine: "x" } } } } }),
    );
    expect(result.current.panel?.problem).toMatchObject({
      kind: "invalid-template",
      detail: expect.stringMatching(/^custom-2: content: unknown layout engine "x"/) as unknown,
    });
    expect(commit).not.toHaveBeenCalled();
  });

  it("regression: refuses a file that places a cell the page does not have there, and names it", () => {
    const file = (template: unknown, cells?: unknown) => {
      const { result } = setup({ trees: treesWithBox() });
      const { cells: _held, ...alone } = JSON.parse(shared(result)) as Record<string, unknown>;
      return JSON.stringify({ ...alone, template, ...(cells === undefined ? {} : { cells }) });
    };
    const boxed = cell({ id: "custom-2", widget: "box", model: "widgets.custom.custom-2" });
    // The counter stands inside the box: not on the page, and not as another widget.
    const outside = importing(file({ engine: "list", cells: [boxed, cell()] }));
    expect(outside.result.current.panel?.problem).toEqual({ kind: "foreign-cell", cell: "custom-1" });
    const content = { engine: "list", cells: [cell({ widget: "box" })] };
    const within = importing(
      file({ engine: "list", cells: [boxed] }, { "custom-2": { settings: { default: { content } } } }),
    );
    expect(within.result.current.panel?.problem).toEqual({ kind: "foreign-cell", cell: "custom-2/custom-1" });
    for (const { commit } of [outside, within]) expect(commit).not.toHaveBeenCalled();
  });

  it("holds a file to what those it is for are given: a role's own cell for the role, not for everyone else", () => {
    const trees = treesWithBox();
    const added = cell({ id: "added", model: "widgets.custom.custom-1" });
    const admins = { engine: "list", cells: [added] };
    trees.viewModels.roles = { admin: { pages: { demo: { templates: { admin: admins } } } } };
    const text = JSON.stringify({ kind: "wirework-page-view", version: 1, page: "demo", name: "x", template: admins });
    for (const [target, roles] of [
      ["user", ["qa"]],
      ["base", []],
      // For everyone the roles of the one who imports are nobody's.
      ["base", ["qa", "admin"]],
    ] as const) {
      const refused = importing(text, { trees, target, roles, shown: "default" });
      expect(refused.result.current.panel?.problem).toEqual({ kind: "foreign-cell", cell: "added" });
      expect(refused.commit).not.toHaveBeenCalled();
    }
    for (const target of ["user", { role: "admin" }] as const) {
      const taken = importing(text, { trees, target, roles: ["qa", "admin"], shown: "default" });
      expect(taken.result.current.panel).toBeUndefined();
      expect(taken.commit).toHaveBeenCalledTimes(1);
    }
  });

  it("reads the page for everyone without the roles of the one who imports: a container only a role has is none", () => {
    const trees = treesWithBox();
    const content = { engine: "list", cells: [cell({ id: "extra", widget: "box", model: "widgets.custom.custom-2" })] };
    trees.viewModels.roles = {
      admin: { pages: { demo: { cells: { "custom-2": { settings: { default: { content } } } } } } },
    };
    const text = tampered({ "custom-2/extra": { settings: { default: { content: inside } } } });
    const { result, commit } = importing(text, { trees, target: "base", roles: ["admin"], shown: "default" });
    expect(result.current.panel).toBeUndefined();
    expect(commit).toHaveBeenCalledTimes(1);
    // Nor with what they changed for themselves.
    const mine = treesWithBox();
    mine.userViewModels = { pages: { demo: { cells: { "custom-2": { settings: { default: { content } } } } } } };
    const forAll = importing(text, { trees: mine, target: "base", shown: "default" });
    expect(forAll.result.current.panel).toBeUndefined();
    expect(forAll.commit).toHaveBeenCalledTimes(1);
  });

  it("imports in the application's own data format, too: a container in what the user put into another one is there", () => {
    const migrations = createMigrations();
    migrations.register(defineMigration({ owner: "app", to: 2, cell: renameWidget("old-counter", "counter") }));
    const content = { engine: "list", cells: [cell({ id: "extra", widget: "box", model: "widgets.custom.custom-2" })] };
    const trees = treesWithBox();
    const demo = trees.userViewModels.pages?.["demo"];
    const cells = { "custom-2": { settings: { default: { content } } } };
    trees.userViewModels = { versions: { app: 2 }, pages: { demo: { ...demo, cells } } };
    const given = { trees, door: { migrations, registry: registryWith(counter, box) } };
    const file = JSON.parse(shared(setup(given).result)) as Record<string, unknown>;
    const inner = { "custom-2/extra": { settings: { default: { content: inside } } } };
    const { commit } = importing(JSON.stringify({ ...file, cells: inner }), given);
    expect(committedUser(commit)).toMatchObject({ view: "pasted", viewCells: { mine: held, pasted: inner }, cells });
  });

  it("leaves out what names no container of the view, and imports the rest", () => {
    const { commit } = importing(tampered({ ...held, gone: { settings: { default: { content: inside } } } }));
    expect(committedUser(commit)?.viewCells?.["pasted"]).toEqual(held);
  });

  it("does not make a view for everyone out of a file with layouts inside containers — it says which, and why", () => {
    const { result } = setup({ trees: treesWithBox() });
    const text = shared(result);
    const everyone = importing(text, { target: "base", shown: "default" });
    expect(everyone.result.current.panel?.problem).toEqual({ kind: "inner-layouts", containers: ["custom-2"] });
    expect(everyone.commit).not.toHaveBeenCalled();
    // The same view without them is a prebuilt view like any other.
    const { cells: _inside, ...alone } = JSON.parse(text) as Record<string, unknown>;
    const plain = importing(JSON.stringify(alone), { target: "base", shown: "default" });
    expect(plain.result.current.panel).toBeUndefined();
    expect(plain.commit).toHaveBeenCalledTimes(1);
  });
});
