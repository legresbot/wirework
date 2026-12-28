/**
 * ALL page-toolbar logic lives here (guidelines: render-only components):
 * what the toolbar above a page offers — the engine choice while the page
 * is empty, the edit session's Edit / Save / Cancel with its pending count,
 * the user-overlay switch, the ROLE edited for (doc/ADR/0012-roles.md) and
 * where edits go — and WHY a control is locked, as a reason code the UI
 * says in its own words. The facts come from the host's composition of
 * `useBuilder` and `usePageEditing`; this hook only decides what the
 * toolbar shows.
 */
import { useState } from "react";
import { ROLE_NAME } from "@wirework/schema";
import { chainSteps } from "@wirework/engine";
import type { EditLock, EngineLock, OverlayLock } from "./locks";
import { roleOf, type EditTarget } from "./page-edits";
import type { LayoutLevel } from "./page-levels";
import type { Reach } from "./page-reach";
import type { HeldMove } from "./use-layout-navigation";
import type { EveryVersion, PagePlace } from "./use-page-editing";

/** Why a role name typed in the toolbar cannot be added yet — or nothing, when it can (doc/ADR/0012-roles.md). */
export function roleNameProblem(name: string, known: readonly string[]): string | undefined {
  if (name === "") return "type a role name";
  if (!ROLE_NAME.test(name)) return "a role name is kebab-case — letters, digits and dashes, like app-user";
  if (known.includes(name)) return `the role "${name}" is already there`;
  return undefined;
}

/**
 * WHO THE PAGE IS CUSTOMIZED FOR — one choice in place of the overlay switch and the role choice (doc/ADR/0026):
 * `me` (the user's own overlay), `everyone` (the shared page) or a role. The value of a role is `role:<name>`.
 */
export type Audience = "me" | "everyone" | `role:${string}`;

export interface AudienceOption {
  value: Audience;
  kind: "me" | "everyone" | "role";
  /** The role, for a role's option. */
  role?: string;
  /** Why it cannot be chosen now: the overlay's lock, for `me`. */
  lock?: OverlayLock;
  /** Why the page cannot be CHANGED for it, though it can be seen as they have it: `ownEditLock`, for `me`. */
  editLock?: EditLock;
}

/** The audience the edit target is. */
export const audienceOf = (target: EditTarget): Audience =>
  target === "user" ? "me" : target === "base" ? "everyone" : `role:${target.role}`;

/** One step of the breadcrumb from the page down to the layout shown: the page, then a container per step. */
export interface LayoutCrumb {
  /** What the host calls it (`titleOf`), else its id. */
  label: string;
  /** What to show when it is followed: the page itself (undefined) or the chain down to this step. */
  at: string | undefined;
}

/** The id of the page, or of the container on the last step of the chain, with the layout inside it where it is not the one content. */
function idOf(page: string, at: string | undefined): string {
  const step = at === undefined ? undefined : chainSteps(at).at(-1);
  if (step === undefined) return page;
  return step.layoutPath === "content" ? step.cell : `${step.cell} · ${step.layoutPath}`;
}

export interface PageToolbarInput {
  /** The page shown, and — when the layout shown sits inside its containers (doc/ADR/0009-containers.md) — the chain to it. */
  page: string;
  at?: string | undefined;
  /** Show the page itself (undefined) or the layout at a chain: following a breadcrumb (`useLayoutNavigation().goTo`). */
  onGoTo?: ((at: string | undefined) => unknown) | undefined;
  /**
   * Where one is on the page, and where the open edit changed something (`usePageStructure().place`, or
   * `usePageEditing().place`). A host that gives it keeps ONE edit for the page and all that is inside its widgets, and
   * a step to another layout asks nothing. Without it a step is taken to save the edit first, so the person is asked.
   */
  place?: PagePlace | undefined;
  /** What the page and the inside of a widget are called on screen: undefined for one whose id is to stand there. */
  titleOf?: ((level: LayoutLevel) => string | undefined) | undefined;
  /** Why the last step to another layout was not made (`useLayoutNavigation().held`). */
  held?: HeldMove | undefined;
  /** The layout engines a builder may choose from while the page is empty. */
  engines: readonly string[];
  /** The engine of the shown template — undefined while the page does not resolve. */
  engine: string | undefined;
  engineLock: EngineLock | undefined;
  onSelectEngine: (engine: string) => void;
  editing: boolean;
  pendingChanges: number;
  /**
   * What waits for Save in a ROLE's edit is partly everyone's: what a widget reads or does was changed
   * (`usePageEditing().reachesEveryone`). The strip, Save and what is said after it then say so.
   */
  reachesEveryone?: boolean | undefined;
  /**
   * Whom Save would reach beside those the edit is for: everyone, other roles, other pages (`usePageStructure().reach`,
   * with what is typed in the text; `usePageEditing().reach` for a host without one). It says `reachesEveryone` too.
   */
  reach?: Reach | undefined;
  /** A widget is set up in the form for new ones and not on the page (`usePageEditing().unplaced`): what would leave it out asks first. */
  unplaced?: boolean | undefined;
  editLock: EditLock | undefined;
  /**
   * Why the person's OWN version cannot be changed, whoever the page is seen as now: what is stored of it is not read
   * (`personalDocumentLock`). The page can still be changed for everyone and for a role.
   */
  ownEditLock?: EditLock | undefined;
  onEdit: () => void;
  /**
   * Save the edit. It may return what became of it (`usePageEditing().save`'s outcome): then the bar says "Saved" only
   * when something was, and says it when the save was refused.
   */
  onSave: () => unknown;
  onCancel: () => void;
  /** The overlay as the user wants it; with a lock it is off whatever they want. */
  overlay: boolean;
  overlayLock: OverlayLock | undefined;
  onToggleOverlay: (on: boolean) => void;
  target: EditTarget;
  /**
   * The roles a builder may edit FOR (doc/ADR/0012-roles.md) — every role the
   * application grants, as the host knows them. With `onSelectRole`, the
   * toolbar offers the choice: everyone, or one of them.
   */
  knownRoles?: readonly string[] | undefined;
  /** Edit for a role (its name), or for everyone (undefined). */
  onSelectRole?: ((role: string | undefined) => void) | undefined;
  /**
   * Add a role the application grants: the host puts it where it keeps its
   * roles (the demo: `app.lists.roles`). With it, the toolbar offers an
   * "add a role" field beside the role choice.
   */
  onAddRole?: ((role: string) => void) | undefined;
}

export function usePageToolbar({
  page,
  at,
  onGoTo,
  place,
  titleOf,
  held,
  engines,
  engine,
  engineLock,
  onSelectEngine,
  editing,
  pendingChanges,
  reachesEveryone = false,
  reach,
  unplaced = false,
  editLock,
  ownEditLock,
  onEdit,
  onSave,
  onCancel,
  overlay,
  overlayLock,
  onToggleOverlay,
  target,
  knownRoles,
  onSelectRole,
  onAddRole,
}: PageToolbarInput) {
  /** The role name being typed into "add a role"; empty between additions. */
  const [roleName, setRoleName] = useState("");
  const known = knownRoles ?? [];
  const roleProblem = roleNameProblem(roleName, known);
  const addRole = () => {
    if (onAddRole === undefined || roleProblem !== undefined) return;
    onAddRole(roleName);
    setRoleName("");
  };
  const crumbOf = (level: LayoutLevel): LayoutCrumb => ({
    label: titleOf?.(level) ?? idOf(page, level.at),
    at: level.at,
  });
  /** The page, then one crumb per container down to the layout shown: `Builder / Runs`. */
  const crumbs = [undefined, ...(at === undefined ? [] : chainSteps(at).map((step) => step.at))].map((step) =>
    crumbOf(place?.levels.find((level) => level.at === step) ?? { at: step }),
  );
  const changedIn = place?.changedIn ?? [];
  const elsewhere = changedIn.some((level) => level.at !== at);
  // A host that keeps an edit for each layout tells no place: inside a widget its edit is of what every version has.
  const insideOne: EveryVersion | undefined = at === undefined || !editing || target !== "base" ? undefined : "here";
  // The role edited for is always on offer — also one the host no longer lists: the list shows what is chosen.
  const chosenRole = roleOf(target);
  const roleOptions =
    onSelectRole === undefined
      ? []
      : chosenRole === undefined || known.includes(chosenRole)
        ? known
        : [...known, chosenRole];
  const audienceOptions: AudienceOption[] = [
    {
      value: "me",
      kind: "me",
      ...(overlayLock === undefined ? {} : { lock: overlayLock }),
      ...(ownEditLock === undefined ? {} : { editLock: ownEditLock }),
    },
    { value: "everyone", kind: "everyone" },
    ...roleOptions.map((role): AudienceOption => ({ value: `role:${role}`, kind: "role", role })),
  ];
  /** Choose the audience: the overlay on for me; off, and no role, for everyone; the role's for a role. */
  const chooseAudience = (value: Audience) => {
    const option = audienceOptions.find((candidate) => candidate.value === value);
    if (option === undefined || option.lock !== undefined) return;
    if (option.kind === "me") onToggleOverlay(true);
    else if (option.kind === "role") onSelectRole?.(option.role);
    else {
      onSelectRole?.(undefined);
      onToggleOverlay(false);
    }
  };
  return {
    crumbs,
    goTo: onGoTo,
    /** Whether a step to another layout keeps the open edit; else it saves it on the way, and the person is asked before. */
    keepsEdit: place !== undefined,
    /** Why the last step was not made. */
    held,
    /** The layouts with unsaved changes, the page first — none where all of them are in the one shown, which needs no saying. */
    changedIn: elsewhere ? changedIn.map(crumbOf) : [],
    /** Changes that Save leaves out, because somebody else took the widget they are inside of off the page. */
    lostChanges: place?.lost ?? 0,
    /** Why the edit for everyone cannot be saved as a new version: what it changed is the same in every one of them. */
    everyVersion: place === undefined ? insideOne : place.everyVersion,
    /** The page is seen with another template of the widget than the one whose inside is shown. */
    otherTemplate: place?.levels.at(-1)?.otherTemplate === true,
    /** The layout one was in is not there any more: what it was called; a new object each time. */
    gone: place?.gone,
    goneTitle: place?.gone === undefined ? undefined : crumbOf(place.gone.level).label,
    /** Who the page is customized for: the one choice a person makes, in place of the overlay and the role (ADR-0026). */
    audience: { value: audienceOf(target), options: audienceOptions, choose: chooseAudience },
    /** The engine is still a free choice: the names to offer and the one chosen so far. Absent once locked. */
    engineChoice: engineLock === undefined ? { engines, chosen: engine } : undefined,
    engine,
    engineLock,
    selectEngine: onSelectEngine,
    /** Whether the page resolved to a template: only then is there something to edit. */
    hasPage: engine !== undefined,
    mode: editing ? ("editing" as const) : ("view" as const),
    editing,
    pendingChanges,
    reachesEveryone: reachesEveryone || reach?.everyone === true,
    /** Other roles whose own part of the page was changed, and other pages that show a widget which was. */
    alsoRoles: reach?.roles ?? [],
    alsoPages: reach?.pages ?? [],
    unplaced,
    editLock,
    edit: onEdit,
    save: onSave,
    cancel: onCancel,
    overlay: overlay && overlayLock === undefined,
    overlayLock,
    toggleOverlay: onToggleOverlay,
    target,
    /**
     * The role to edit for, as a choice: the roles on offer and the one
     * chosen (undefined: everyone). Absent when the host lists no roles or
     * takes no choice.
     */
    roleChoice:
      onSelectRole !== undefined && (known.length > 0 || onAddRole !== undefined)
        ? { roles: known, chosen: roleOf(target) }
        : undefined,
    selectRole: onSelectRole,
    /**
     * "Add a role": the name typed, why it cannot be added yet (nothing
     * while the field is empty — an empty field is no mistake), and the
     * act. Absent when the host takes no new roles.
     */
    newRole:
      onAddRole === undefined
        ? undefined
        : {
            name: roleName,
            problem: roleName === "" ? undefined : roleProblem,
            canAdd: roleProblem === undefined,
            change: setRoleName,
            add: addRole,
          },
  };
}

export type PageToolbarState = ReturnType<typeof usePageToolbar>;
