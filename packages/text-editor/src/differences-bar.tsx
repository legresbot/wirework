/**
 * Above a text that is compared: to the difference before and after, back again what was undone last, how many there
 * are, and the way to see the two side by side — render-only, logic in use-differences. All of it is always there, on one line and of one height, whatever
 * is typed: a button that has nothing to do says so and stays, with the keyboard on it if it was.
 */
import type { ReactNode, Ref } from "react";
import { ArrowDownOutlined, ArrowUpOutlined, DiffOutlined, RollbackOutlined } from "@ant-design/icons";
import { Button } from "antd";
import { filled, type TextLabels } from "./labels";
import type { Differences } from "./marks";
import type { DifferencesState } from "./use-differences";

export interface DifferencesBarProps extends Pick<DifferencesState, "actions" | "bringBackButton"> {
  /** What a test finds the count by, and how the ids of the buttons begin. */
  testIds: { count: string; parts: string };
  /** Undefined until there is something to count. */
  differences: Differences | undefined;
  /** What is said in the place of the count, where there is nothing to compare. */
  nothing?: string | undefined;
  labels: TextLabels;
  /** Opens the comparison side by side; without it there is no button for it here. */
  onCompare?: (() => void) | undefined;
}

/** Until the text is drawn: its place, with nothing in it to go to. */
const NONE_YET: Differences = { count: 0, current: undefined, undone: false };

const saidOf = ({ count, current }: Differences, labels: TextLabels): string => {
  if (count === 0) return labels.noDifferences;
  const facts = { count: String(count) };
  if (current !== undefined) return filled(labels.differenceAt, { ...facts, current: String(current) });
  return filled(count === 1 ? labels.difference : labels.differences, facts);
};

interface ActionProps {
  testId: string;
  icon: ReactNode;
  label: string;
  /** What it does, where its word alone does not say it. */
  hint?: string | undefined;
  off: boolean;
  onClick: () => void;
  ref?: Ref<HTMLButtonElement>;
  /** In a bar with one button more its word is the first to go. */
  arrow?: boolean;
}

/** Off it is not `disabled`: that would take the keyboard's focus away. In a narrow place its sign stands for its word. */
const Action = ({ testId, icon, label, hint, off, onClick, ref, arrow = false }: ActionProps) => (
  <Button
    size="small"
    icon={icon}
    title={hint ?? label}
    aria-label={hint ?? label}
    aria-disabled={off}
    data-testid={testId}
    onClick={onClick}
    {...(ref === undefined ? {} : { ref })}
  >
    <span className={arrow ? "ww-text-word ww-text-word-arrow" : "ww-text-word"}>{label}</span>
  </Button>
);

export function DifferencesBar({
  testIds: { count: countId, parts },
  differences: counted,
  nothing,
  labels,
  actions,
  bringBackButton,
  onCompare,
}: DifferencesBarProps) {
  const differences = nothing === undefined ? counted : undefined;
  const { count, undone } = differences ?? NONE_YET;
  return (
    <div className="ww-text-differences" onKeyDown={actions.onKeyDown}>
      <Action
        testId={`${parts}-previous`}
        icon={<ArrowUpOutlined />}
        label={labels.previousDifference}
        off={count === 0}
        onClick={actions.showPrevious}
        arrow={onCompare !== undefined}
      />
      <Action
        testId={`${parts}-next`}
        icon={<ArrowDownOutlined />}
        label={labels.nextDifference}
        off={count === 0}
        onClick={actions.showNext}
        arrow={onCompare !== undefined}
      />
      {actions.bringBack === undefined ? null : (
        <Action
          testId={`${parts}-bring-back`}
          icon={<RollbackOutlined />}
          label={labels.bringBack}
          hint={labels.bringBackHint}
          off={!undone}
          onClick={actions.bringBack}
          ref={bringBackButton}
        />
      )}
      <span role="status" data-testid={countId}>
        {differences === undefined ? nothing : saidOf(differences, labels)}
      </span>
      {onCompare === undefined ? null : (
        <Action
          testId={`${parts}-compare-open`}
          icon={<DiffOutlined />}
          label={labels.compare}
          off={count === 0}
          onClick={onCompare}
        />
      )}
    </div>
  );
}
