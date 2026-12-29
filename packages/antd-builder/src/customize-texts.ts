/**
 * Every word the customize bar says (doc/ADR/0026-customization-ux.md) — plain words for what the hooks report as
 * codes, in one place a host translates or rewords. No jargon: the page is the "Original page" or "My version"; a
 * change is for me, for everyone or for a role, and each place that says so has a sentence per audience; a locked
 * control says why in a sentence. What the code calls a VIEW of a page is a VERSION of it in every word here.
 */
import { isPlainObject } from "@wirework/schema";
import { isUnnamedView } from "@wirework/builder";
import type {
  AudienceOption,
  CustomizedPage,
  EditLock,
  LayoutCrumb,
  OverlayLock,
  PageTextFault,
  PageViewChoice,
  PageViewDone,
  PageViewKind,
  StructureProblem,
  ViewProblem,
  ViewsLock,
} from "@wirework/builder";
import type { StructureLabels } from "./structure-texts";

/** A text for each audience: for me, for everyone, for a role — whose name fills `{role}`. */
export type ByAudience = Record<AudienceOption["kind"], string>;

/** What is wrong in the text of the whole page: a name nobody knows by what kind of name it is, everything else by itself. */
export type PageProblem =
  | `unknown-${Extract<PageTextFault, { kind: "unknown" }>["what"]}`
  | Exclude<PageTextFault["kind"], "unknown">
  | "not-json"
  | "fixed-engine"
  | "another-role";

export interface CustomizeTexts {
  /** The button that begins a change, and each entry behind its arrow: they say whose page is changed. */
  customizeFor: ByAudience;
  /** The strip while the page is changed: whose page it is, and who will see it. */
  changing: ByAudience;
  whoSees: ByAudience;
  /** The same inside a widget, whose name fills `{name}` — and that the page is shown with another form of the widget than the one that is changed. */
  changingInside: ByAudience;
  otherForm: ByAudience;
  /** Save, which says once more for whom — and what is said when it is done. */
  saveFor: ByAudience;
  saved: ByAudience;
  /**
   * The same for a ROLE's edit that also changed what a widget reads or does, which is everyone's: in the strip, on
   * Save, after it — and after it is saved as a new view.
   */
  alsoEveryone: { whoSees: string; saveFor: string; saved: string; savedAs: string };
  /**
   * An edit that also changed what other ROLES have for themselves, in the whole page's text: in the strip, behind what
   * Save says — for one of them, for several —, and after it. `{roles}` are their names.
   */
  alsoRoles: { whoSees: string; saveForOne: string; saveFor: string; saved: string };
  /** An edit of a widget that OTHER PAGES show too, by their names, `{pages}`. */
  alsoPages: string;
  /** What follows from a new view, a copy or an imported one: said in its dialog, and once it is there. Empty: nothing to say. */
  newView: ByAudience;
  newViewDone: ByAudience;
  /** A copy for EVERYONE that takes along what was set in a widget, which the page they have now shows, too: before and after it. */
  alsoPage: { whoSees: string; savedAs: string };
  /** Before the name of the view the page is shown in: "Showing", "The admin role sees". */
  showing: ByAudience;
  /** The caption of each group of the view list. */
  groups: Record<PageViewKind, string>;
  /** Who the page can be seen as, and is customized for; `{role}` is filled in. */
  audiences: ByAudience;
  /** One line under each audience it can be customized for: what choosing it means. */
  audienceHints: ByAudience;
  /** Why a control is locked, by reason. */
  editLocks: Record<EditLock, string>;
  overlayLocks: Record<OverlayLock, string>;
  /** Why a submit was refused; `{name}`, `{page}`, `{detail}`, `{cell}` and `{containers}` are filled in. */
  problems: Record<ViewProblem["kind"], string>;
  /** Why the page cannot take its structure as the text says it; `{detail}`, `{engine}` and `{cell}` are filled in. */
  structureProblems: Record<Exclude<StructureProblem["kind"], "in-page">, string>;
  /** … and as the text of the whole page says it, where it says it; `{customize}` is the entry to change it with. */
  pageProblems: Record<PageProblem, string>;
  /** Why the shown view cannot be renamed or deleted though the user may edit: it is not the audience's own. */
  notOwnView: string;
  /** Why an edit for everyone of what is INSIDE a widget is not saved as a new version: there is one such layout, for every version. */
  sharedContent: string;
  /** Said in the text of the whole page once such a layout is among what it changed. */
  insideChanged: string;
  /** … back on the page, once something inside a widget was changed. */
  sharedContentChanged: string;
  /** … when a widget's form took away one of the layouts inside it, a tab. */
  sharedContentTaken: string;
  /** What was just done, said for a moment; `{name}` is filled in. */
  done: Record<PageViewDone["kind"], string>;
  copied: string;
  /** What each dialog says it is for. */
  notes: { share: string; importView: string; exportPage: string; importPage: string; instructions: string };
  /** The entry that adds a role, after the audiences the page can be customized for; the dialog's words are labels. */
  addRole: string;
  /** Every other word on the bar, in its dialogs and in its questions; `{…}` slots are filled in. */
  labels: {
    /** The views nobody named, by what they are to a person: the page everybody starts from, one's own, a role's. */
    originalView: string;
    ownView: string;
    ownViewNumbered: string;
    roleView: string;
    /** The name offered for a copy of a view. */
    copyName: string;
    /** Beside a view that is not one's own while its widgets show what one set in them. */
    changedWidgets: string;
    /**
     * While what is stored of one's own is refused, and can be given up (`CustomizedPage.refused`): in that place, on a
     * page it is refused for; why this page is locked then, and what to press — `{button}` —, on such a page and on
     * another; the press there, and its question; and how the name of a page stands in these sentences' `{pages}`.
     */
    withoutOwn: string;
    refusedHere: string;
    refusedElsewhere: string;
    deleteRefused: string;
    deleteRefusedTitle: string;
    pageName: string;
    /** The way back to the page as it was, and its question: a sentence for each thing that goes, or stays. */
    backToOriginal: string;
    originalTitle: string;
    originalLayout: string;
    originalLayouts: string;
    originalSettings: string;
    originalNamed: string;
    originalNamedSettings: string;
    originalRefused: string;
    originalOthers: string;
    originalKeep: string;
    chooseView: string;
    /** The three dots beside the view — its name for a screen reader; no word is shown. */
    viewActions: string;
    /** The submenu of what is done with the page itself. */
    admin: string;
    /** The submenu that shows the page as somebody else has it — and the way back to one's own. */
    seeAs: string;
    seeMine: string;
    /** The arrow beside "Customize for me": the same for somebody else. */
    customizeOthers: string;
    /** The dialog of "Add a role…", and what is said once the role is there. */
    addRoleTitle: string;
    addRoleButton: string;
    roleAdded: string;
    layout: string;
    chooseLayout: string;
    pageActions: string;
    saveAs: string;
    /** The arrow beside Save — its name for a screen reader —, and what "Save as a new version…" behind it says of the version shown. */
    saveOthers: string;
    saveAsHint: string;
    rename: string;
    share: string;
    importView: string;
    deleteView: string;
    exportPage: string;
    importPage: string;
    /** The instructions for an AI agent: the menu's line, the dialog's title, its text's name, its one choice. */
    exportInstructions: string;
    instructionsTitle: string;
    instructionsText: string;
    instructionsAll: string;
    /**
     * The strip while the page is changed: its name; which version is changed, which one a new version begins with, or
     * which one a role is to see from now on; and the roles that an edit for everyone leaves with their own.
     */
    banner: string;
    changingVersion: string;
    startingFrom: string;
    roleWillSee: string;
    rolesApart: string;
    /**
     * Its counts — and, over the text: of one that is written differently and means the same (other spaces, another
     * order), and of one that is the saved layout while a widget's settings were changed, which are not in the text.
     */
    noChanges: string;
    unsaved: string;
    unsavedMany: string;
    samePage: string;
    unsavedBeside: string;
    /** Changes that Save leaves out: the widget they were made inside of is not on the page any more. */
    lostChange: string;
    lostChanges: string;
    /** What can be done here — in the text (of the page, of what is inside a widget), on the page —; that Save is what keeps it; and which widgets taken out cannot be shown again then. */
    textHint: string;
    /** … while the text is the whole page, in which the widgets can be set up too. */
    wholePageHint: string;
    textHintInside: string;
    dragHint: string;
    saveHint: string;
    goneHint: string;
    /** Its buttons. */
    addWidget: string;
    undo: string;
    redo: string;
    hidden: string;
    discard: string;
    done: string;
    /** Said when Save wrote nothing: it was refused — or what was changed comes to nothing. */
    notSaved: string;
    nothingSaved: string;
    /**
     * The page's structure as text: its name; the strip's ways to it (`showStructure`), from it to the page itself
     * (`goBack`) and to the comparison side by side — the editor's own words are loaded with it (structure-texts.ts) —;
     * and the questions before a text with a problem is dropped, or what is typed and not finished in the settings of a
     * widget the text takes away.
     */
    structure: string;
    showStructure: string;
    goBack: string;
    compare: string;
    dropTextTitle: string;
    dropTextOk: string;
    dropFormTitle: string;
    dropFormText: string;
    dropFormOk: string;
    /**
     * Inside a widget: that one is there, for a screen reader; the button to the layout above; the names on the way down
     * and those in the middle of a long one, for a screen reader. Why a step to another layout was not made — a text with
     * a mistake —, and that the widget one was inside of is gone.
     */
    inside: string;
    backTo: string;
    levels: string;
    levelsBetween: string;
    textHolds: string;
    levelGone: string;
    /** The question before a step that saves: to the layout inside a widget, or back up. */
    saveFirstTitle: string;
    saveFirstText: string;
    /** The question before a widget that is set up and not on the page yet is left out. */
    unplacedTitle: string;
    unplacedText: string;
    unplacedOk: string;
    /** The questions asked before anything is lost. */
    discardTitle: string;
    discardTitleMany: string;
    /** The same where changes are in several layouts, or in another one than is shown: `{places}` is each of them, on the page or inside a widget. */
    discardTitleIn: string;
    discardTitleManyIn: string;
    placePage: string;
    placeInside: string;
    placesAnd: string;
    discardText: string;
    discardOk: string;
    keepEditing: string;
    deleteTitle: string;
    deleteText: string;
    deleteTextUnsaved: string;
    deleteTextUnsavedMany: string;
    /** The name of the bar itself, for a screen reader. */
    section: string;
    deleteOk: string;
    keepIt: string;
    copyFailed: string;
    readFailed: string;
    /** The dialogs. */
    saveAsTitle: string;
    renameTitle: string;
    importViewTitle: string;
    shareTitle: string;
    saveView: string;
    renameView: string;
    importViewButton: string;
    doneButton: string;
    cancel: string;
    close: string;
    copy: string;
    download: string;
    name: string;
    nameOptional: string;
    savedFor: string;
    pasteText: string;
    viewAsFile: string;
    dropView: string;
    exportTitle: string;
    exportFile: string;
    downloadFile: string;
    importTitle: string;
    dropPage: string;
    replacePage: string;
    summary: string;
    none: string;
    /** After a word nobody knows, the one that is nearly the same. */
    didYouMean: string;
    /** Of a mistake that is said at its line in the text: where it is, in the strip; and with what is wrong, in the question before the text is dropped. */
    mistakeInLine: string;
    lineSays: string;
  };
}

/**
 * What the instructions for an AI agent say of how its answer goes back into the application, and in what form it
 * is wanted — Markdown, written INTO the instructions: a host gives it to `usePageInstructions` as `handBack`. It
 * is here because it names this bar's own menu; it is no text of the bar's (the bar never shows it), so a host
 * with a menu worded otherwise writes its own.
 */
export const AI_HAND_BACK =
  'Answer with the WHOLE page file, changed and complete, in one `json` code block a program can read — never a fragment, never "the rest is unchanged" — and, outside the block, a line or two on what you changed and anything the request needs that the catalog does not have. An administrator of the application brings the file back under **⋯ → Admin → Import full page…**. It then REPLACES the shared page — every view, what every role sees, the widgets — after the application has checked it: a file that would not work is refused, with the reason. People\'s personal views are kept.';

export const DEFAULT_CUSTOMIZE_TEXTS: CustomizeTexts = {
  customizeFor: { me: "Customize for me", everyone: "Customize for everyone", role: "Customize for the {role} role" },
  changing: {
    me: "You are changing this page for yourself.",
    everyone: "You are changing this page for everyone.",
    role: "You are changing this page for everybody with the {role} role.",
  },
  changingInside: {
    me: "You are changing what is inside “{name}” for yourself.",
    everyone: "You are changing what is inside “{name}” for everyone.",
    role: "You are changing what is inside “{name}” for everybody with the {role} role.",
  },
  otherForm: {
    me: "Your page shows another form of “{name}”: what you change here is not seen there.",
    everyone: "The page shows another form of “{name}”: what you change here is not seen there.",
    role: "The {role} role sees another form of “{name}”: what you change here is not seen there.",
  },
  whoSees: {
    me: "Nobody else will see it.",
    // Who does not: whoever has a version of their own, or of a role above, or chose another view. Their LAYOUT stays —
    // what was set in a widget is every version's (doc/ADR/0006-page-views.md) and reaches them too, but for a widget
    // they set up themselves: their form saved every setting of it, not only the one they changed.
    everyone:
      "They see it once you save. Other versions, such as people's own, keep their layout, but get new words and settings of widgets they have not set up themselves.",
    role: "They see it once you save. Other versions, such as people's own, keep their layout, but get new words and settings of widgets they have not set up themselves.",
  },
  saveFor: { me: "Save for me", everyone: "Save for everyone", role: "Save for the {role} role" },
  saved: {
    me: "Saved. Only you see the page like this.",
    everyone: "Saved. This is now everyone's page.",
    role: "Saved. This is now the page of the {role} role.",
  },
  alsoEveryone: {
    whoSees: "You also changed what a widget reads or does: that changes for everyone.",
    saveFor: "Save for the {role} role and everyone",
    saved: "Saved for the {role} role. What a widget reads or does is changed for everyone.",
    savedAs: "What a widget reads or does is changed for everyone.",
  },
  alsoRoles: {
    whoSees: "You also changed what these roles see: {roles}.",
    saveForOne: "and the {roles} role",
    saveFor: "and the roles {roles}",
    saved: "What these roles see is changed too: {roles}.",
  },
  alsoPages: "A widget you changed is on other pages too and changes there: {pages}.",
  newView: {
    me: "",
    everyone: "It goes into everybody's list, where each person can choose it.",
    role: "Everybody with the {role} role gets it at once, unless they use another version.",
  },
  newViewDone: {
    me: "",
    everyone: "Everybody finds it in their list.",
    role: "This is now the page of the {role} role.",
  },
  alsoPage: {
    whoSees: "What you changed in a widget also changes on the page everybody has now.",
    savedAs: "What you changed in a widget is on everyone's page now.",
  },
  showing: { me: "Showing", everyone: "Showing everyone's page", role: "The {role} role sees" },
  groups: { base: "For everyone", role: "For a role", user: "Only yours" },
  audiences: { me: "Only me", everyone: "Everyone", role: "Role: {role}" },
  audienceHints: {
    me: "Your own layout — nobody else sees it",
    everyone: "The shared page everybody starts from",
    role: "Everybody who has the role {role}",
  },
  editLocks: {
    permission: "Your permissions do not include editing pages",
    loading: "Whether you may edit pages is not known yet",
    "newer-data": "Saved by a newer version of the application — it is kept as it is and cannot be changed here",
    "refused-data":
      "Your own version could not be used — it is kept as it is and cannot be changed here. The page shows without it.",
  },
  overlayLocks: { "no-widgets": "Add a widget first — there is nothing to personalize yet" },
  problems: {
    "empty-name": "Give the version a name",
    "dotted-name": "A version's name cannot contain a dot",
    "name-taken": 'There is already a version named "{name}"',
    "reserved-name": "The page uses the name “{name}” itself. Give it another name",
    "not-a-view": "This is not a version of a Wirework page: {detail}",
    "other-page": 'This version is for the page "{page}"',
    "invalid-template": "The layout cannot be used here: {detail}",
    "not-a-layout": "This file holds more than a layout, so it is not imported: {detail}",
    "foreign-cell":
      'This page does not have the widget "{cell}" there for you, or not in this form. A version arranges the widgets of the page and brings none of its own, so it is not imported.',
    "inner-layouts":
      "This version has its own layouts inside {containers}, and a version made for everyone cannot keep them. Choose “Only me” or a role under ⋯ → See the page as, then import it.",
    permission: "Your permissions do not include editing pages",
    "unsaved-changes": "Save or discard your changes first",
    refused: "Nothing was changed: this page cannot be changed now",
    "no-view": "There is no version on screen to use",
  },
  structureProblems: {
    "not-json": "The text is not valid JSON: {detail}",
    "invalid-layout": "The layout cannot be used here: {detail}",
    "unknown-key":
      "This layout has no place for “{key}”, so it would be lost. Check how it is written, or take it out.",
    "page-changed":
      "The page was changed since you began this text, and saving it would undo that. Copy what you need, then choose Undo: the text begins again from the page as it is now.",
    "other-engine": "The page's layout engine cannot be changed here: keep “engine” as {engine}",
    "broken-cell": "The cell “{cell}” would not work: {detail}",
    "foreign-cell":
      "The page does not have the cell “{cell}” here for you, or not in this form. Your own version can move, resize and leave out what the page has, and brings nothing of its own.",
  },
  pageProblems: {
    "unknown-word": "There is nothing called “{name}” here.",
    "unknown-widget": "There is no kind of widget called “{name}”.",
    "unknown-engine": "There is no layout engine “{name}”.",
    "unknown-action": "There is no action “{name}”.",
    "unknown-event": "This widget never tells “{name}”.",
    "unknown-input": "This widget does not read “{name}”.",
    "unknown-field": "“{name}” does not come with this event.",
    "unknown-condition": "There is no condition “{name}”.",
    "unknown-appearance": "There is no way to appear called “{name}”.",
    "unknown-version": "This page has no version “{name}”.",
    "unknown-role": "There is no role “{name}”.",
    choice: "This is one of {choices}.",
    "no-details": "Nothing says what this widget is. Give it its details here, under “templates”.",
    "no-template": "This widget has no details called “{name}”, only {has}.",
    "two-details":
      "Two places show this widget (the same “model”) and say different things. Give the new one a “model” of its own.",
    "of-page": "“{name}” is only for the page “{page}”.",
    "same-id": "There is another “{id}” in this layout. Each widget needs an id of its own.",
    unused: "No widget of this page uses these details.",
    "details-elsewhere": "Details are not read here. Put them under “widgets”, at the end.",
    empty: "Something has to stand between the quotes here.",
    "no-path": "A path is names with a dot between them, such as “demo.counter”.",
    "not-json":
      "The text is not complete here: a comma, a colon, a quote or a bracket is missing, or there is one too many.",
    refused: "This cannot be used here: {detail}",
    fixed: "“{what}” cannot be changed here. It has to be {is}.",
    "fixed-engine": "The layout engine of a page with widgets cannot be changed. It has to be {is}.",
    "not-yours": "Everyone sees this. To change it, save or discard first, then choose “{customize}”.",
    "another-role":
      "People with the {role} role see this. To change it, save or discard first, then choose “{customize}”.",
    twice: "“{name}” stands twice here. Take one of the two out.",
    "details-gone": "The details of this widget are gone. Choose Undo to have them back, or take the whole widget out.",
  },
  notOwnView: "Only versions made for this audience can be renamed or deleted — save a copy to change this one",
  sharedContent: "What is inside a card is the same in every version for everyone. Use Save.",
  insideChanged: "What you changed inside a card changes in every version.",
  sharedContentChanged: "You changed what is inside a card. That is the same in every version for everyone. Use Save.",
  sharedContentTaken: "You took a tab or a panel away. It would be gone in every version for everyone. Use Save.",
  done: {
    "save-as": "Saved the version “{name}”",
    rename: "Renamed the version to “{name}”",
    import: "Imported the version “{name}”",
    delete: "Deleted the version “{name}”",
    original: "This is the original page again",
    released: "Deleted. You can change this page for yourself again",
  },
  copied: "Copied to the clipboard",
  notes: {
    share:
      "Anyone who opens this page can import this file under ⋯ → Import a version… It holds the layout — the page's and the ones inside its cards and tabs — and none of your other settings.",
    importView: "Drop the file of a version shared from this page, or paste its text.",
    exportPage:
      "The whole shared page as one file — its versions, what every role sees and the widgets inside its cards. Hand it to a developer to put in the application's source. People's own versions are not in it.",
    importPage:
      "Drop a page file exported from this page, or paste its text. It REPLACES the whole shared page — its versions, what every role sees and its widgets. People's own versions are kept.",
    instructions:
      "Give this text to an AI assistant, with what you want changed on this page. It says how a page works, what this application has, and holds this page as it is now. The assistant answers with a page file: bring it back under ⋯ → Admin → Import full page…, which checks it before anything changes.",
  },
  addRole: "Add a role…",
  labels: {
    originalView: "Original page",
    ownView: "My version",
    ownViewNumbered: "My version {number}",
    roleView: "Page of the {role} role",
    copyName: "{name} copy",
    changedWidgets: "with your changes to its widgets",
    withoutOwn: "without your own version",
    refusedHere:
      "Your own version of this page cannot be used. To change the page again, choose “{button}”. That deletes your version.",
    refusedElsewhere:
      "What is stored for you on {pages} cannot be used. To change this page again, choose “{button}”. Nothing else is deleted.",
    deleteRefused: "Delete what cannot be used",
    deleteRefusedTitle: "Delete what cannot be used?",
    pageName: "“{page}”",
    backToOriginal: "Back to the original",
    originalTitle: "Go back to the original page?",
    originalLayout: "What you moved, resized or hid on this page is taken away.",
    originalLayouts: "Your versions without a name are deleted: {names}.",
    originalSettings: "What you set in its widgets is taken away.",
    originalNamed: "What you saved under a name stays in the list: {names}.",
    originalNamedSettings:
      "What you saved under a name stays in the list and keeps its layout, but loses what you set in its widgets: {names}.",
    originalRefused:
      "What is stored for you on {pages} cannot be used. All of it is deleted, also what you saved under a name. What is stored for you on your other pages stays as it is.",
    originalOthers: "Nobody else is affected.",
    originalKeep: "Keep my version",
    chooseView: "Choose a version…",
    viewActions: "More actions",
    admin: "Admin",
    seeAs: "See the page as",
    seeMine: "Show my page",
    customizeOthers: "Customize for somebody else",
    addRoleTitle: "Add a role",
    addRoleButton: "Add",
    roleAdded: "The role “{name}” is in the list now",
    layout: "Layout",
    chooseLayout: "Choose a layout…",
    pageActions: "Page actions",
    saveAs: "Save as a new version…",
    saveOthers: "Other ways to save",
    saveAsHint: "You give it a name. “{name}” keeps its layout. What you set in a widget changes in every version.",
    rename: "Rename…",
    share: "Share as a file…",
    importView: "Import a version…",
    deleteView: "Delete version…",
    exportPage: "Export full page…",
    importPage: "Import full page…",
    exportInstructions: "Export AI instructions…",
    instructionsTitle: "Instructions for an AI assistant",
    instructionsText: "The instructions",
    instructionsAll: "Describe every widget of the application, not only the ones on this page",
    banner: "Changing this page",
    changingVersion: "Version: {name}",
    startingFrom: "Starting from “{name}”. A changed layout becomes a new version.",
    roleWillSee: "The {role} role will see “{name}”.",
    rolesApart: "Roles with a version of their own: {roles}.",
    noChanges: "No changes yet.",
    unsaved: "{count} change, not saved yet.",
    unsavedMany: "{count} changes, not saved yet.",
    lostChange: "{count} change cannot be saved: the widget it was made in is not on the page any more.",
    lostChanges: "{count} changes cannot be saved: the widgets they were made in are not on the page any more.",
    samePage: "The text differs, the page does not.",
    unsavedBeside: "Settings of a widget, not saved yet.",
    textHint: "Below is what the page is made of. To move, resize or set up its widgets, choose “Visual editor”.",
    wholePageHint:
      "Below is the whole page, with what its widgets are set to. To change it by sight, choose “Visual editor”.",
    textHintInside: "Below is what is inside “{name}”. To move, resize or set up its widgets, choose “Visual editor”.",
    dragHint: "Drag a widget by its name to move it, by the mark in its corner to resize it.",
    saveHint: "Nothing is kept until you save.",
    goneHint: "After that, this cannot be shown again: {names}.",
    addWidget: "Add a widget",
    undo: "Undo",
    redo: "Redo",
    hidden: "Hidden ({count})",
    discard: "Discard",
    done: "Done",
    notSaved: "Not saved: this page cannot be changed now.",
    nothingSaved: "Nothing to save: the page is as it was.",
    structure: "The page's structure",
    showStructure: "Text editor",
    goBack: "Visual editor",
    compare: "Compare side by side",
    mistakeInLine: "A mistake in line {line}.",
    lineSays: "Line {line}: {problem}",
    dropTextTitle: "Discard what you changed in the text?",
    dropTextOk: "Discard the text",
    dropFormTitle: "Close the settings of “{cell}”?",
    dropFormText:
      "The text removes this widget or makes another of it. What you typed in its settings is not finished, so it would be lost.",
    dropFormOk: "Close the settings",
    inside: "Inside “{name}”",
    backTo: "Back to {name}",
    levels: "Where you are on this page",
    levelsBetween: "The levels between",
    textHolds: "The text has a mistake. Correct it, or undo it, before you go on.",
    levelGone: "“{name}” is not on this page any more. You are back on “{to}”.",
    saveFirstTitle: "Save what you changed before you go on?",
    saveFirstText: "Each layout is saved by itself, and you are about to leave this one.",
    unplacedTitle: "Leave the new widget out?",
    unplacedText: "The widget you set up is not on the page yet. Add it first, or what you filled in is lost.",
    unplacedOk: "Leave it out",
    discardTitle: "Discard {count} unsaved change?",
    discardTitleMany: "Discard {count} unsaved changes?",
    discardTitleIn: "Discard {count} unsaved change {places}?",
    discardTitleManyIn: "Discard {count} unsaved changes {places}?",
    placePage: "on {name}",
    placeInside: "inside “{name}”",
    placesAnd: "{places} and {last}",
    discardText: "You are changing this page. Save first to keep what you changed.",
    discardOk: "Discard changes",
    keepEditing: "Keep editing",
    deleteTitle: "Delete the version “{name}”?",
    deleteText: "The page goes back to its default version. This cannot be undone.",
    deleteTextUnsaved:
      "The page goes back to its default version, and the {count} unsaved change of your open edit is discarded. This cannot be undone.",
    deleteTextUnsavedMany:
      "The page goes back to its default version, and the {count} unsaved changes of your open edit are discarded. This cannot be undone.",
    section: "Customize this page",
    deleteOk: "Delete version",
    keepIt: "Keep it",
    copyFailed: "The browser did not let the page copy — select the text and copy it",
    readFailed: "The file could not be read — paste its text instead",
    saveAsTitle: "Save as a new version",
    renameTitle: "Rename the version",
    importViewTitle: "Import a version",
    shareTitle: "Share “{name}”",
    saveView: "Save version",
    renameView: "Rename",
    importViewButton: "Import version",
    doneButton: "Done",
    cancel: "Cancel",
    close: "Close",
    copy: "Copy",
    download: "Download",
    name: "Name",
    nameOptional: "Name (optional — the file's own by default)",
    savedFor: "Saved for: {audience}",
    pasteText: "…or paste the file's text",
    viewAsFile: "The version as a file",
    dropView: "Drop the file of a version here, or click to choose one",
    exportTitle: "Export the page",
    exportFile: "The page file",
    downloadFile: "Download {file}",
    importTitle: "Import a page file",
    dropPage: "Drop a page file here, or click to choose one",
    replacePage: "Replace the shared page",
    summary: "Versions: {views} · roles: {roles} · widget templates: {widgets}",
    none: "none",
    didYouMean: "Did you mean “{name}”?",
  },
};

/** Words the bar no longer says: a host that still gives them builds as before, and they are not used. */
type RetiredTexts = {
  kinds?: Partial<Record<PageViewKind, string>>;
  viewsLocks?: Partial<Record<ViewsLock, string>>;
  labels?: Partial<
    Record<
      | "view"
      | "audience"
      | "audienceViewOnly"
      | "engineTip"
      | "edit"
      | "editingView"
      | "editingLayout"
      | "seenBy"
      | "makesCopy"
      | "saveChanges",
      string
    >
  >;
};

/**
 * What a host may give: any of the texts — and of a group of them, as the labels, any one by one, the text editor's
 * among them.
 */
export type CustomizeTextsInput = RetiredTexts & { labels?: Partial<StructureLabels> } & {
  [Key in keyof CustomizeTexts]?: CustomizeTexts[Key] extends string ? string : Partial<CustomizeTexts[Key]>;
};

/**
 * The texts, with a host's own laid over the defaults, each group word by word: a host that worded a group before
 * the bar had a word more keeps its own and says that one as the default does.
 */
export function textsOf(own: CustomizeTextsInput | undefined): CustomizeTexts {
  const given: Record<string, unknown> = own ?? {};
  const laid = Object.entries(DEFAULT_CUSTOMIZE_TEXTS).map(([key, words]: [string, unknown]) => {
    const mine = given[key];
    return [key, isPlainObject(words) && isPlainObject(mine) ? { ...words, ...mine } : (mine ?? words)];
  });
  // Every key is the defaults', and what is laid over a word is a word: the input's type says so.
  return Object.fromEntries(laid) as CustomizeTexts;
}

/**
 * A count's words: "1 change, not saved yet.", "3 changes, not saved yet." — and "Changes, not saved yet." for some,
 * how many not said: while the page is shown as text, what differs there is counted, and a second number beside that
 * one would contradict it.
 */
export const counted = (count: number | undefined, one: string, many: string): string => {
  if (count !== undefined) return filled(count === 1 ? one : many, { count: String(count) });
  const some = many.replace(/\{count\}\s*/, "");
  return some.charAt(0).toUpperCase() + some.slice(1);
};

/** The layouts with unsaved changes as a question names them: "on Settings and inside “Preferences”". */
export function placesText(places: readonly LayoutCrumb[], { labels }: CustomizeTexts): string {
  const names = places.map(({ at, label }) =>
    filled(at === undefined ? labels.placePage : labels.placeInside, { name: label }),
  );
  const last = names.at(-1) ?? "";
  return names.length < 2 ? last : filled(labels.placesAnd, { places: names.slice(0, -1).join(", "), last });
}

/** A text for the audience given, its role filled in. */
export const forAudience = (words: ByAudience, { kind, role }: Pick<AudienceOption, "kind" | "role">): string =>
  filled(words[kind], { role: role ?? "" });

/**
 * A view by what it is to a person. The names an edit gives — "default", "my-own", a role's — are the application's
 * own words; a name somebody typed is said as they typed it.
 */
export function viewTitle(view: PageViewChoice, { labels }: CustomizeTexts): string {
  if (view.kind === "base" && view.name === "default") return labels.originalView;
  if (view.kind === "role" && view.name === view.role) return filled(labels.roleView, { role: view.role });
  if (view.kind !== "user" || !isUnnamedView(view.name)) return view.name;
  const number = /-(\d+)$/.exec(view.name)?.[1];
  return number === undefined ? labels.ownView : filled(labels.ownViewNumbered, { number });
}

const literal = (text: string): string => text.replace(/[\\^$.*+?()[\]{}|]/g, "\\$&");

/**
 * Whether a name is one of those the page itself says for a view nobody named — "Original page", "My version 2", "Page
 * of the qa role" —, however its letters are written: a view called so by a person could not be told from it. In the
 * place of a number stands a number and nothing else: "My version copy", the name offered for a copy, is free.
 */
export function isViewTitle(name: string, { labels }: CustomizeTexts): boolean {
  const { originalView, ownView, ownViewNumbered, roleView } = labels;
  return [originalView, ownView, ownViewNumbered, roleView].some((words) => {
    // Split by its slots, a text has their names at every second place.
    const parts = words
      .split(/\{(\w+)\}/)
      .map((part, at) => (at % 2 === 0 ? literal(part) : part === "number" ? "\\d+" : "\\S+"));
    return new RegExp(`^${parts.join("")}$`, "iu").test(name);
  });
}

/**
 * The words while what is stored for the person is refused and they can give it up: every place that says why the page
 * is locked says what to press, and the pages that lose what is stored are named — by the title the host has for them.
 */
export function textsWhileRefused(
  texts: CustomizeTexts,
  refused: CustomizedPage["refused"],
  pageTitle: ((page: string) => string | undefined) | undefined,
): CustomizeTexts {
  if (refused === undefined) return texts;
  const { editLocks, labels } = texts;
  const pages = refused.pages.map((page) => filled(labels.pageName, { page: pageTitle?.(page) ?? page })).join(", ");
  const lock = refused.here
    ? filled(labels.refusedHere, { button: labels.backToOriginal })
    : filled(labels.refusedElsewhere, { pages, button: labels.deleteRefused });
  return {
    ...texts,
    editLocks: { ...editLocks, "refused-data": lock },
    labels: { ...labels, originalRefused: filled(labels.originalRefused, { pages }) },
  };
}

/** What "Back to the original" takes away and what it leaves, a sentence each. */
export function originalTexts({ settings, unnamed, named, refused }: CustomizedPage, texts: CustomizeTexts): string[] {
  const { labels } = texts;
  if (refused) return [labels.originalRefused, labels.originalOthers];
  const names = (views: readonly string[]) => views.map((name) => viewTitle({ name, kind: "user" }, texts)).join(", ");
  return [
    ...(unnamed.length === 0 ? [] : [labels.originalLayout]),
    ...(unnamed.length < 2 ? [] : [filled(labels.originalLayouts, { names: names(unnamed) })]),
    ...(settings ? [labels.originalSettings] : []),
    ...(named.length === 0
      ? []
      : [filled(settings ? labels.originalNamedSettings : labels.originalNamed, { names: names(named) })]),
    labels.originalOthers,
  ];
}

/** A text with its `{fact}` slots filled from the facts given. */
export const filled = (text: string, facts: Record<string, string>): string =>
  text.replace(/\{(\w+)\}/g, (slot, key: string) => facts[key] ?? slot);

/** A problem's fact as words: a word as it is, a list of them with commas between — nothing else is said. */
const factText = (fact: unknown): string | undefined =>
  typeof fact === "string" ? fact : Array.isArray(fact) ? fact.join(", ") : undefined;

/** A problem's own facts filled into its words. */
function problemWords(words: string, problem: ViewProblem | StructureProblem | PageTextFault): string {
  const facts: Record<string, string> = Object.fromEntries(
    Object.entries(problem).flatMap(([name, fact]: [string, unknown]) => {
      const text = name === "kind" ? undefined : factText(fact);
      return text === undefined ? [] : [[name, text]];
    }),
  );
  return filled(words, facts);
}

/** The words for a refusal. */
export const viewProblemText = (problem: ViewProblem, texts: CustomizeTexts): string =>
  problemWords(texts.problems[problem.kind], problem);

/** What is wrong in the text of the whole page. */
function pageProblemText(fault: PageTextFault, { pageProblems, customizeFor, labels }: CustomizeTexts): string {
  switch (fault.kind) {
    case "unknown": {
      const words = problemWords(pageProblems[`unknown-${fault.what}`], fault);
      return fault.near === undefined ? words : `${words} ${filled(labels.didYouMean, { name: fault.near })}`;
    }
    case "fixed":
      return filled(pageProblems[fault.what === "engine" ? "fixed-engine" : "fixed"], {
        what: fault.what,
        is: JSON.stringify(fault.is) ?? labels.none,
      });
    case "not-yours": {
      const { role } = fault;
      if (role === undefined) return filled(pageProblems["not-yours"], { customize: customizeFor.everyone });
      const customize = forAudience(customizeFor, { kind: "role", role });
      return filled(pageProblems["another-role"], { role, customize });
    }
    default:
      return problemWords(pageProblems[fault.kind], fault);
  }
}

/**
 * The words for a text of the whole page, at the line that is wrong: of one that is no JSON they say what may be missing
 * there. The parser's own words help where no line is known (`structureProblemText`).
 */
export const problemTextAtLine = (problem: StructureProblem, texts: CustomizeTexts): string =>
  problem.kind === "not-json" ? texts.pageProblems["not-json"] : structureProblemText(problem, texts);

/** The words for a text the page cannot take. */
export const structureProblemText = (problem: StructureProblem, texts: CustomizeTexts): string =>
  problem.kind === "in-page"
    ? pageProblemText(problem.fault, texts)
    : problemWords(texts.structureProblems[problem.kind], problem);
