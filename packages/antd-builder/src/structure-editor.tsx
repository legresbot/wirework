/**
 * The structure's text editor — the module `PageStructure` loads when the text is first shown
 * (doc/ADR/0033-page-structure-as-text.md): the editor of `@wirework/text-editor` in a chunk of its own, so a page nobody
 * customizes costs nothing more (doc/ADR/0018-lazy-widgets.md), with what is said of a layout in it. What the edit did
 * is the edit's to undo, not the text's.
 *
 * Where the edit offers the whole page, a switch above the text shows the layout or the page, with Find for the
 * second: the words that a page is known by are in it and not in its layout. Everything that only the page's text needs
 * comes with this module too, and nowhere else.
 */
import { useCallback, useId, useMemo, useRef } from "react";
import { SearchOutlined } from "@ant-design/icons";
import { Button, Segmented } from "antd";
import type { PageStructureState, StructureView } from "@wirework/builder";
import {
  DEFAULT_TEXT_LABELS,
  TextEditor,
  type TextEditorControls,
  type TextEditorProps,
  type TextPlaces,
} from "@wirework/text-editor/components";
import { problemTextAtLine, structureProblemText, type CustomizeTexts } from "./customize-texts";
import { DEFAULT_STRUCTURE_LABELS, type StructureLabels } from "./structure-texts";
import type { WholePageInput } from "./use-whole-page";
import { WholePage } from "./whole-page";

/** The names a suite drives the editor by: the README's list. */
const TEST_IDS = { text: "page-structure-text", parts: "structure", compared: "structure-compare-saved" };

export interface StructureEditorProps extends Pick<WholePageInput, "structure" | "cellTitle" | "catalog" | "store"> {
  /** The bar's words, and a host's own of the text's. */
  texts: CustomizeTexts;
  labels?: Partial<StructureLabels> | undefined;
  /** The person wants to see the other text: what is typed in this one may be asked about first. */
  onView: (view: StructureView) => void;
}

/** What the edit's text is called and compared with, by what it is. */
const pageWords = (labels: StructureLabels): StructureLabels => ({
  ...labels,
  difference: labels.pageDifference,
  differences: labels.pageDifferences,
  noDifferences: labels.pageNoDifferences,
  compareTitle: labels.pageCompareTitle,
  comparedSide: labels.pageComparedSide,
});

interface SwitchProps {
  structure: Pick<PageStructureState, "view" | "wholePage" | "loadWholePage">;
  labels: StructureLabels;
  onView: (view: StructureView) => void;
  onFind: () => void;
}

function TextSwitch({ structure: { view, wholePage, loadWholePage }, labels, onView, onFind }: SwitchProps) {
  const hintId = useId();
  const why = { own: labels.pageOwn, loading: labels.pageLoading, failed: labels.pageNotLoaded };
  return (
    <div className="ww-structure-switch">
      <Segmented<StructureView>
        value={view}
        onChange={onView}
        options={[
          { value: "layout", label: labels.showLayout },
          { value: "page", label: labels.showPage, disabled: wholePage !== "offered" },
        ]}
        aria-label={labels.textShows}
        aria-describedby={hintId}
        data-testid="structure-view"
      />
      {/* What describes the switch is read out though it is not seen. */}
      <span
        id={hintId}
        className={view === "page" ? "ww-customize-quiet ww-structure-wide" : "ww-customize-quiet"}
        data-testid="structure-view-hint"
      >
        {view === "page"
          ? labels.pageHint
          : wholePage === undefined || wholePage === "offered"
            ? labels.layoutHint
            : why[wholePage]}
      </span>
      {view === "page" ? (
        <Button size="small" icon={<SearchOutlined />} data-testid="structure-find-open" onClick={onFind}>
          {labels.find}
        </Button>
      ) : wholePage === "failed" ? (
        <Button size="small" data-testid="structure-load-again" onClick={loadWholePage}>
          {labels.loadAgain}
        </Button>
      ) : null}
    </div>
  );
}

export default function StructureEditor(props: StructureEditorProps) {
  const { structure, texts, labels: own, cellTitle, catalog, store, onView } = props;
  const labels = useMemo(() => ({ ...DEFAULT_TEXT_LABELS, ...DEFAULT_STRUCTURE_LABELS, ...own }), [own]);
  const ofPage = useMemo(() => pageWords(labels), [labels]);
  const controls = useRef<TextEditorControls>(null);
  const { text, savedText, problem, problemId, change, comparing, stopComparing, view, caretAt } = structure;
  // The widget the caret was put in is the one the other text opens at.
  const onCaret = useCallback<NonNullable<TextPlaces["onCaret"]>>(
    (at, byPerson) => {
      if (byPerson) caretAt(at);
    },
    [caretAt],
  );
  const editor: TextEditorProps = {
    value: text,
    compareWith: savedText,
    onChange: change,
    name: view === "page" ? labels.pageText : texts.labels.structure,
    labels: view === "page" ? ofPage : labels,
    language: "json",
    problem: problem && (view === "page" ? problemTextAtLine : structureProblemText)(problem, texts),
    describedBy: problemId,
    comparison: { open: comparing, onClose: stopComparing },
    comesIntoSight: true,
    undoneByCaller: true,
    testIds: TEST_IDS,
  };
  return (
    <>
      {structure.wholePage === undefined ? null : (
        <TextSwitch structure={structure} labels={labels} onView={onView} onFind={() => controls.current?.find()} />
      )}
      {view === "page" ? (
        <WholePage
          key="page"
          structure={structure}
          texts={texts}
          labels={labels}
          cellTitle={cellTitle}
          catalog={catalog}
          store={store}
          onCaret={onCaret}
          editor={editor}
          controls={controls}
        />
      ) : (
        <TextEditor key="layout" {...editor} places={{ onCaret }} />
      )}
    </>
  );
}
