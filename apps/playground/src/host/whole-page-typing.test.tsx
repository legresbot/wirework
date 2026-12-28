// @vitest-environment jsdom
/**
 * Somebody TYPES in the text of the whole page (doc/ADR/0033-page-structure-as-text.md), on every page of this
 * application: a path, a name, a check is taken away sign by sign and another one is written. Whatever stands there half
 * written, nothing that is said or offered about it throws — the edit would be lost with the page —, and with the old
 * words back the page is the one it was.
 */
import { useState } from "react";
import { act, cleanup, configure, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { EditorView } from "@codemirror/view";
import { afterEach, beforeAll, beforeEach, expect, it, vi } from "vitest";
import { describeCatalog } from "@wirework/engine";
import {
  DEFAULT_BUILDER_NAMING,
  usePageEditing,
  usePageStructure,
  usePageToolbar,
  usePageViews,
  type EditableTrees,
} from "@wirework/builder";
import { cellTitle, CustomizeBar, PageStructure } from "@wirework/antd-builder";
import type { Store } from "@wirework/schema";
import { DEMO_PAGES, type DemoPage } from "@wirework/view-data-models-examples";
import { pageViewModels } from "../pages";
import { boot } from "./boot";

vi.setConfig({ testTimeout: 60_000 });
configure({ asyncUtilTimeout: 20_000 });

const idle = (): undefined => undefined;
beforeAll(() => {
  // What the editor and antd ask a window for, and jsdom has not.
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe = idle;
      unobserve = idle;
      disconnect = idle;
    },
  );
  vi.stubGlobal("matchMedia", (media: string) => ({
    matches: false,
    media,
    addEventListener: idle,
    removeEventListener: idle,
    addListener: idle,
    removeListener: idle,
  }));
  Object.defineProperty(Range.prototype, "getClientRects", { value: () => [] });
  Object.defineProperty(Element.prototype, "scrollIntoView", { value: idle });
});

// Nothing navigates while nothing is shown.
const application = boot({ navigator: { go: idle } });
const { registry, layoutEngines, actions, predicates, appearances, migrations } = application;
const catalog = () => describeCatalog(application);

/** An administrator's edit of a page for everyone: the bar and the text, as this application shows them. */
function Edited({ page, store }: { page: DemoPage; store: Store }) {
  const [trees, setTrees] = useState<EditableTrees>(() => ({ viewModels: pageViewModels(page), userViewModels: {} }));
  const commit = (change: Partial<EditableTrees>) => {
    setTrees((current) => ({ ...current, ...change }));
    return true;
  };
  const editing = usePageEditing({
    commit,
    canEdit: true,
    registry,
    layoutEngines,
    actions,
    predicates,
    appearances,
    migrations,
    page,
    target: "base",
    roles: undefined,
    trees,
    naming: DEFAULT_BUILDER_NAMING,
    rewires: true,
    wholePage: true,
    pieces: application.pieces,
  });
  const structure = usePageStructure(editing);
  const { target, roles } = editing.context;
  const toolbar = usePageToolbar({
    page,
    engines: layoutEngines.keys(),
    engine: editing.engine,
    engineLock: "configured",
    onSelectEngine: idle,
    editing: editing.editing,
    pendingChanges: structure.pendingChanges,
    reach: structure.reach,
    unplaced: editing.unplaced,
    editLock: undefined,
    onEdit: structure.edit,
    onSave: structure.save,
    onCancel: editing.cancel,
    overlay: false,
    overlayLock: undefined,
    onToggleOverlay: idle,
    target,
    knownRoles: undefined,
    onSelectRole: idle,
  });
  const views = usePageViews({
    commit,
    editLock: undefined,
    registry,
    layoutEngines,
    page,
    trees,
    shownTrees: structure.shownTrees,
    target,
    roles,
    shown: editing.pageView,
    beganWith: editing.beganWith,
    chooseForRole: editing.chooseView,
    cancelEditing: editing.cancel,
  });
  const [nameOf] = useState(
    () =>
      (...[id, cell]: Parameters<typeof cellTitle>) =>
        cellTitle(id, cell, (path) => store.get(path)),
  );
  return (
    <>
      <CustomizeBar toolbar={toolbar} views={views} structure={structure} session={editing} cellTitle={nameOf} />
      <PageStructure structure={structure} session={editing} cellTitle={nameOf} catalog={catalog} store={store}>
        {null}
      </PageStructure>
    </>
  );
}

/** Numbers that look like chance and are the same each time (mulberry32). */
function chance(seed: number) {
  let state = seed;
  const next = () => {
    state = (state + 0x6d2b79f5) | 0;
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4_294_967_296;
  };
  return { oneOf: <Item,>(items: readonly Item[]) => items[Math.floor(next() * items.length)] };
}

/** Where words stand that lead somewhere: each kind of them is typed on every page that has one. */
const KINDS = [
  /"(?:value|data|text|label|title|options|rows|total)": "([a-z]\w*(?:\.\w+)+)"/g, // what a widget reads
  /"set": "([^"]+)"/g,
  /"path": "([^"]+)"/g,
  /"call": "([^"]+)"/g,
  /"is": "([^"]+)"/g,
  /"widget": "([^"]+)"/g,
  /"model": "([^"]+)"/g,
  /"template": "([^"]+)"/g,
  /"id": "([^"]+)"/g,
  /"(?:appear|disappear|engine|view)": "([^"]+)"/g,
  /"((?:[^"\\]|\\.)*)"/g, // any words and any name
];
/** What nobody means to write, and everybody has for a moment. */
const ODD = [
  "demo.",
  "app..user",
  "my own",
  "__proto__",
  "constructor",
  'a"b',
  "\\",
  "{",
  "",
  ".",
  "app.user.name",
  "é",
];

const text = () => screen.getByTestId("page-structure-text");
function editor() {
  const view = EditorView.findFromDOM(text());
  if (view === null) throw new Error("no editor in the page");
  return view;
}
const type = (from: number, to: number, insert: string) =>
  act(() =>
    editor().dispatch({
      changes: { from, to, insert },
      selection: { anchor: from + insert.length },
      userEvent: insert === "" ? "delete.backward" : "input.type",
    }),
  );

/** What could stand here is asked for with the key; the list opens a moment later. */
const ask = () => {
  act(() => void fireEvent.keyDown(editor().contentDOM, { key: " ", code: "Space", keyCode: 32, ctrlKey: true }));
  return act(() => new Promise((resolve) => setTimeout(resolve, 60)));
};

let offered = 0;
const said = vi.spyOn(console, "error");
beforeEach(() => said.mockClear());
afterEach(cleanup);

it.each(DEMO_PAGES)("%s: no half-written word throws, and the old one is the old page", async (page) => {
  const { store } = application.openDemoPage(page, { path: `/${page}`, params: {} });
  render(<Edited page={page} store={store} />);
  fireEvent.click(screen.getByTestId("page-edit"));
  await screen.findByTestId("page-structure-text");
  const choice = screen.getByRole<HTMLInputElement>("radio", { name: "Whole page" });
  await waitFor(() => expect(choice.disabled).toBe(false));
  act(() => choice.click());
  const whole = editor().state.doc.toString();
  expect(whole).toContain('"wirework-page"');
  const { oneOf } = chance(DEMO_PAGES.indexOf(page) + 1);
  const words = [...whole.matchAll(/"([\w./-]+)"/g)].map(([, word]) => word ?? "");

  for (const [number, kind] of KINDS.entries()) {
    const found = oneOf([...whole.matchAll(kind)]);
    if (found === undefined) continue;
    const was = found[1] ?? "";
    const from = found.index + found[0].lastIndexOf(was + '"');
    // What a widget reads is said with what stands there now, so there it is never a path the page has.
    const is = oneOf(number === 0 ? ODD : [oneOf(words), oneOf(ODD)]) ?? "";
    for (let end = from + was.length; end > from; end -= 1) type(end - 1, end, "");
    for (const [index, sign] of [...is].entries()) type(from + index, from + index, sign);
    await ask();
    // … and where the paths that the page reads are offered, with this one among them.
    const writes = editor().state.doc.toString().indexOf('"set": "');
    if (writes >= 0) {
      act(() => editor().dispatch({ selection: { anchor: writes + '"set": "'.length } }));
      await ask();
      offered += screen.queryAllByRole("option").length;
    }
    expect(editor().state.doc.toString()).toBe(whole.slice(0, from) + is + whole.slice(from + was.length));
    type(from, from + is.length, was);
    expect(screen.queryByTestId("structure-problem-at-line")).toBeNull();
    expect(screen.getByTestId("structure-differences").textContent).toBe("Nothing differs from the saved page");
  }
  expect(said.mock.calls).toEqual([]);
});

it("… with the lists of what could stand there open on the way", () => {
  expect(offered).toBeGreaterThan(0);
});
