/**
 * The questions before a TEXT is left (doc/ADR/0033-page-structure-as-text.md) — for the page itself, or for the other
 * text of the same edit: a text the page cannot take is dropped, and settings that are typed and not finished go with
 * the widget that the text takes away. Whoever leads away from the text asks them, and nothing is lost before the answer.
 */
import { useCallback } from "react";
import type { ModalFuncProps } from "antd";
import type { PageStructureState } from "@wirework/builder";
import { filled, problemTextAtLine, structureProblemText, type CustomizeTexts } from "./customize-texts";
import type { CustomizeSession } from "./edit-strip";
import { KEEPS } from "./use-save-guard";
import type { CellTitle } from "./widget-words";

export interface TextGuardInput {
  /** `Modal.useModal`'s: where the question appears is the caller's. */
  modal: { confirm: (question: ModalFuncProps) => unknown };
  structure: Pick<PageStructureState, "problem" | "problemLine" | "formLost"> | undefined;
  cells: CustomizeSession["cells"];
  cellTitle: CellTitle;
  texts: CustomizeTexts;
}

export function useTextGuard({ modal, structure, cells, cellTitle, texts }: TextGuardInput) {
  const problem = structure?.problem;
  const line = structure?.problemLine;
  const formLost = structure?.formLost;
  const { labels } = texts;
  // Settings that are not finished are no change, so nothing keeps them where the text takes their widget away.
  const closingForm = useCallback(
    (action: () => void) => {
      if (formLost === undefined) return action();
      const cell = cells?.find(({ key }) => key === formLost);
      void modal.confirm({
        ...KEEPS,
        title: filled(labels.dropFormTitle, { cell: cell === undefined ? formLost : cellTitle(formLost, cell) }),
        content: labels.dropFormText,
        okText: labels.dropFormOk,
        okButtonProps: { danger: true },
        cancelText: labels.keepEditing,
        onOk: action,
      });
    },
    [formLost, cells, cellTitle, modal, labels],
  );
  const leavingText = useCallback(
    (action: () => void) => {
      if (problem === undefined) return closingForm(action);
      void modal.confirm({
        ...KEEPS,
        title: labels.dropTextTitle,
        content:
          line === undefined
            ? structureProblemText(problem, texts)
            : filled(labels.lineSays, { line: String(line), problem: problemTextAtLine(problem, texts) }),
        okText: labels.dropTextOk,
        okButtonProps: { danger: true },
        cancelText: labels.keepEditing,
        onOk: action,
      });
    },
    [problem, line, closingForm, modal, labels, texts],
  );
  return { closingForm, leavingText };
}
