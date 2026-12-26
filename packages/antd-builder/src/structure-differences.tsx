/**
 * Above a text that is compared: to the difference before and after, back again what was undone last, and how many
 * there are — render-only, logic in use-differences. All of it is always there, on one line and of one height, whatever
 * is typed: a button that has nothing to do says so and stays, with the keyboard on it if it was.
 */
import type { ReactNode, Ref } from "react";
import { ArrowDownOutlined, ArrowUpOutlined, RollbackOutlined } from "@ant-design/icons";
import { Button } from "antd";
import { counted, filled } from "./customize-texts";
import type { Differences, Labels } from "./structure-marks";
import type { DifferencesState } from "./use-differences";

export interface DifferencesBarProps extends Pick<DifferencesState, "actions" | "bringBackButton"> {
  testId: string;
  differences: Differences;
  labels: Labels;
}

interface ActionProps {
  testId: string;
  icon: ReactNode;
  label: string;
  /** What it does, where its word alone does not say it. */
  hint?: string | undefined;
  off: boolean;
  onClick: () => void;
  ref?: Ref<HTMLButtonElement>;
}

/** Off it is not `disabled`: that would take the keyboard's focus away. In a narrow place its sign stands for its word. */
const Action = ({ testId, icon, label, hint, off, onClick, ref }: ActionProps) => (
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
    <span className="ww-structure-word">{label}</span>
  </Button>
);

export function DifferencesBar({ testId, differences, labels, actions, bringBackButton }: DifferencesBarProps) {
  const { count, current, undone } = differences;
  return (
    <div className="ww-structure-differences" onKeyDown={actions.onKeyDown}>
      <Action
        testId="structure-previous"
        icon={<ArrowUpOutlined />}
        label={labels.previousDifference}
        off={count === 0}
        onClick={actions.showPrevious}
      />
      <Action
        testId="structure-next"
        icon={<ArrowDownOutlined />}
        label={labels.nextDifference}
        off={count === 0}
        onClick={actions.showNext}
      />
      <Action
        testId="structure-bring-back"
        icon={<RollbackOutlined />}
        label={labels.bringBack}
        hint={labels.bringBackHint}
        off={!undone}
        onClick={actions.bringBack}
        ref={bringBackButton}
      />
      <span role="status" data-testid={testId}>
        {count === 0
          ? labels.noDifferences
          : current === undefined
            ? counted(count, labels.difference, labels.differences)
            : filled(labels.differenceAt, { current: String(current), count: String(count) })}
      </span>
    </div>
  );
}
