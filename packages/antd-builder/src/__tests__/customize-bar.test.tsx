/**
 * The customize bar on live hooks (doc/ADR/0026-customization-ux.md): it says whose page is changed and who will see
 * it, offers Undo, Redo and the hidden widgets of the open edit, keeps the keyboard's place, says "Saved" only when
 * something was, and asks before a step that saves. A host that does not tell it of the session is promised nothing.
 */
import type { ReactNode } from "react";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { ConfigProvider } from "antd";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { getPath } from "@wirework/schema";
import { usePageToolbar, type EditTarget, type PageImportState } from "@wirework/builder";
import { createStore } from "@wirework/store";
import { CustomizeBar, type CustomizeBarProps } from "../customize-bar";
import { DEFAULT_CUSTOMIZE_TEXTS } from "../customize-texts";
import { useSaveGuard } from "../use-save-guard";
import { reactionFieldId, settingFieldId } from "../widget-form";
import { cellTitle, levelTitle } from "../widget-words";
import { Customized, twoCounters } from "./customized";
import { counter } from "./fixtures";
import { findQuestion } from "./in-dialog";

const press = (name: string | RegExp) => fireEvent.click(screen.getByRole("button", { name }));
const button = (name: string | RegExp) => screen.getByRole<HTMLButtonElement>("button", { name });
/** The answer to "Close without applying the changes?" that lets them go. */
const letGo = async () => fireEvent.click(within(await findQuestion()).getByRole("button", { name: "Close" }));
const cells = () => within(screen.getByTestId("shown-cells")).queryAllByRole("button");
const said = async (text: string) => {
  await waitFor(() => expect(screen.getByText(text)).toBeTruthy());
};

/** Without motions: jsdom never says that one has ended, and a question is gone only then. */
const unmoved = ({ children }: { children: ReactNode }) => (
  <ConfigProvider theme={{ token: { motion: false } }}>{children}</ConfigProvider>
);

/** The page with a version of one's own that is shown, "mine": the counter "Visits" alone. */
const withMine = () => {
  const visits = { id: "visits", widget: "counter", model: "widgets.visits", template: "default" };
  return twoCounters({
    pages: { demo: { view: "mine", templates: { mine: { engine: "list", cells: [visits] } } } },
  });
};

/** The dialogs are loaded when the first of them opens: once here, so that no test waits for the code. */
beforeAll(() => import("../customize-dialogs"));

describe("the page at rest", () => {
  it("says what the page is and whose page the one button changes — a word and no list, with one version", () => {
    render(<Customized />);
    expect(screen.getByTestId("page-views").textContent?.trim()).toBe("Showing Original page");
    expect(screen.queryByTestId("page-view-select")).toBeNull();
    expect(screen.queryByTestId("page-original")).toBeNull();
    expect(button(/Customize for me/).disabled).toBe(false);
  });

  it("begins an edit for somebody else from the arrow, at once", async () => {
    render(<Customized knownRoles={["qa"]} />);
    press("Customize for somebody else");
    const others = await screen.findAllByTestId("audience-option");
    expect(others.map((option) => option.dataset["audience"])).toEqual(["everyone", "role:qa"]);
    fireEvent.click(screen.getByText("Customize for the qa role"));
    const strip = screen.getByTestId("edit-banner");
    expect(strip.dataset["audience"]).toBe("role");
    expect(strip.textContent).toContain("You are changing this page for everybody with the qa role.");
    expect(strip.textContent).toContain("They see it once you save.");
  });

  it.each([
    ["everyone", /Customize for everyone/, "base"],
    ["the qa role", /Customize for the qa role/, { role: "qa" }],
  ] as const)(
    "regression: says of an edit for %s what reaches those who use another version, and what does not",
    (_whom, begin, target) => {
      render(<Customized target={target} />);
      press(begin);
      const strip = screen.getByTestId("edit-banner");
      // Their own, a role's above, another one they chose: its LAYOUT stays — what is set in a widget reaches them too.
      expect(strip.textContent).toContain(
        "They see it once you save. Other versions, such as people's own, keep their layout, but get new words and settings of widgets they have not set up themselves.",
      );
      expect(strip.textContent).not.toContain("Roles with a version of their own");
    },
  );

  it("regression: names the roles that keep a page of their own in an edit for everyone — and in that one only", () => {
    const trees = twoCounters();
    const own = { pages: { demo: { view: "own", templates: { own: { engine: "list", cells: [] } } } } };
    trees.viewModels.roles = { admin: own, sales: own };
    const { unmount } = render(<Customized trees={trees} target="base" />);
    press(/Customize for everyone/);
    expect(screen.getByTestId("edit-banner").textContent).toContain(
      " Roles with a version of their own: admin, sales.",
    );
    unmount();
    render(<Customized trees={trees} target={{ role: "qa" }} />);
    press(/Customize for the qa role/);
    expect(screen.getByTestId("edit-banner").textContent).not.toContain("Roles with a version of their own");
  });

  it("regression: my own version is locked with the reason behind the arrow, too, when a newer version saved it", async () => {
    render(<Customized target={{ role: "qa" }} ownEditLock="newer-data" />);
    press("Customize for somebody else");
    const [mine, everyone] = await screen.findAllByTestId("audience-option");
    expect(mine?.textContent).toContain("Customize for me");
    expect(mine?.textContent).toContain("Saved by a newer version of the application");
    expect(mine?.closest("[role=menuitem]")?.getAttribute("aria-disabled")).toBe("true");
    expect(everyone?.closest("[role=menuitem]")?.getAttribute("aria-disabled")).not.toBe("true");
    fireEvent.click(screen.getByText("Customize for me"));
    expect(screen.queryByTestId("edit-banner")).toBeNull();
    // The page can be SEEN as one's own all the same.
    press("Show my page");
    expect(screen.getByTestId("edit-target").dataset["audience"]).toBe("me");
  });

  it("locks the button with the reason in sight, and offers no arrow, without the permission", () => {
    render(<Customized editLock="permission" knownRoles={["qa"]} />);
    expect(button(/Customize for me/).disabled).toBe(true);
    expect(screen.getByTestId("edit-lock-reason").textContent).toContain("do not include editing pages");
    expect(screen.queryByTestId("edit-audience")).toBeNull();
  });
});

describe("the strip while the page is changed", () => {
  it("counts a press as one change, and Undo and Redo hand each other the keyboard when there is no more to do", () => {
    render(<Customized />);
    press(/Customize for me/);
    expect(document.activeElement).toBe(screen.getByTestId("edit-banner"));
    expect(screen.getByTestId("pending-changes").textContent).toBe("No changes yet.");
    expect([button(/Undo/).disabled, button(/Redo/).disabled]).toEqual([true, true]);

    press("Take off visits");
    expect(screen.getByTestId("pending-changes").textContent).toBe("1 change, not saved yet.");
    button(/Undo/).focus();
    press(/Undo/);
    expect(cells()).toHaveLength(2);
    expect(screen.getByTestId("pending-changes").textContent).toBe("No changes yet.");
    expect(document.activeElement).toBe(button(/Redo/));
    press(/Redo/);
    expect(cells()).toHaveLength(1);
    expect(document.activeElement).toBe(button(/Undo/));
  });

  it("lists what is hidden by the words it said on the page, and shows it again where it was", async () => {
    render(<Customized />);
    press(/Customize for me/);
    press("Take off visits");
    press(/Hidden \(1\)/);
    fireEvent.click(await screen.findByText("Visits"));
    expect(cells().map((cell) => cell.textContent)).toEqual(["Take off visits", "Take off orders"]);
    expect(button(/Hidden \(0\)/).disabled).toBe(true);
  });

  it("offers no hidden widgets on the shared page: there a widget is removed", () => {
    render(<Customized target="base" />);
    press(/Customize for everyone/);
    expect(screen.queryByTestId("page-hidden")).toBeNull();
    expect(button("Done").textContent).toBe("Done");
  });

  it("saves for whom it says, says so, and gives the keyboard back to the button that began it", async () => {
    const onCommit = vi.fn();
    render(<Customized onCommit={onCommit} />);
    press(/Customize for me/);
    press("Take off visits");
    expect(onCommit).not.toHaveBeenCalled();
    press("Save for me");
    expect(onCommit).toHaveBeenCalledTimes(1);
    await said("Saved. Only you see the page like this.");
    expect(document.activeElement).toBe(button(/Customize for me/));
    expect(screen.getByTestId("page-views").textContent).toContain("My version");
    expect(button(/Back to the original/).disabled).toBe(false);
  });

  it.each([
    ["user", /Customize for me/, "Save for me", "Saved. Only you see the page like this."],
    ["base", /Customize for everyone/, "Save for everyone", "Saved. This is now everyone's page."],
    [
      { role: "qa" },
      /Customize for the qa role/,
      "Save for the qa role",
      "Saved. This is now the page of the qa role.",
    ],
  ] as const)("names on Save, and after it, whose page it is: %j", async (target, customize, save, saved) => {
    render(<Customized target={target} knownRoles={["qa"]} />);
    press(customize);
    // Nothing to save yet: the button ends the edit, and says no more than that.
    expect(screen.getByTestId("page-save").textContent).toBe("Done");
    press("Take off visits");
    expect(screen.getByTestId("page-save").textContent).toBe(save);
    press(save);
    await said(saved);
  });

  it("regression: says that a role's edit is everyone's too once it changes what a widget reads — in the strip, on Save, after it", async () => {
    render(<Customized target={{ role: "qa" }} knownRoles={["qa"]} rewires />);
    press(/Customize for the qa role/);
    const strip = screen.getByTestId("edit-banner");
    press("Take off orders");
    expect(strip.textContent).not.toContain("changes for everyone");
    expect(screen.getByTestId("page-save").textContent).toBe("Save for the qa role");
    press("Rewire visits");
    expect(strip.textContent).toContain("You also changed what a widget reads or does: that changes for everyone.");
    press("Save for the qa role and everyone");
    await said("Saved for the qa role. What a widget reads or does is changed for everyone.");
  });

  it("regression: an edit stays for whom it was begun, also when somebody else is signed in meanwhile — strip, Save, message", async () => {
    const onCommit = vi.fn();
    const props = { onCommit, knownRoles: ["qa"] };
    const { rerender } = render(<Customized {...props} target={{ role: "qa" }} />);
    press(/Customize for the qa role/);
    press("Take off visits");
    rerender(<Customized {...props} target="user" />);
    const strip = screen.getByTestId("edit-banner");
    expect(strip.dataset["audience"]).toBe("role");
    expect(strip.textContent).toContain("You are changing this page for everybody with the qa role.");
    press("Save for the qa role");
    await said("Saved. This is now the page of the qa role.");
    expect(onCommit).toHaveBeenCalledExactlyOnceWith({
      viewModels: expect.objectContaining({ roles: { qa: expect.anything() } }),
    });
    // The edit is over: the page and its button are the person's who is signed in now.
    expect(button(/Customize for me/).disabled).toBe(false);
  });

  it("regression: locks Save with the reason in sight when the permission goes while the page is changed", () => {
    const { rerender } = render(<Customized />);
    press(/Customize for me/);
    rerender(<Customized editLock="permission" />);
    // Nothing waits: the button only ends the edit.
    expect(button("Done").disabled).toBe(false);
    rerender(<Customized />);
    press("Take off visits");
    rerender(<Customized editLock="permission" />);
    const save = button("Save for me");
    expect(save.disabled).toBe(true);
    const reason = screen.getByTestId("save-lock-reason");
    expect(reason.textContent).toContain("Your permissions do not include editing pages");
    expect(save.getAttribute("aria-describedby")).toBe(reason.id);
    expect(button("Discard").disabled).toBe(false);
  });

  it.each([
    ["refused", "Not saved: this page cannot be changed now."],
    ["unchanged", "Nothing to save: the page is as it was."],
  ] as const)("regression: never says “Saved” when nothing was: %s", async (answers, words) => {
    render(<Customized answers={answers} />);
    press(/Customize for me/);
    press("Take off visits");
    press("Save for me");
    await said(words);
    expect(screen.queryByText("Saved. Only you see the page like this.")).toBeNull();
  });

  it("regression: Rename waits for the changes of an open edit, and says why; Delete does not", async () => {
    render(<Customized trees={withMine()} />);
    press(/Customize for me/);
    press("Take off visits");
    press("More actions");
    expect((await screen.findByTestId("view-rename-reason")).textContent).toBe("Save or discard your changes first");
    expect(screen.queryByTestId("view-delete-reason")).toBeNull();
  });

  it("says which version is changed, or which one a new version begins with — where the page has several", async () => {
    const own = { pages: { demo: { templates: { mine: { engine: "list", cells: [] } } } } };
    render(<Customized trees={twoCounters(own)} />);
    press(/Customize for me/);
    expect(screen.getByTestId("edit-banner-note").textContent).toBe(
      " Starting from “Original page”. A changed layout becomes a new version.",
    );
    // Also once the first change made the version that is not kept yet.
    press("Take off visits");
    expect(screen.getByTestId("edit-banner-note").textContent).toContain("Starting from “Original page”");
  });

  it("regression: says what a role will see once another version is chosen for it — until its layout is changed, too", async () => {
    const trees = twoCounters();
    const { default: shared } = trees.viewModels.pages["demo"] ?? {};
    if (shared === undefined) throw new Error("The page has its view");
    trees.viewModels.roles = { qa: { pages: { demo: { view: "qa", templates: { qa: shared } } } } };
    render(<Customized trees={trees} target={{ role: "qa" }} />);
    fireEvent.mouseDown(screen.getByRole("combobox"));
    fireEvent.click(await screen.findByTitle("Original page"));
    expect(screen.getByTestId("pending-changes").textContent).toBe("1 change, not saved yet.");
    expect(screen.getByTestId("edit-banner-note").textContent).toBe(" The qa role will see “Original page”.");
    press("Take off visits");
    expect(screen.getByTestId("edit-banner-note").textContent).toBe(
      " Starting from “Original page”. A changed layout becomes a new version.",
    );
  });

  it("names the version of one's own that is changed", () => {
    const own = { pages: { demo: { view: "mine", templates: { mine: { engine: "list", cells: [] } } } } };
    render(<Customized trees={twoCounters(own)} />);
    press(/Customize for me/);
    expect(screen.getByTestId("edit-banner-note").textContent).toBe(" Version: mine");
  });

  it("promises nothing it was not told: without the session there is no Undo and no “Nothing is kept until you save”", () => {
    render(<Customized tellsSession={false} />);
    press(/Customize for me/);
    const strip = screen.getByTestId("edit-banner");
    expect(strip.textContent).not.toContain("Nothing is kept until you save");
    for (const id of ["page-undo", "page-redo", "page-hidden", "page-add-widget"]) {
      expect(screen.queryByTestId(id)).toBeNull();
    }
    expect(within(strip).getByRole("button", { name: "Discard" })).toBeTruthy();
  });

  it("regression: offers Add a widget while the host has a form for it: at the button, and under all of the strip", () => {
    const onAddWidget = vi.fn();
    render(<Customized target="base" bar={{ onAddWidget }} />);
    press(/Customize for everyone/);
    const opener = screen.getByTestId("page-add-widget");
    // In a narrow window the strip has more lines than the one its button is in.
    opener.getBoundingClientRect = () => new DOMRect(300, 20, 120, 32);
    screen.getByTestId("edit-banner").getBoundingClientRect = () => new DOMRect(0, 10, 680, 90);
    press(/Add a widget/);
    // No place: that is what the strip asks for.
    expect(onAddWidget.mock.calls).toEqual([[{ opener, beside: { left: 300, right: 420, top: 20, bottom: 100 } }]]);
  });
});

describe("the arrow beside Save", () => {
  const arrow = () => screen.queryByRole<HTMLButtonElement>("button", { name: "Other ways to save" });
  const saveAsNew = async () => {
    press("Other ways to save");
    fireEvent.click(await screen.findByTestId("save-as-new"));
  };

  it("keeps what was changed as a version of its own, and the one it began with keeps its layout", async () => {
    const onCommit = vi.fn();
    render(<Customized trees={withMine()} onCommit={onCommit} />);
    press(/Customize for me/);
    press("Take off visits");
    // Save is the one it was: its word, and what it does. The other way says what becomes of the version changed.
    expect(screen.getByTestId("page-save").textContent).toBe("Save for me");
    press("Other ways to save");
    const other = await screen.findByTestId("save-as-new");
    expect(other.textContent).toBe(
      "Save as a new version…You give it a name. “mine” keeps its layout. What you set in a widget changes in every version.",
    );
    fireEvent.click(other);
    const name = await screen.findByTestId("view-name");
    expect(onCommit).not.toHaveBeenCalled();
    fireEvent.change(name, { target: { value: "empty" } });
    fireEvent.click(screen.getByTestId("view-apply"));
    await said("Saved the version “empty”");
    expect(screen.queryByTestId("edit-banner")).toBeNull();
    expect(cells()).toHaveLength(0);
    const { templates } = getPath(onCommit.mock.calls[0]?.[0], "userViewModels.pages.demo") as {
      templates: Record<string, { cells: unknown[] }>;
    };
    expect([templates["mine"]?.cells.length, templates["empty"]?.cells.length]).toEqual([1, 0]);
  });

  it.each([
    ["everyone", "base", /Customize for everyone/, "Saved for: Everyone"],
    ["a role", { role: "qa" }, /Customize for the qa role/, "Saved for: Role: qa"],
  ] as const)("makes the new version for %s in an edit for them, and says so", async (_whom, target, begin, whose) => {
    render(<Customized target={target} />);
    press(begin);
    press("Take off visits");
    await saveAsNew();
    expect((await screen.findByTestId("view-audience")).textContent).toBe(whose);
  });

  const REASON = "What is inside a card is the same in every version for everyone. Use Save.";
  const WAYS = [
    ["Other ways to save", "save-as-new"],
    ["More actions", "view-save-as"],
  ] as const;

  it("makes no new version of what is inside a card for everyone, which is every version's, and says why — nor do the three dots", async () => {
    render(<Customized target="base" goUp={() => undefined} />);
    press(/Customize for everyone/);
    press("Take off visits");
    // Save is there for it, and so is the arrow: behind it stands the reason.
    expect(button("Save for everyone").disabled).toBe(false);
    for (const [behind, testId] of WAYS) {
      press(behind);
      const words = await screen.findByTestId(testId);
      expect(words.textContent).toBe(`Save as a new version…${REASON}`);
      expect(words.closest("[role=menuitem]")?.getAttribute("aria-disabled")).toBe("true");
      fireEvent.click(words);
      expect(screen.queryByTestId("view-name")).toBeNull();
      press(behind);
    }
  });

  it.each([
    ["a role", { role: "qa" }, /Customize for the qa role/],
    ["me", "user", /Customize for me/],
  ] as const)("makes a new version of what is inside a card for %s: the old one keeps its own", async (...given) => {
    const [, target, begin] = given;
    render(<Customized target={target} goUp={() => undefined} />);
    press(begin);
    press("Take off visits");
    for (const [behind, testId] of WAYS) {
      press(behind);
      fireEvent.click(await screen.findByTestId(testId));
      expect(screen.queryByText(REASON)).toBeNull();
      fireEvent.click(await screen.findByTestId("view-cancel"));
    }
  });

  it("is there from the start and locked with nothing to save, so no button comes with the first change", () => {
    render(<Customized />);
    expect(arrow()).toBeNull();
    press(/Customize for me/);
    expect(arrow()?.disabled).toBe(true);
    expect(button("Done").disabled).toBe(false);
    press("Take off visits");
    expect(arrow()?.disabled).toBe(false);
    press(/Undo/);
    expect(arrow()?.disabled).toBe(true);
  });

  it("is locked with Save, for the reason in sight, when the permission goes while the page is changed", () => {
    const { rerender } = render(<Customized />);
    press(/Customize for me/);
    press("Take off visits");
    rerender(<Customized editLock="permission" />);
    expect(button("Save for me").disabled).toBe(true);
    expect(arrow()?.disabled).toBe(true);
    expect(arrow()?.getAttribute("aria-describedby")).toBe(screen.getByTestId("save-lock-reason").id);
  });

  it("is not there for a host without versions: it has one way to save", () => {
    render(<Customized bar={{ views: undefined }} />);
    press(/Customize for me/);
    press("Take off visits");
    expect(button("Save for me").disabled).toBe(false);
    expect(arrow()).toBeNull();
  });

  it("leads to a form that is not finished first, as Save does", async () => {
    render(<Customized forms target="base" />);
    press(/Customize for everyone/);
    press("Edit visits");
    fireEvent.change(screen.getByTestId(settingFieldId("label")), { target: { value: "Guests" } });
    fireEvent.change(screen.getByTestId(reactionFieldId("changed", "set")), { target: { value: "" } });
    await saveAsNew();
    await waitFor(() => expect(document.activeElement).toBe(screen.getByTestId("widget-save-missing")));
    expect(screen.queryByTestId("view-name")).toBeNull();
  });
});

describe("saving under a name", () => {
  it("regression: Enter in the name is that press alone — it does not go on to the button that has the focus next", async () => {
    render(<Customized />);
    press(/Customize for me/);
    press("Take off visits");
    press("More actions");
    fireEvent.click(await screen.findByText("Save as a new version…"));
    const name = await screen.findByTestId<HTMLInputElement>("view-name");
    fireEvent.change(name, { target: { value: "mine" } });
    // What a browser asks: `false` when the page took the key, and nothing else happens with it.
    expect(fireEvent.keyDown(name, { key: "Enter", keyCode: 13 })).toBe(false);
    await said("Saved the version “mine”");
    expect(screen.queryByTestId("edit-banner")).toBeNull();
    expect(screen.getByTestId("page-views").dataset["shown"]).toBe("mine");
  });

  const openDialog = async (action: string) => {
    press("More actions");
    fireEvent.click(await screen.findByText(action));
    await screen.findByTestId("view-audience");
  };
  const texts = (...ids: string[]) => ids.map((id) => screen.queryByTestId(id)?.textContent);

  it.each([
    ["oneself", "user", ["Saved for: Only me", undefined], "Saved the version “other”"],
    [
      "everyone",
      "base",
      ["Saved for: Everyone", "It goes into everybody's list, where each person can choose it."],
      "Saved the version “other”. Everybody finds it in their list.",
    ],
    [
      "a role",
      { role: "qa" },
      ["Saved for: Role: qa", "Everybody with the qa role gets it at once, unless they use another version."],
      "Saved the version “other”. This is now the page of the qa role.",
    ],
  ] as const)("regression: says what follows for %s, before and after", async (_whom, target, before, after) => {
    render(<Customized target={target} />);
    await openDialog("Save as a new version…");
    expect(texts("view-audience", "view-follows")).toEqual(before);
    expect(screen.queryByTestId("view-also")).toBeNull();
    fireEvent.change(screen.getByTestId("view-name"), { target: { value: "other" } });
    fireEvent.click(screen.getByTestId("view-apply"));
    await said(after);
  });

  it.each([
    [
      "for everyone, that the page they have changes",
      "base",
      /Customize for everyone/,
      "What you changed in a widget also changes on the page everybody has now.",
      "Saved the version “other”. Everybody finds it in their list. What you changed in a widget is on everyone's page now.",
    ],
    [
      "for a role, that everyone's widget changes",
      { role: "qa" },
      /Customize for the qa role/,
      "You also changed what a widget reads or does: that changes for everyone.",
      "Saved the version “other”. This is now the page of the qa role. What a widget reads or does is changed for everyone.",
    ],
  ] as const)(
    "regression: says of a copy that takes a changed widget along, %s — before and after",
    async (_what, target, customize, before, after) => {
      render(<Customized target={target} rewires />);
      press(customize);
      press("Rewire visits");
      await openDialog("Save as a new version…");
      expect(screen.getByTestId("view-also").textContent).toBe(before);
      fireEvent.change(screen.getByTestId("view-name"), { target: { value: "other" } });
      fireEvent.click(screen.getByTestId("view-apply"));
      await said(after);
    },
  );

  it("regression: no version is given a name the bar says for another — in the words of the host", async () => {
    render(<Customized bar={{ texts: { labels: { originalView: "Ursprüngliche Seite" } } }} />);
    await openDialog("Save as a new version…");
    const name = screen.getByTestId("view-name");
    for (const taken of ["ursprüngliche Seite", "My version 2"]) {
      fireEvent.change(name, { target: { value: taken } });
      fireEvent.click(screen.getByTestId("view-apply"));
      expect(screen.getByTestId("view-problem").textContent).toContain(
        `The page uses the name “${taken}” itself. Give it another name`,
      );
    }
    fireEvent.change(name, { target: { value: "Original page" } });
    fireEvent.click(screen.getByTestId("view-apply"));
    await said("Saved the version “Original page”");
  });

  const layout = { engine: "list", cells: [] };
  /** The page with a version of one's own that is shown, by the name it is kept under. */
  const ownView = (view: string) => twoCounters({ pages: { demo: { view, templates: { [view]: layout } } } });
  const ofRole = () => {
    const trees = twoCounters();
    trees.viewModels.roles = { qa: { pages: { demo: { view: "qa", templates: { qa: layout } } } } };
    return trees;
  };
  /** Another language's words, the number first — with a dot, which a name may not have — or nowhere. */
  const numberFirst = { ownView: "Meine Fassung", ownViewNumbered: "{number}. Fassung", copyName: "Kopie von {name}" };
  const noNumber = { ownViewNumbered: "Another of mine" };

  it.each([
    ["the original page", twoCounters(), "user", {}, "Original page copy"],
    ["one's own that nobody named", ownView("my-own"), "user", {}, "My version copy"],
    ["the second of those", ownView("my-own-2"), "user", {}, "My version 2 copy"],
    ["a role's", ofRole(), { role: "qa" }, {}, "Page of the qa role copy"],
    ["a role's, for oneself", ofRole(), "user", {}, "Original page copy"],
    ["one with a name", ownView("mine"), "user", {}, "mine copy"],
    ["a copy", ownView("My version copy"), "user", {}, "My version copy copy"],
    [
      "one's own, the number first in the host's words",
      ownView("my-own-2"),
      "user",
      numberFirst,
      "Kopie von 2 Fassung",
    ],
    ["one's own, no number in them", ownView("my-own-2"), "user", noNumber, "Another of mine copy"],
  ] as const)(
    "regression: takes the name it offers itself for a copy of %s",
    async (_view, trees, target, labels, offered) => {
      render(<Customized trees={trees} target={target} bar={{ texts: { labels } }} />);
      await openDialog("Save as a new version…");
      expect(screen.getByTestId<HTMLInputElement>("view-name").value).toBe(offered);
      fireEvent.click(screen.getByTestId("view-apply"));
      expect(screen.queryByTestId("view-problem")).toBeNull();
      await waitFor(() => expect(screen.getByTestId("page-views").dataset["shown"]).toBe(offered));
    },
  );

  it("regression: an imported view says for whom it is, too, and what follows", async () => {
    render(<Customized target={{ role: "qa" }} />);
    await openDialog("Import a version…");
    expect(texts("view-audience", "view-follows")).toEqual([
      "Saved for: Role: qa",
      "Everybody with the qa role gets it at once, unless they use another version.",
    ]);
  });
});

describe("what is typed in a form and not in the edit yet", () => {
  const label = () => screen.getByTestId<HTMLInputElement>(settingFieldId("label"));
  const waits = () => screen.getByTestId("pending-changes").textContent;
  const editWidget = (target: EditTarget, begin: RegExp, onCommit?: (change: unknown) => void) => {
    render(<Customized forms target={target} onCommit={onCommit} />);
    press(begin);
    press("Edit visits");
    fireEvent.change(label(), { target: { value: "Guests" } });
  };

  it("regression: is saved by the strip's button above the form, which says that there is something to save", async () => {
    const onCommit = vi.fn();
    editWidget("user", /Customize for me/, onCommit);
    expect(waits()).toBe("1 change, not saved yet.");
    press("Save for me");
    await said("Saved. Only you see the page like this.");
    expect(getPath(onCommit.mock.calls[0]?.[0], "userViewModels.pages.demo.cells.visits.settings.default.label")).toBe(
      "Guests",
    );
  });

  it("regression: is a change of its own once another one follows, and the open form goes on from it", () => {
    editWidget("user", /Customize for me/);
    press("Take off orders");
    expect(waits()).toBe("2 changes, not saved yet.");
    expect(label().value).toBe("Guests");
    // The widget says "Guests" by now: "Visits" is a change of that, and "Guests" once more is none.
    fireEvent.change(label(), { target: { value: "Visits" } });
    expect(waits()).toBe("3 changes, not saved yet.");
    fireEvent.change(label(), { target: { value: "Guests" } });
    expect(waits()).toBe("2 changes, not saved yet.");
    press(/Undo/);
    expect(cells().map((cell) => cell.textContent)).toContain("Take off orders");
    expect(waits()).toBe("1 change, not saved yet.");
    press("Edit visits");
    expect(label().value).toBe("Guests");
  });

  it.each([
    ["Apply", "counts it no second time", "2 changes, not saved yet."],
    ["Close", "asks, and lets it go, and nothing else", "1 change, not saved yet."],
  ])("regression: once another change followed, the form's “%s” %s", async (name, _what, count) => {
    editWidget("user", /Customize for me/);
    press("Take off orders");
    press(name);
    if (name === "Close") await letGo();
    expect(waits()).toBe(count);
    expect(screen.queryByTestId(settingFieldId("label"))).toBeNull();
    press("Edit visits");
    expect(label().value).toBe(name === "Close" ? "Visits" : "Guests");
  });

  it("regression: not finished, it is what Save, and a copy under a name, wait for", async () => {
    editWidget("base", /Customize for everyone/);
    fireEvent.change(screen.getByTestId(reactionFieldId("changed", "set")), { target: { value: "" } });
    const needed = screen.getByTestId("widget-save-missing");
    press("Save for everyone");
    expect(document.activeElement).toBe(needed);
    expect(label().value).toBe("Guests");
    expect(screen.queryByText(/^Saved/)).toBeNull();
    needed.blur();
    press("More actions");
    fireEvent.click(await screen.findByText("Save as a new version…"));
    await waitFor(() => expect(document.activeElement).toBe(needed));
    expect(screen.queryByTestId("view-name")).toBeNull();
  });

  it("regression: a widget set up and not added yet is asked about before Save, or a copy under a name, leaves it out", async () => {
    render(<Customized forms target={{ role: "qa" }} />, { wrapper: unmoved });
    press(/Customize for the qa role/);
    press("Show widgets");
    fireEvent.click(screen.getByTestId("widget-card"));
    expect(waits()).toBe("1 change, not saved yet.");
    const answer = async (name: string) => {
      const question = await screen.findByRole("dialog");
      expect(question.textContent).toContain("Leave the new widget out?");
      fireEvent.click(within(question).getByRole("button", { name }));
      await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    };
    press("Save for the qa role");
    await answer("Keep editing");
    expect(screen.getByTestId("widget-selected")).toBeTruthy();
    press("More actions");
    fireEvent.click(await screen.findByText("Save as a new version…"));
    await answer("Keep editing");
    expect(screen.queryByTestId("view-name")).toBeNull();
    press("Save for the qa role");
    await answer("Leave it out");
    await said("Nothing to save: the page is as it was.");
    expect(screen.queryByTestId("edit-banner")).toBeNull();
  });
});

describe("a write that is refused", () => {
  const REFUSED = "Nothing was changed: this page cannot be changed now";

  it("regression: keeps the edit open on Save, with what was changed", async () => {
    render(<Customized refuses />);
    press(/Customize for me/);
    press("Take off visits");
    press("Save for me");
    await said("Not saved: this page cannot be changed now.");
    expect(screen.getByTestId("pending-changes").textContent).toBe("1 change, not saved yet.");
  });

  it("regression: says so in the dialog of a new view, whose name and edit are still there", async () => {
    render(<Customized refuses />);
    press(/Customize for me/);
    press("Take off visits");
    press("More actions");
    fireEvent.click(await screen.findByText("Save as a new version…"));
    fireEvent.click(await screen.findByTestId("view-apply"));
    expect(screen.getByTestId("view-problem").textContent).toBe(REFUSED);
    expect(screen.getByTestId<HTMLInputElement>("view-name").value).toBe("Original page copy");
    expect(screen.queryByText(/^Saved the version/)).toBeNull();
    expect(screen.getByTestId("pending-changes").textContent).toBe("1 change, not saved yet.");
  });

  it("regression: is said of a view deleted, which nothing else would tell", async () => {
    render(<Customized trees={withMine()} refuses />);
    press("More actions");
    fireEvent.click(await screen.findByText("Delete version…"));
    fireEvent.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Delete version" }));
    await said(REFUSED);
    expect(screen.queryByText("Deleted the version “mine”")).toBeNull();
  });

  it("is said of a view chosen from the list, which stays the one before", async () => {
    render(<Customized trees={withMine()} refuses />);
    fireEvent.mouseDown(screen.getByRole("combobox"));
    fireEvent.click(await screen.findByTitle("Original page"));
    await said(REFUSED);
    expect(cells()).toHaveLength(1);
  });

  it("is said of Back to the original, once it was answered", async () => {
    const own = { view: "my-own", templates: { "my-own": { engine: "list", cells: [] } } };
    render(<Customized trees={twoCounters({ pages: { demo: own } })} refuses />);
    press(/Back to the original/);
    fireEvent.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Back to the original" }));
    await said(REFUSED);
    expect(cells()).toHaveLength(0);
  });

  it("is said of a page file that was to replace the page", async () => {
    const importing: PageImportState = {
      canImport: true,
      editLock: undefined,
      panel: { text: "the page file", summary: { views: ["default"], roles: [], widgets: 2, warnings: [] } },
      open: vi.fn(),
      close: vi.fn(),
      setText: vi.fn(),
      readFile: vi.fn(),
      apply: () => "refused",
    };
    render(<Customized bar={{ importing }} />);
    fireEvent.click(await screen.findByTestId("page-import-apply"));
    await said(REFUSED);
  });
});

describe("a personal document the page refuses (doc/ADR/0019-security.md)", () => {
  const wired = { visits: { settings: { default: { on: {} } } } };
  const other = { view: "compact" };
  const mine = { engine: "list", cells: [] };
  /** Only a version with a name, which would stay: of a document that is read, nothing would be asked. */
  const refused = { view: "mine", templates: { mine }, cells: wired };
  const everythingOn = (pages: string) =>
    `What is stored for you on ${pages} cannot be used. All of it is deleted, also what you saved under a name. What is stored for you on your other pages stays as it is.`;
  const lock = () => screen.getByTestId("edit-lock-reason").textContent?.trim();

  it("regression: leaves one way open, which asks and says that all of it goes; then the page is the person's again", async () => {
    const onCommit = vi.fn();
    render(<Customized trees={twoCounters({ pages: { demo: refused, other } })} onCommit={onCommit} />, {
      wrapper: unmoved,
    });
    expect(screen.getByTestId("page-views").textContent).toContain("Showing Original page without your own version");
    expect(screen.queryByTestId("page-view-select")).toBeNull();
    // Not "it is kept as it is": the button beside it deletes it.
    expect(lock()).toBe(
      "Your own version of this page cannot be used. To change the page again, choose “Back to the original”. That deletes your version.",
    );
    expect(button(/Customize for me/).disabled).toBe(true);

    press(/Back to the original/);
    const question = await screen.findByRole("dialog");
    expect(within(question).getByText(everythingOn("“demo”"))).toBeTruthy();
    expect(within(question).getByText("Nobody else is affected.")).toBeTruthy();
    fireEvent.click(within(question).getByRole("button", { name: "Keep my version" }));
    expect(onCommit).not.toHaveBeenCalled();

    button(/Back to the original/).focus();
    press(/Back to the original/);
    fireEvent.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Back to the original" }));
    expect(onCommit.mock.calls).toEqual([[{ userViewModels: { pages: { other } } }]]);
    await waitFor(() => expect(document.activeElement).toBe(button(/Customize for me/)));
    expect(button(/Customize for me/).disabled).toBe(false);
    expect(screen.queryByTestId("page-original")).toBeNull();
    expect(screen.queryByTestId("edit-lock-reason")).toBeNull();
  });

  it("regression: leads out from a page whose own part is good, which stays, naming the pages that lose what is stored", async () => {
    const onCommit = vi.fn();
    const good = { view: "my-own", templates: { "my-own": mine } };
    const trees = twoCounters({ pages: { orders: { cells: wired }, demo: good, gone: { cells: wired } } });
    const pageTitle = (page: string) => (page === "orders" ? "All orders" : undefined);
    render(<Customized trees={trees} onCommit={onCommit} bar={{ pageTitle }} />, { wrapper: unmoved });
    expect(lock()).toBe(
      "What is stored for you on “All orders”, “gone” cannot be used. To change this page again, choose “Delete what cannot be used”. Nothing else is deleted.",
    );
    // Nothing of this page goes, so nothing here leads "back", and nothing says that a version of it is missing.
    expect(screen.queryByTestId("page-original")).toBeNull();
    expect(screen.getByTestId("page-views").textContent).not.toContain("without your own version");

    button(/Delete what cannot be used/).focus();
    press(/Delete what cannot be used/);
    const question = await screen.findByRole("dialog");
    expect(question.textContent).toContain("Delete what cannot be used?");
    expect(within(question).getByText(everythingOn("“All orders”, “gone”"))).toBeTruthy();
    expect(within(question).getByRole("button", { name: "Keep it" })).toBeTruthy();
    fireEvent.click(within(question).getByRole("button", { name: "Delete what cannot be used" }));

    expect(onCommit.mock.calls).toEqual([[{ userViewModels: { pages: { demo: good } } }]]);
    await said("Deleted. You can change this page for yourself again");
    // My version of this page shows again — and the keyboard is on Customize, not on the button that gives it up.
    expect(cells()).toHaveLength(0);
    expect(screen.getByTestId("page-original")).toBeTruthy();
    expect(screen.queryByTestId("edit-lock-reason")).toBeNull();
    await waitFor(() => expect(document.activeElement).toBe(button(/Customize for me/)));
  });

  it("says the same way out wherever the lock says why: in the menu, too", async () => {
    render(<Customized trees={twoCounters({ pages: { demo: refused } })} />);
    press("More actions");
    expect((await screen.findByTestId("view-save-as-reason")).textContent).toBe(lock());
  });

  it("does not offer it for what a newer version saved, and greys it for who may not edit", () => {
    const newer = { versions: { wirework: 99 }, pages: { demo: refused } };
    const { unmount } = render(<Customized trees={twoCounters(newer)} />);
    expect(screen.getByTestId("edit-lock-reason").textContent).toContain("Saved by a newer version");
    expect(screen.queryByTestId("page-original")).toBeNull();
    unmount();
    render(<Customized trees={twoCounters({ pages: { demo: refused } })} editLock="permission" />);
    expect(button(/Back to the original/).disabled).toBe(true);
  });

  it("regression: takes no more than its question said, when the document came to be refused while it stood", async () => {
    const onCommit = vi.fn();
    const own = { view: "my-own", templates: { "my-own": mine, dear: mine } };
    const { rerender } = render(<Customized trees={twoCounters({ pages: { demo: own } })} onCommit={onCommit} />);
    press(/Back to the original/);
    const question = await screen.findByRole("dialog");
    expect(question.textContent).toContain("What you saved under a name stays in the list: dear.");
    rerender(<Customized trees={twoCounters({ pages: { demo: { ...own, cells: wired } } })} onCommit={onCommit} />);
    fireEvent.click(within(question).getByRole("button", { name: "Back to the original" }));
    await said("Nothing was changed: this page cannot be changed now");
    expect(onCommit).not.toHaveBeenCalled();
  });

  it("regression: takes no page its question did not name, when one more came to be refused while it stood", async () => {
    const onCommit = vi.fn();
    const one = { orders: { cells: wired }, demo: { view: "mine", templates: { mine } } };
    const { rerender } = render(<Customized trees={twoCounters({ pages: one })} onCommit={onCommit} />);
    press(/Delete what cannot be used/);
    const question = await screen.findByRole("dialog");
    const more = { ...one, billing: { cells: wired } };
    rerender(<Customized trees={twoCounters({ pages: more })} onCommit={onCommit} />);
    fireEvent.click(within(question).getByRole("button", { name: "Delete what cannot be used" }));
    await said("Nothing was changed: this page cannot be changed now");
    expect(onCommit).not.toHaveBeenCalled();
  });
});

describe("a question that stands for a while", () => {
  /** What was saved on another page while the question stood. */
  const meanwhile = { view: "compact" };
  const ownPages = (change: unknown) => getPath(change, "userViewModels.pages");

  it("regression: Back to the original acts on the page as it is by the answer — and hands the keyboard to Customize", async () => {
    const onCommit = vi.fn();
    const mine = { engine: "list", cells: [] };
    const own = { view: "my-own", templates: { "my-own": mine } };
    const { rerender } = render(<Customized trees={twoCounters({ pages: { demo: own } })} onCommit={onCommit} />, {
      wrapper: unmoved,
    });
    button(/Back to the original/).focus();
    press(/Back to the original/);
    const question = await screen.findByRole("dialog");
    rerender(<Customized trees={twoCounters({ pages: { demo: own, other: meanwhile } })} onCommit={onCommit} />);
    fireEvent.click(within(question).getByRole("button", { name: "Back to the original" }));
    expect(onCommit).toHaveBeenCalledTimes(1);
    expect(ownPages(onCommit.mock.calls[0]?.[0])).toEqual({ demo: { templates: {} }, other: meanwhile });
    await waitFor(() => expect(document.activeElement).toBe(button(/Customize for me/)));
  });

  const layout = { engine: "list", cells: [] };
  const wordsSet = { cells: { visits: { settings: { default: { title: "Mine" } } } } };
  it.each([
    ["a setting", wordsSet],
    ["a second version without a name", { templates: { "my-own": layout, "my-own-2": layout } }],
    ["a version with a name", { templates: { "my-own": layout, dear: layout } }],
  ])("regression: Back to the original takes nothing the question did not say: %s came meanwhile", async (_, more) => {
    const onCommit = vi.fn();
    const own = { view: "my-own", templates: { "my-own": layout } };
    const { rerender } = render(<Customized trees={twoCounters({ pages: { demo: own } })} onCommit={onCommit} />);
    press(/Back to the original/);
    const question = await screen.findByRole("dialog");
    rerender(<Customized trees={twoCounters({ pages: { demo: { ...own, ...more } } })} onCommit={onCommit} />);
    fireEvent.click(within(question).getByRole("button", { name: "Back to the original" }));
    await said("Nothing was changed: this page cannot be changed now");
    expect(onCommit).not.toHaveBeenCalled();
  });

  it("regression: Delete takes away the view that the question named, whichever is shown by the answer", async () => {
    const onCommit = vi.fn();
    const layout = { engine: "list", cells: [] };
    const templates = { doomed: layout, dear: layout };
    const own = (view: string) => twoCounters({ pages: { demo: { view, templates } } });
    const { rerender } = render(<Customized trees={own("doomed")} onCommit={onCommit} />);
    press("More actions");
    fireEvent.click(await screen.findByText("Delete version…"));
    const question = await screen.findByRole("dialog");
    expect(question.textContent).toContain("Delete the version “doomed”?");
    rerender(<Customized trees={own("dear")} onCommit={onCommit} />);
    fireEvent.click(within(question).getByRole("button", { name: "Delete version" }));
    expect(ownPages(onCommit.mock.calls[0]?.[0])).toEqual({ demo: { view: "dear", templates: { dear: layout } } });
  });

  it.each([
    ["Back to the original, with nothing to ask", "user"],
    ["Show my page", "base"],
  ] as const)("regression: %s goes away with its press, and hands the keyboard on", (name, target) => {
    const own = { pages: { demo: { view: "mine", templates: { mine: { engine: "list", cells: [] } } } } };
    const words = target === "user" ? /Back to the original/ : "Show my page";
    render(<Customized trees={twoCounters(own)} target={target} />);
    button(words).focus();
    press(words);
    expect(screen.queryByRole("button", { name: words }), name).toBeNull();
    expect(document.activeElement).toBe(button(/Customize for me/));
  });

  it("hands it to the three dots where Customize is locked", () => {
    render(<Customized editLock="permission" target="base" />);
    button("Show my page").focus();
    press("Show my page");
    expect(document.activeElement).toBe(button("More actions"));
  });
});

describe("the keyboard's place", () => {
  /** An entry of the menu, once the menu has taken the keyboard as it does a moment after it opens. */
  const entryOf = async (action: string) => {
    press("More actions");
    const entry = (await screen.findByText(action)).closest<HTMLElement>("[role=menuitem]");
    if (entry === null) throw new Error(`the menu has no entry "${action}"`);
    await waitFor(() => expect(document.activeElement?.getAttribute("role")).toBe("menuitem"));
    return entry;
  };
  const fromMenu = async (action: string) => fireEvent.click(await entryOf(action));
  const has = (name: string | RegExp) => waitFor(() => expect(document.activeElement).toBe(button(name)));

  it("regression: is the three dots again after a dialog that was opened from them, whatever was answered", async () => {
    render(<Customized trees={withMine()} />, { wrapper: unmoved });
    for (const answer of ["view-cancel", "view-apply"]) {
      await fromMenu("Rename…");
      const name = await screen.findByTestId("view-name");
      name.focus();
      fireEvent.change(name, { target: { value: "other" } });
      fireEvent.click(screen.getByTestId(answer));
      await has("More actions");
    }
    expect(screen.getByTestId("page-views").dataset["shown"]).toBe("other");
  });

  it("is the arrow beside Customize again once a role is added, which is said — or not added after all", async () => {
    const added = vi.fn();
    render(<Customized knownRoles={["qa"]} onAddRole={added} />, { wrapper: unmoved });
    for (const [name, answer] of [
      ["qa", "Cancel"],
      ["auditor", "Add"],
    ] as const) {
      press("Customize for somebody else");
      fireEvent.click(await screen.findByText("Add a role…"));
      fireEvent.change(await screen.findByTestId("add-role"), { target: { value: name } });
      expect(button("Add").disabled).toBe(name === "qa");
      press(answer);
      await has("Customize for somebody else");
    }
    expect(added.mock.calls).toEqual([["auditor"]]);
    expect(await screen.findByText("The role “auditor” is in the list now")).toBeTruthy();
  });

  it("regression: is the three dots again after a question they led to, and the Enter that chose the entry does not answer it", async () => {
    render(<Customized />, { wrapper: unmoved });
    press(/Customize for me/);
    press("Take off visits");
    const entry = await entryOf("Import a version…");
    // `false` when the page took the key, and nothing else happens with it.
    expect(fireEvent.keyDown(entry, { key: "Enter", keyCode: 13, which: 13 })).toBe(false);
    fireEvent.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Keep editing" }));
    await has("More actions");
    expect(screen.getByTestId("pending-changes").textContent).toBe("1 change, not saved yet.");
  });

  it("is the arrow beside Save again after what it led to, and the three dots after what they led to next", async () => {
    render(<Customized forms target={{ role: "qa" }} />, { wrapper: unmoved });
    press(/Customize for the qa role/);
    press("Take off visits");
    /** "Save as a new version…" of the menu behind a button, chosen with Enter. */
    const saveAs = async (behind: string, testId: string) => {
      press(behind);
      const entry = (await screen.findByTestId(testId)).closest<HTMLElement>("[role=menuitem]");
      if (entry === null) throw new Error(`${testId} is no entry of a menu`);
      await waitFor(() => expect(document.activeElement).toBe(entry));
      // `false` when the page took the key: it goes on to no button that has the focus next.
      expect(fireEvent.keyDown(entry, { key: "Enter", keyCode: 13, which: 13 })).toBe(false);
    };
    for (const [behind, testId] of [
      ["Other ways to save", "save-as-new"],
      ["More actions", "view-save-as"],
    ] as const) {
      await saveAs(behind, testId);
      (await screen.findByTestId("view-name")).focus();
      fireEvent.click(screen.getByTestId("view-cancel"));
      await has(behind);
    }
    expect(screen.getByTestId("pending-changes").textContent).toBe("1 change, not saved yet.");

    // A question it leads to first, answered with "keep", is no other.
    press("Show widgets");
    fireEvent.click(screen.getByTestId("widget-card"));
    await saveAs("Other ways to save", "save-as-new");
    fireEvent.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Keep editing" }));
    await has("Other ways to save");
  });

  it("regression: is the widget's own button again once its form is closed — unless the person went on elsewhere", async () => {
    render(<Customized forms />);
    press(/Customize for me/);
    for (const close of ["Close", "Apply"]) {
      button("Edit visits").focus();
      press("Edit visits");
      fireEvent.change(screen.getByTestId(settingFieldId("label")), { target: { value: `${close}ed` } });
      button(close).focus();
      press(close);
      if (close === "Close") await letGo();
      expect(screen.queryByTestId("widget-editor"), close).toBeNull();
      expect(document.activeElement, close).toBe(button("Edit visits"));
    }
    button("Edit visits").focus();
    press("Edit visits");
    button(/Undo/).focus();
    press("Close");
    expect(document.activeElement).toBe(button(/Undo/));
  });

  it("regression: is on the button that keeps everything while a question asks whether to throw something away", async () => {
    const own = { view: "my-own", templates: { "my-own": { engine: "list", cells: [] } } };
    const first = render(<Customized trees={twoCounters({ pages: { demo: own } })} />);
    press(/Back to the original/);
    await has("Keep my version");
    first.unmount();
    const second = render(<Customized trees={withMine()} />);
    await fromMenu("Delete version…");
    await has("Keep it");
    second.unmount();

    render(<Customized forms target={{ role: "qa" }} />, { wrapper: unmoved });
    press(/Customize for the qa role/);
    press("Take off visits");
    button("Discard").focus();
    press("Discard");
    await has("Keep editing");
    press("Keep editing");
    await has("Discard");
    press("Show widgets");
    fireEvent.click(screen.getByTestId("widget-card"));
    press("Save for the qa role");
    await has("Keep editing");
  });
});

describe("leaving the page with unsaved changes", () => {
  it("has the browser ask first — and only while there are some", () => {
    const asks = () => !window.dispatchEvent(new Event("beforeunload", { cancelable: true }));
    render(<Customized />);
    press(/Customize for me/);
    expect(asks()).toBe(false);
    press("Take off visits");
    expect(asks()).toBe(true);
    press(/Undo/);
    expect(asks()).toBe(false);
    press(/Redo/);
    press("Save for me");
    expect(asks()).toBe(false);
  });
});

describe("the menu of an administrator", () => {
  it("regression: has each entry once, though a view and the page's file are both imported", async () => {
    const said = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const file = { canImport: true, canExport: true, editLock: undefined, panel: undefined, open: vi.fn() };
    // Boundary cast: the menu reads no more of them.
    const bar = { importing: file, exporting: file } as unknown as Partial<CustomizeBarProps>;
    render(<Customized bar={bar} />);
    press("More actions");
    fireEvent.mouseEnter(await screen.findByTestId("view-admin"));
    fireEvent.click(screen.getByTestId("view-admin"));
    expect(await screen.findByTestId("page-import-open")).toBeTruthy();
    expect(said.mock.calls.flat().filter((words) => String(words).includes("Duplicated key"))).toEqual([]);
    said.mockRestore();
  });
});

describe("a step that saves on its way", () => {
  interface InsideProps {
    changes: number;
    goTo: (at: string | undefined) => unknown;
    at?: string | undefined;
    lock?: "permission";
    unplaced?: boolean;
    onCancel?: () => void;
  }
  function Inside({ changes, goTo, at, lock, unplaced, onCancel = () => undefined }: InsideProps) {
    const toolbar = usePageToolbar({
      page: "demo",
      at: at ?? "card-1",
      onGoTo: goTo,
      engines: ["list"],
      engine: "list",
      engineLock: "configured",
      onSelectEngine: () => undefined,
      editing: true,
      pendingChanges: changes,
      unplaced,
      editLock: lock,
      onEdit: () => undefined,
      onSave: () => undefined,
      onCancel,
      overlay: true,
      overlayLock: undefined,
      onToggleOverlay: () => undefined,
      target: "user",
    });
    return <CustomizeBar toolbar={toolbar} />;
  }

  it("regression: the strip has the keyboard once another layout is there, whose button to it went with the page", () => {
    const goTo = vi.fn();
    const { rerender } = render(<Inside changes={0} goTo={goTo} />);
    button("Done").focus();
    rerender(<Inside changes={0} goTo={goTo} at="card-1/card-2" />);
    expect(document.activeElement).toBe(button("Done"));
    button("Done").blur();
    rerender(<Inside changes={0} goTo={goTo} at="card-1" />);
    expect(document.activeElement).toBe(screen.getByTestId("edit-banner"));
  });

  it("goes up a breadcrumb at once with nothing changed", () => {
    const goTo = vi.fn();
    render(<Inside changes={0} goTo={goTo} />);
    press("Back to demo");
    expect(goTo).toHaveBeenCalledWith(undefined);
  });

  it("asks before a breadcrumb saves what was changed, and goes nowhere when the person stays", async () => {
    const goTo = vi.fn();
    render(<Inside changes={2} goTo={goTo} unplaced />);
    press("Back to demo");
    const question = await screen.findByRole("dialog");
    expect(question.textContent).toContain("Save what you changed before you go on?");
    // … and tells of a widget that would be left out of it.
    expect(question.textContent).toContain("The widget you set up is not on the page yet");
    fireEvent.click(within(question).getByRole("button", { name: "Keep editing" }));
    expect(goTo).not.toHaveBeenCalled();
  });

  it("regression: gives the keyboard back to the widget that is set up when the person stays for it", async () => {
    render(
      <>
        <Inside changes={0} goTo={() => undefined} unplaced />
        <div role="dialog" tabIndex={-1} data-testid="widget-builder" />
      </>,
      { wrapper: unmoved },
    );
    press("Done");
    const question = await screen.findByText("The widget you set up is not on the page yet", { exact: false });
    expect(question).toBeTruthy();
    fireEvent.click(button("Keep editing"));
    await waitFor(() => expect(document.activeElement).toBe(screen.getByTestId("widget-builder")));
  });

  it("regression: a breadcrumb promises to save nothing that is locked: it asks whether to let it go", async () => {
    const done: string[] = [];
    const goTo = () => void done.push("up");
    render(<Inside changes={2} goTo={goTo} lock="permission" onCancel={() => void done.push("discarded")} />);
    press("Back to demo");
    const question = await screen.findByRole("dialog");
    expect(question.textContent).toContain("Discard 2 unsaved changes?");
    fireEvent.click(within(question).getByRole("button", { name: "Discard changes" }));
    expect(done).toEqual(["discarded", "up"]);
  });

  it.each([
    ["Keep editing", []],
    ["Discard changes", ["discarded", "inside"]],
  ])(
    "regression: the host's own step does the same once the permission went — nothing is lost on “%s”",
    async (answer, then) => {
      const done: string[] = [];
      function Page() {
        const guard = useSaveGuard(
          {
            editing: true,
            pendingChanges: 1,
            audience: { value: "me", options: [{ value: "me", kind: "me" }], choose: () => undefined },
            editLock: "permission",
            cancel: () => void done.push("discarded"),
          },
          DEFAULT_CUSTOMIZE_TEXTS,
        );
        return (
          <>
            {guard.holder}
            <button type="button" onClick={() => guard.guarded(() => done.push("inside"))}>
              Edit content
            </button>
          </>
        );
      }
      render(<Page />);
      press("Edit content");
      const question = await screen.findByRole("dialog");
      expect(question.textContent).toContain("Discard 1 unsaved change?");
      fireEvent.click(within(question).getByRole("button", { name: answer }));
      expect(done).toEqual(then);
    },
  );

  it.each([
    ["committed", "Saved. Only you see the page like this."],
    [undefined, "Saved. Only you see the page like this."],
    ["refused", "Not saved: this page cannot be changed now."],
    ["unchanged", "Nothing to save: the page is as it was."],
  ])("asks for the host's own step too, and says what became of it: %s", async (outcome, words) => {
    function Page() {
      const guard = useSaveGuard(
        {
          editing: true,
          pendingChanges: 1,
          audience: { value: "me", options: [{ value: "me", kind: "me" }], choose: () => undefined },
        },
        DEFAULT_CUSTOMIZE_TEXTS,
      );
      return (
        <>
          {guard.holder}
          <button type="button" onClick={() => guard.guarded(() => outcome)}>
            Edit content
          </button>
        </>
      );
    }
    render(<Page />);
    press("Edit content");
    const question = await screen.findByRole("dialog");
    fireEvent.click(within(question).getByRole("button", { name: "Save for me" }));
    await said(words);
  });
});

describe("cellTitle — a placed widget's name", () => {
  const store: Record<string, unknown> = { "demo.name": "Night runs", "demo.empty": "" };
  const read = (path: string) => store[path];

  it("is what the widget says on the page: its title before its label before its text", () => {
    expect(cellTitle("runs-table", { widget: "antd-card", viewModel: { title: "Runs", label: "no" } })).toBe("Runs");
    expect(cellTitle("runs-table", { widget: "antd-label", viewModel: { text: "Hello", label: " " } })).toBe("Hello");
  });

  it("regression: a widget just added is called what it says, not “Custom 1”, though its text could come from data", () => {
    const viewModel = { inputs: { text: "demo.page.custom-1.text" }, text: "Team news" };
    expect(cellTitle("custom-1", { widget: "antd-label", viewModel }, read)).toBe("Team news");
    // Whoever cannot read the data does not know whether it took the text's place.
    expect(cellTitle("custom-1", { widget: "antd-label", viewModel })).toBe("Label 1");
  });

  it("is the data's words where data takes the setting's place", () => {
    const viewModel = { inputs: { text: "demo.name" }, text: "Runs" };
    expect(cellTitle("greeting", { widget: "antd-label", viewModel }, read)).toBe("Night runs");
    const empty = { inputs: { text: "demo.empty" }, text: "Runs" };
    expect(cellTitle("greeting", { widget: "antd-label", viewModel: empty }, read)).toBe("Runs");
  });

  it("does not ask a store for a path that somebody is typing", () => {
    const { get } = createStore({ demo: { name: "Night runs" } });
    const called = (text: string) =>
      cellTitle("greeting", { widget: "antd-label", viewModel: { inputs: { text }, text: "Runs" } }, get);
    expect(["demo.name", "demo.nam", "demo.", "demo..name", "", "de mo"].map(called)).toEqual([
      "Night runs",
      ...Array.from({ length: 5 }, () => "Runs"),
    ]);
  });

  it("is the id in words when it says nothing — and the kind of widget when the builder made the id", () => {
    expect(cellTitle("runs-table", { widget: "antd-table", viewModel: {} })).toBe("Runs table");
    expect(cellTitle("custom-2", { widget: "antd-infinite-table", viewModel: undefined })).toBe("Infinite table 2");
  });
});

describe("levelTitle — what the inside of a widget is called", () => {
  const cell = (key: string, widget: string, viewModel: object) => ({
    key,
    widget,
    viewModel,
    model: `widgets.${key}`,
    template: "default",
    definition: counter,
  });

  it("is the widget's name, and which of its tabs or panels it is, where it has several", () => {
    expect(levelTitle({ at: undefined })).toBeUndefined();
    const tabs = cell("runs-tabs", "antd-tabs", {});
    expect(levelTitle({ at: "a", cell: cell("a", "antd-card", { title: "Preferences" }) })).toBe("Preferences");
    expect(levelTitle({ at: "a/tabs.0.content", cell: tabs, part: { number: 1, label: "Late" } })).toBe(
      "Runs tabs: Late",
    );
    expect(levelTitle({ at: "a/tabs.1.content", cell: tabs, part: { number: 2 } })).toBe("Runs tabs: 2");
  });
});
