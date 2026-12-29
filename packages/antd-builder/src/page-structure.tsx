/**
 * The page's STRUCTURE as text, in the page's place — render-only (doc/ADR/0033-page-structure-as-text.md): while
 * the open edit shows the text (`usePageStructure`'s `open`) the text editor stands where the page is; its
 * buttons — Copy, Compare side by side, Visual editor (the page itself), and the edit's own Undo, Discard and Save —
 * are in the bar's strip above it. The editor is a chunk of its own (structure-editor.tsx).
 *
 * The page is its children — with whatever else a host shows only beside the page, such as the form that adds a
 * widget —, and STAYS under the text, unseen: its widgets keep what they loaded, a form what was typed, and nothing
 * is asked for again when the person goes back. It keeps its width too, so a layout that measures itself has nothing
 * to redo.
 */
import { useMemo, type ReactNode } from "react";
import { Modal } from "antd";
import type { Catalog } from "@wirework/engine";
import { lazyComponent } from "@wirework/react";
import type { ReadableStore } from "@wirework/schema";
import type { PageStructureState } from "@wirework/builder";
import { textsOf, type CustomizeTextsInput } from "./customize-texts";
import type { CustomizeSession } from "./edit-strip";
import { PageUnseen } from "./page-unseen";
import { useTextGuard } from "./use-text-guard";
import { cellTitle as titleOfCell, type CellTitle } from "./widget-words";

const StructureEditor = lazyComponent(() => import("./structure-editor"), {
  name: "structure editor",
  failed: "The text editor could not be loaded.",
  minHeight: "24rem",
});

export interface PageStructureProps {
  structure: PageStructureState;
  /** The words, over the defaults (English) — the ones the bar is given. */
  texts?: CustomizeTextsInput | undefined;
  /** The edit session, as the bar is given it. */
  session?: Pick<CustomizeSession, "cells"> | undefined;
  /** What a widget is called; what it says on the page when absent (`cellTitle`). */
  cellTitle?: CellTitle | undefined;
  /**
   * What the application has (`describeCatalog`), asked for when the whole page is shown: it says what a setting, an
   * input, an event and an action are, where the caret is.
   */
  catalog?: (() => Catalog) | undefined;
  /** The page's store: what stands at a path is said with the path. */
  store?: ReadableStore | undefined;
  /** The page, and what stands beside it only while it is seen. */
  children: ReactNode;
}

export function PageStructure(props: PageStructureProps) {
  const { structure, texts, session, cellTitle = titleOfCell, catalog, store, children } = props;
  const words = useMemo(() => textsOf(texts), [texts]);
  const { labels } = words;
  const { open, showView } = structure;
  const [modal, question] = Modal.useModal();
  const { leavingText } = useTextGuard({ modal, structure, cells: session?.cells, cellTitle, texts: words });
  return (
    <>
      {question}
      {open ? (
        <section className="ww-structure" aria-label={labels.structure} data-testid="page-structure">
          <StructureEditor
            structure={structure}
            texts={words}
            labels={texts?.labels}
            cellTitle={cellTitle}
            catalog={catalog}
            store={store}
            onView={(view) => leavingText(() => showView(view))}
          />
        </section>
      ) : null}
      <div className={open ? "ww-structure-page" : ""} inert={open} data-testid="page-structure-page">
        <PageUnseen value={open}>{children}</PageUnseen>
      </div>
    </>
  );
}
