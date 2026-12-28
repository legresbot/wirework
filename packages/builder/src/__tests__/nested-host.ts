/**
 * `usePageEditing`, `usePageStructure` and `useLayoutNavigation` on one `at` as a host composes them, over a page with
 * widgets inside widgets: what the tests of ONE edit of all of it (doc/ADR/0009-containers.md) are made with.
 */
import { useState } from "react";
import { act, renderHook } from "@testing-library/react";
import { vi } from "vitest";
import { z } from "zod";
import { NO_EVENTS, pageViewModelSchema, widgetBindingsSchema, type AnyWidgetDefinition } from "@wirework/schema";
import { DEFAULT_BUILDER_NAMING } from "../use-builder";
import type { Commit, EditableTrees } from "../use-commit";
import type { EditTarget } from "../page-edits";
import { useLayoutNavigation } from "../use-layout-navigation";
import { usePageEditing, type SaveOutcome } from "../use-page-editing";
import { usePageStructure } from "../use-page-structure";
import { actions, box, cell, counter, enginesWith, gridEngine, listEngine, registryWith } from "./fixtures";

/** Tabs: a list of layouts, each with a label. */
const shelf: AnyWidgetDefinition = {
  type: "shelf",
  io: { inputs: {} },
  events: NO_EVENTS,
  viewModel: widgetBindingsSchema({ inputs: {} }, NO_EVENTS).extend({
    tabs: z.array(z.object({ label: z.string(), content: pageViewModelSchema.optional() })).default([]),
  }),
  contains: ["tabs"],
  component: () => null,
};

export const placed = (id: string, widget = "counter") => cell({ id, widget, model: `widgets.team.${id}` });
export const list = (...cells: ReturnType<typeof placed>[]) => ({ engine: "list", cells });
export const count = (label: string) => ({
  default: { inputs: { value: "demo.count" }, on: { changed: [{ set: "demo.count" }] }, label },
});

/** The page: "Top", the box "Outer" with "Middle" and the box "Deep" with "Bottom" in it, and a shelf with two tabs. */
export const nested = (): EditableTrees => ({
  viewModels: {
    pages: { demo: { default: list(placed("top"), placed("outer", "box"), placed("shelf", "shelf")) } },
    widgets: {
      team: {
        top: count("Top"),
        outer: { default: { title: "Outer", content: list(placed("middle"), placed("deep", "box")) } },
        middle: count("Middle"),
        deep: { default: { title: "Deep", content: list(placed("bottom")) } },
        bottom: count("Bottom"),
        shelf: {
          default: {
            tabs: [
              { label: "Runs", content: list(placed("run")) },
              { label: "", content: list() },
            ],
          },
        },
        run: count("Run"),
      },
    },
  },
  userViewModels: {},
});

export interface HostProps {
  trees: EditableTrees;
  target: EditTarget;
  roles?: readonly string[];
  canEdit?: boolean;
  staysInside?: boolean;
  /** An administrator's edit: the text of the page can be the whole page. */
  wholePage?: boolean;
  rewires?: boolean;
}

export const registry = registryWith(counter, box, shelf);
export const engines = enginesWith(listEngine, gridEngine);
export const noActions = actions();

export function host(props: Partial<HostProps> = {}) {
  const commit = vi.fn<Commit>();
  const initialProps: HostProps = { trees: nested(), target: "user", ...props };
  const hook = renderHook(
    ({ canEdit = true, trees: given, ...asked }: HostProps) => {
      const [at, setAt] = useState<string | undefined>(undefined);
      // As in a store: what is saved is what is shown then, and what somebody else saves takes its place.
      const [stored, setStored] = useState({ given, trees: given });
      if (stored.given !== given) setStored({ given, trees: given });
      const editing = usePageEditing({
        commit: (change) => {
          const written = commit(change) !== false;
          if (written) setStored((current) => ({ ...current, trees: { ...current.trees, ...change } }));
          return written;
        },
        canEdit,
        registry,
        layoutEngines: engines,
        actions: noActions,
        page: "demo",
        naming: DEFAULT_BUILDER_NAMING,
        at,
        onAt: setAt,
        trees: stored.trees,
        ...asked,
      });
      const structure = usePageStructure(editing);
      const { startEditing } = editing;
      const layout = useLayoutNavigation({
        at,
        onAt: setAt,
        session: editing,
        structure,
        startEditing,
        target: editing.context.target,
        addsToPage: false,
      });
      return { at, editing, structure, layout, stored: stored.trees };
    },
    { initialProps },
  );
  const now = () => hook.result.current;
  const begin = () => act(() => now().editing.startEditing());
  const into = (cellId: string, layoutPath = "content") => act(() => void now().layout.editLayout(cellId, layoutPath));
  const up = () => act(() => void now().layout.goUp());
  const change = (layout: object) => act(() => now().editing.changeLayout(layout));
  const save = () => {
    let outcome: SaveOutcome | undefined;
    act(() => {
      outcome = now().structure.save();
    });
    return outcome;
  };
  const given = (next: Partial<HostProps>) => hook.rerender({ ...initialProps, ...next });
  const waiting = () => now().structure.pendingChanges;
  const names = () => now().structure.place.changedIn.map(({ at }) => at ?? "the page");
  return { commit, now, begin, into, up, change, save, given, waiting, names, leave: hook.unmount };
}

export const TARGETS: readonly [name: string, target: EditTarget][] = [
  ["for oneself", "user"],
  ["for everyone", "base"],
  ["for a role", { role: "qa" }],
];
export const rolesOf = (target: EditTarget) => (typeof target === "object" ? [target.role] : []);
