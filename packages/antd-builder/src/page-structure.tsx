/**
 * The page's STRUCTURE as text, in the page's place — render-only (doc/ADR/0033-page-structure-as-text.md): while
 * the open edit shows the text (`usePageStructure`'s `open`) a CodeMirror editor stands where the page is; its
 * buttons — Copy, Compare side by side, Visual editor (the page itself), and the edit's own Undo, Discard and Save —
 * are in the bar's strip above it. Beside it, given the edit session, stand the page's widgets by their names, to hide
 * and to show again (structure-list.tsx).
 *
 * The page is its children — with whatever else a host shows only beside the page, such as the form that adds a
 * widget —, and STAYS under the text, unseen: its widgets keep what they loaded, a form what was typed, and nothing
 * is asked for again when the person goes back. It keeps its width too, so a layout that measures itself has nothing
 * to redo.
 */
import { useMemo, type ReactNode } from "react";
import { lazyComponent } from "@wirework/react";
import type { PageStructureState } from "@wirework/builder";
import { structureProblemText, textsOf, type CustomizeTextsInput } from "./customize-texts";
import { StructureList } from "./structure-list";
import { useFind, type StructureListSession } from "./use-structure-list";
import { cellTitle as titleOfCell, type CellTitle } from "./widget-words";

const StructureEditor = lazyComponent(() => import("./structure-editor"), {
  name: "structure editor",
  minHeight: "24rem",
});

export interface PageStructureProps {
  structure: PageStructureState;
  /** The edit session (`usePageEditing`): with it the page's widgets are listed beside the text. */
  session?: StructureListSession | undefined;
  /** What a widget is called in that list; what it says on the page when absent (`cellTitle`). */
  cellTitle?: CellTitle | undefined;
  /** The words, over the defaults (English) — the ones the bar is given. */
  texts?: CustomizeTextsInput | undefined;
  /** The page, and what stands beside it only while it is seen. */
  children: ReactNode;
}

export function PageStructure({ structure, session, cellTitle = titleOfCell, texts, children }: PageStructureProps) {
  const words = useMemo(() => textsOf(texts), [texts]);
  const { labels } = words;
  const { open, text, savedText, problem, problemId, change, comparing, stopComparing } = structure;
  const { find, onFind } = useFind(open);
  return (
    <>
      {open ? (
        <section className="ww-structure" aria-label={labels.structure} data-testid="page-structure">
          {session === undefined ? null : (
            <StructureList
              session={session}
              structure={structure}
              cellTitle={cellTitle}
              onFind={onFind}
              texts={words}
            />
          )}
          <StructureEditor
            value={text}
            saved={savedText}
            onChange={change}
            name={labels.structure}
            labels={texts?.labels}
            problem={problem === undefined ? undefined : structureProblemText(problem, words)}
            describedBy={problemId}
            find={find}
            comparing={comparing}
            onStopComparing={stopComparing}
          />
        </section>
      ) : null}
      <div className={open ? "ww-structure-page" : ""} inert={open} data-testid="page-structure-page">
        {children}
      </div>
    </>
  );
}
