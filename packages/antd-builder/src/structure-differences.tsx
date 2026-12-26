/** How many places of the structure's text differ from the saved layout, and the way to the next — render-only. */
import { ArrowDownOutlined } from "@ant-design/icons";
import { Button } from "antd";
import { counted } from "./customize-texts";
import type { Labels } from "./structure-marks";

export interface DifferencesProps {
  testId: string;
  differences: number;
  /** What is said when nothing differs; nothing when absent. */
  none?: string | undefined;
  labels: Labels;
  onNext: () => void;
}

export function Differences({ testId, differences, none, labels, onNext }: DifferencesProps) {
  return (
    <div className="ww-structure-differences">
      {/* Always there, a live region: what comes and goes is not announced when it comes. */}
      <span role="status" data-testid={testId}>
        {differences === 0 ? none : counted(differences, labels.difference, labels.differences)}
      </span>
      {differences === 0 ? null : (
        <Button size="small" icon={<ArrowDownOutlined />} data-testid="structure-next" onClick={onNext}>
          {labels.nextDifference}
        </Button>
      )}
    </div>
  );
}
