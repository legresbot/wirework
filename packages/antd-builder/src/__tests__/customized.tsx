/**
 * The bar over a page on LIVE hooks, for the suites and the stories: a page with two counters, edited for somebody,
 * whose commits land in local state as they would in a store. Its engine draws nothing, so what a person does ON the
 * page — taking a widget off, going into a card's content — is a plain button per cell here.
 */
import { useMemo, useState } from "react";
import {
  DEFAULT_BUILDER_NAMING,
  personalDocumentLock,
  roleOf,
  useLayoutNavigation,
  usePageEditing,
  usePageStructure,
  usePageToolbar,
  usePageViews,
  type Commit,
  type EditableTrees,
  type EditLock,
  type EditTarget,
  type LayoutLevel,
  type SaveOutcome,
} from "@wirework/builder";
import { createAppearances, createPredicates, describeCatalog } from "@wirework/engine";
import type { Pieces } from "@wirework/schema";
import { createStore } from "@wirework/store";
import { CustomizeBar, type CustomizeBarProps } from "../customize-bar";
import { PageStructure } from "../page-structure";
import { WidgetBuilder } from "../widget-builder";
import { WidgetEditor } from "../widget-editor";
import { levelTitle } from "../widget-words";
import { actions, card, contracts, counter, layoutEngines, panels, registryWith } from "./fixtures";

const counters = registryWith(counter);
const withCards = registryWith(counter, card, panels);
const engines = layoutEngines();
const noActions = actions();
const noContracts = contracts();
/** The page's data, for a test that changes it. */
export const store = createStore({ demo: { count: 1 } });
/** What the application has, as a host reads it from its registries. */
const catalog = () =>
  describeCatalog({
    registry: counters,
    layoutEngines: engines,
    actions: noActions,
    predicates: createPredicates(),
    appearances: createAppearances(),
  });

const placed = (id: string) => ({ id, widget: "counter", model: `widgets.${id}`, template: "default" });
const saying = (label: string) => ({
  default: { inputs: { value: "demo.count" }, on: { changed: [{ set: "demo.count" }] }, label },
});

/** The page "demo": the counters "Visits" and "Orders", in one view the team made. */
export const twoCounters = (own: EditableTrees["userViewModels"] = {}): EditableTrees => ({
  viewModels: {
    pages: { demo: { default: { engine: "list", cells: [placed("visits"), placed("orders")] } } },
    widgets: { visits: saying("Visits"), orders: saying("Orders") },
  },
  userViewModels: own,
});

/** The page "demo": the counter "Visits", and a card in a card in a card, each with a counter beside the next one in it. */
export const nestedCards = (own: EditableTrees["userViewModels"] = {}): EditableTrees => {
  const inside = (...cells: object[]) => ({ engine: "list", cells });
  const holding = (id: string) => ({ ...placed(id), widget: "card" });
  const titled = (title: string, ...cells: object[]) => ({ default: { title, content: inside(...cells) } });
  return {
    viewModels: {
      pages: { demo: { default: { engine: "list", cells: [placed("visits"), holding("team")] } } },
      widgets: {
        visits: saying("Visits"),
        team: titled("Team", placed("orders"), holding("numbers")),
        orders: saying("Orders"),
        numbers: titled("Numbers", placed("sum"), holding("details")),
        sum: saying("Sum"),
        details: titled("Details", placed("last")),
        last: saying("Last"),
      },
    },
    userViewModels: own,
  };
};

export interface CustomizedProps {
  trees?: EditableTrees | undefined;
  /** The application has widgets that hold others, too, and the page is one of cards in cards (`nestedCards`). */
  cards?: boolean | undefined;
  /** What somebody else saves while the edit is open, at the press of a button. */
  theirs?: EditableTrees | undefined;
  target?: EditTarget | undefined;
  editLock?: EditLock | undefined;
  ownEditLock?: EditLock | undefined;
  knownRoles?: readonly string[] | undefined;
  onAddRole?: ((role: string) => void) | undefined;
  /** With the text of the page's structure, which an edit then opens on. */
  text?: boolean | undefined;
  /** What the bar is told of the open session: everything, unless a host of before is tried. */
  tellsSession?: boolean | undefined;
  /** What the host's Save answers, in place of the session's own outcome. */
  answers?: SaveOutcome | undefined;
  /** An administrator's: each widget has a button that changes what it reads. */
  rewires?: boolean | undefined;
  /** An administrator's too: the text can be the whole page. */
  wholePage?: boolean | undefined;
  /** With the forms of a page: Edit on each widget opens its own, and one adds a new widget. */
  forms?: boolean | undefined;
  /** Which page each action was made for. */
  pieces?: Pieces | undefined;
  /** The write path writes nothing, and says so. */
  refuses?: boolean | undefined;
  onCommit?: ((change: unknown) => void) | undefined;
  /** As a layout inside a widget that is an edit of its own: the bar leads up from it, and saves on the way. */
  goUp?: (() => unknown) | undefined;
  bar?: Partial<CustomizeBarProps> | undefined;
}

export function Customized({
  trees: given,
  cards = false,
  theirs,
  target: first = "user",
  editLock: ownersLock,
  ownEditLock,
  knownRoles,
  onAddRole,
  text = false,
  tellsSession = true,
  answers,
  rewires = false,
  wholePage = false,
  forms = false,
  pieces,
  refuses = false,
  onCommit,
  goUp,
  bar,
}: CustomizedProps) {
  const [trees, setTrees] = useState<EditableTrees>(() => given ?? (cards ? nestedCards() : twoCounters()));
  const registry = cards ? withCards : counters;
  const [wanted, setTarget] = useState<EditTarget>(first);
  // Another target given later is a session that says somebody else is signed in now, as a host takes it; other trees
  // are what somebody else saved meanwhile.
  const [started, setStarted] = useState({ first, given });
  if (first !== started.first || given !== started.given) {
    setStarted({ first, given });
    if (first !== started.first) setTarget(first);
    if (given !== undefined && given !== started.given) setTrees(given);
  }
  // As a host composes them: a person's own page is locked, too, while the page does not read what they saved.
  const editLock = ownersLock ?? (wanted === "user" ? personalDocumentLock(trees.userViewModels) : undefined);
  const role = roleOf(wanted);
  const wantedRoles = useMemo(() => (role === undefined ? undefined : [role]), [role]);
  const commit: Commit = (change) => {
    onCommit?.(change);
    if (refuses) return false;
    setTrees((current) => ({ ...current, ...change }));
    return true;
  };
  const [at, setAt] = useState<string | undefined>(undefined);
  const editing = usePageEditing({
    at,
    onAt: setAt,
    commit,
    canEdit: editLock === undefined,
    registry,
    layoutEngines: engines,
    actions: noActions,
    page: "demo",
    target: wanted,
    roles: wantedRoles,
    trees,
    naming: DEFAULT_BUILDER_NAMING,
    rewires,
    wholePage,
    knownRoles,
    pieces,
  });
  const { target, roles } = editing.context;
  const structure = usePageStructure(editing);
  const save = text ? structure.save : editing.save;
  const layout = useLayoutNavigation({
    at,
    onAt: setAt,
    session: editing,
    structure: text ? structure : undefined,
    startEditing: editing.startEditing,
    target,
    addsToPage: false,
  });
  const inside = {
    at,
    onGoTo: layout.goTo,
    held: layout.held,
    place: text ? structure.place : editing.place,
    titleOf: (level: LayoutLevel) => (level.at === undefined ? "The page" : levelTitle(level)),
  };
  const toolbar = usePageToolbar({
    page: "demo",
    ...(goUp === undefined ? inside : { at: "card-1", onGoTo: goUp }),
    engines: ["list"],
    engine: "list",
    engineLock: "configured",
    onSelectEngine: () => undefined,
    editing: editing.editing,
    pendingChanges: text ? structure.pendingChanges : editing.pendingChanges,
    ...(text ? { reach: structure.reach } : { reachesEveryone: editing.reachesEveryone }),
    unplaced: editing.unplaced,
    editLock,
    ownEditLock,
    onEdit: text ? structure.edit : editing.startEditing,
    onSave: () => {
      const outcome = save();
      return answers ?? outcome;
    },
    onCancel: editing.cancel,
    overlay: target === "user",
    overlayLock: undefined,
    onToggleOverlay: (on) => setTarget(on ? "user" : "base"),
    target,
    knownRoles,
    onAddRole,
    onSelectRole: (name) => setTarget(name === undefined ? "base" : { role: name }),
  });
  const views = usePageViews({
    commit,
    editLock,
    registry,
    layoutEngines: engines,
    page: "demo",
    trees,
    shownTrees: text ? structure.shownTrees : editing.shownTrees,
    target,
    roles,
    shown: editing.pageView,
    beganWith: editing.beganWith,
    chooseForRole: editing.chooseView,
    cancelEditing: editing.cancel,
  });
  const { editingCell } = editing;
  const formOfWidget =
    editingCell === undefined ? null : (
      <WidgetEditor
        key={editingCell.key}
        cell={editingCell}
        store={store}
        actions={noActions}
        onSave={editing.saveWidget}
        onCancel={editing.clearCell}
      />
    );
  const formForNew =
    editing.editing && target !== "user" ? (
      <WidgetBuilder
        registry={registry}
        contracts={noContracts}
        store={store}
        actions={noActions}
        page="demo"
        onAdd={editing.placeWidget}
        onSetUp={editing.setUnplaced}
      />
    ) : null;
  const widgets = (
    <ul data-testid="shown-cells">
      {editing.cells.map((cell) => (
        <li key={cell.key}>
          <button type="button" onClick={() => editing.removeCellById(cell.key)}>
            Take off {cell.key}
          </button>
          {editing.editing && cell.widget === "card" ? (
            <button type="button" onClick={() => layout.editLayout(cell.key, "content")}>
              Edit content of {cell.key}
            </button>
          ) : null}
          {forms ? (
            <button type="button" onClick={() => editing.selectCell(cell.key)}>
              Edit {cell.key}
            </button>
          ) : null}
          {rewires && cell.definition !== undefined ? (
            <button
              type="button"
              onClick={() =>
                editing.saveWidget(
                  { ...cell, definition: cell.definition ?? counter },
                  { inputs: { value: "demo.other" }, on: { changed: [{ set: "demo.other" }] } },
                  {},
                )
              }
            >
              Rewire {cell.key}
            </button>
          ) : null}
        </li>
      ))}
    </ul>
  );
  const page = (
    <>
      {forms ? formForNew : null}
      {forms ? formOfWidget : null}
      {widgets}
    </>
  );
  return (
    <>
      <CustomizeBar
        toolbar={toolbar}
        views={views}
        structure={text ? structure : undefined}
        session={tellsSession ? editing : undefined}
        {...bar}
      />
      {theirs === undefined ? null : (
        <button type="button" onClick={() => setTrees(theirs)}>
          Somebody else saves
        </button>
      )}
      {text ? (
        <PageStructure structure={structure} session={editing} catalog={catalog} store={store}>
          {page}
        </PageStructure>
      ) : (
        page
      )}
    </>
  );
}
