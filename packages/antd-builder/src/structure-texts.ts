/**
 * What an edit says in the text editor and in its comparison (doc/ADR/0033-page-structure-as-text.md): the other text is
 * the SAVED LAYOUT, or the saved page. They are loaded with the editor: here and not among the bar's
 * (customize-texts.ts), which every page downloads. A host gives its own through the same `texts`, in `labels`.
 */
import type { TextLabels } from "@wirework/text-editor";

/**
 * What is said about the place the caret is in: a widget in a sentence or two, and what stands at the caret. What a
 * setting, an input, an event or an action IS comes from the application's catalog, in its author's own words.
 */
export interface PlaceLabels {
  /** A widget in a sentence: what it reads — and changes, where it writes back what somebody picks —, does and holds. */
  readsNothing: string;
  reads: string;
  readsAndChanges: string;
  whenEvent: string;
  runs: string;
  writes: string;
  then: string;
  holdsOne: string;
  holdsMany: string;
  shown: string;
  noDetails: string;
  /** What is not a widget: the page, a role's part of it, a version, what the page does by itself. */
  thePage: string;
  thePageIs: string;
  roleIs: string;
  versionIs: string;
  fixed: string;
  pageVersions: string;
  pageRoles: string;
  pageDoes: string;
  detailsApart: string;
  roleSeesVersion: string;
  roleVersions: string;
  roleWidgets: string;
  roleWidgetsOfVersion: string;
  roleWidgetView: string;
  roleWidgetSettings: string;
  /** Where a widget stands, and which it is. */
  cellId: string;
  cellModel: string;
  cellTemplate: string;
  cellDetails: string;
  cellX: string;
  cellY: string;
  cellW: string;
  cellH: string;
  cellClasses: string;
  /** What it reads, does and is set to — and what of these can be written, where the text offers it. */
  canRead: string;
  canReadNothing: string;
  canHappen: string;
  canHappenNothing: string;
  callIs: string;
  takes: string;
  takesNothing: string;
  writesAt: string;
  writesFrom: string;
  writesValue: string;
  condition: string;
  conditionPath: string;
  conditionIs: string;
  conditionTo: string;
  conditionNot: string;
  conditionAny: string;
  conditionWords: string;
  appears: string;
  disappears: string;
  holdsLayout: string;
  oneOf: string;
  trueOrFalse: string;
  aNumber: string;
  aText: string;
  without: string;
  hasNo: string;
  noAction: string;
  noKind: string;
  /** What stands at a store path now. */
  storedNow: string;
  storedNothing: string;
  storedList: string;
  storedObject: string;
}

export interface StructureLabels extends TextLabels, PlaceLabels {
  /** The switch above the text: its name, what the text can show, a line on each — and why the second one is locked. */
  textShows: string;
  showLayout: string;
  showPage: string;
  layoutHint: string;
  pageHint: string;
  pageOwn: string;
  /** Its code is on the way, or did not arrive; and the button that asks for it again. */
  pageLoading: string;
  pageNotLoaded: string;
  loadAgain: string;
  /** What the text is called, and what is said of its changes, while it is the whole page. */
  pageText: string;
  pageDifference: string;
  pageDifferences: string;
  pageNoDifferences: string;
  pageCompareTitle: string;
  pageComparedSide: string;
  /** The names in the text that are not a widget's; where a widget's details stand; and how many are put away. */
  roleSees: string;
  detailsAbove: string;
  detailsBelow: string;
  widgetPutAway: string;
  widgetsPutAway: string;
}

export const DEFAULT_STRUCTURE_LABELS: Omit<StructureLabels, keyof TextLabels> & Partial<TextLabels> = {
  difference: "{count} difference from the saved layout",
  differences: "{count} differences from the saved layout",
  noDifferences: "Nothing differs from the saved layout",
  compareTitle: "The page's structure, compared with the saved layout",
  comparedSide: "The saved layout — read only",
  textShows: "What the text shows",
  showLayout: "Layout",
  showPage: "Whole page",
  layoutHint: "Which widgets the page has, and where they stand.",
  pageHint: "Each widget with what it reads, what it does and how it is set up.",
  pageOwn:
    "The whole page cannot be changed for yourself: what a widget reads and does is the same for everybody. Customize for everyone or for a role to change it.",
  pageLoading: "The whole page is loading.",
  pageNotLoaded: "The whole page could not be loaded.",
  loadAgain: "Load again",
  pageText: "The whole page",
  pageDifference: "{count} difference from the saved page",
  pageDifferences: "{count} differences from the saved page",
  pageNoDifferences: "Nothing differs from the saved page",
  pageCompareTitle: "The whole page, compared with the saved one",
  pageComparedSide: "The saved page — read only",
  roleSees: "What the {role} role sees",
  detailsAbove: "details above",
  detailsBelow: "details below",
  widgetPutAway: "{count} widget",
  widgetsPutAway: "{count} widgets",
  readsNothing: "Reads nothing.",
  reads: "Reads {paths}.",
  readsAndChanges: "Reads and changes {paths}.",
  whenEvent: "When {event}: {does}.",
  runs: "runs {action}",
  writes: "writes {path}",
  then: ", then ",
  holdsOne: "Holds {count} widget.",
  holdsMany: "Holds {count} widgets.",
  shown: "Shown {condition}.",
  noDetails: "The text does not say what it reads and does.",
  thePage: "The page",
  thePageIs: "Its versions, what each role sees, and every widget with its details.",
  roleIs: "What is different for people with this role.",
  versionIs: "Which widgets it has, and where they stand.",
  fixed: "Cannot be changed here.",
  pageVersions: "The versions of the page.",
  pageRoles: "What people with a role see differently, role by role.",
  pageDoes: "What the page does by itself: {names}.",
  detailsApart: "Details that stand in no widget's place.",
  roleSeesVersion: "Which version of the page this role sees.",
  roleVersions: "Versions of the page that are this role's own.",
  roleWidgets: "What this role sees differently in single widgets.",
  roleWidgetsOfVersion: "What this role sees differently in single widgets, version by version.",
  roleWidgetView: "Which of the widget's details this role sees.",
  roleWidgetSettings: "What is set differently for this role.",
  cellId: "What the page, its roles and people's own versions know this widget by.",
  cellModel: "Where the widget's details are kept. Places that name the same one show the same widget.",
  cellTemplate: "Which of the widget's details are shown here.",
  cellDetails: "What it reads, what it does and how it is set up.",
  cellX: "How many columns there are to its left.",
  cellY: "How many rows there are above it.",
  cellW: "How many columns wide it is.",
  cellH: "How many rows high it is.",
  cellClasses: "The CSS classes of its place.",
  canRead: "The data it reads. It can read: {names}.",
  canReadNothing: "It reads no data.",
  canHappen: "What happens when it is used. It tells: {names}.",
  canHappenNothing: "It tells nothing that something could happen on.",
  callIs: "The action that is run.",
  takes: "What the action is given. It takes: {names}.",
  takesNothing: "The action takes nothing.",
  writesAt: "Where it is written.",
  writesFrom: "Which part of what happened is written: {names}. Without it: all of it.",
  writesValue: "What is written, whatever happened.",
  condition: "The condition under which it is shown.",
  conditionPath: "What the condition looks at.",
  conditionIs: "What has to be so.",
  conditionTo: "What it is compared with.",
  conditionNot: "true: shown unless the condition holds.",
  conditionAny: "It is enough that one of these holds.",
  conditionWords: "The condition in words, with “and”, “or”, “not” and brackets.",
  appears: "How it comes when its condition begins to hold: {names}.",
  disappears: "How it goes when its condition no longer holds: {names}.",
  holdsLayout: "The widgets inside it, and where they stand.",
  oneOf: "One of: {names}.",
  trueOrFalse: "true or false.",
  aNumber: "A number.",
  aText: "A text.",
  without: "Without it: {value}.",
  hasNo: "{kind} has no “{name}”.",
  noAction: "There is no action “{name}”.",
  noKind: "There is no widget of the kind “{name}”.",
  storedNow: "At {path} there is now {value}.",
  storedNothing: "nothing",
  storedList: "a list of {count}",
  storedObject: "an object with {names}",
};
