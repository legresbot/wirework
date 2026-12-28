/**
 * One number of a size, with its unit beside it. It is a text field on purpose: a browser's number field swallows a word
 * without saying so, this one says what it does not take. Render-only: logic in useNumberField.
 */
import { useId, type ReactNode } from "react";
import { useNumberField } from "./useNumberField";
import * as words from "./words";

export interface NumberFieldProps {
  value: number;
  /** The accessible name: "Share of column 1". */
  label: string;
  /** The smallest number it takes, where that is more than anything above 0. */
  least?: number | undefined;
  /** The unit, or the choice of one. */
  unit: ReactNode;
  testId?: string | undefined;
  onCommit: (value: number) => void;
}

export function NumberField({
  value,
  label,
  least,
  unit,
  testId = "css-grid-size-number",
  onCommit,
}: NumberFieldProps) {
  const { draft, type, refused, commit, onKeyDown } = useNumberField(value, least, onCommit);
  const problem = useId();
  return (
    <span className="ww-css-grid-measure">
      <input
        type="text"
        inputMode="decimal"
        autoComplete="off"
        className="ww-css-grid-number"
        data-testid={testId}
        aria-label={label}
        aria-invalid={refused === undefined ? undefined : true}
        aria-describedby={refused === undefined ? undefined : problem}
        value={draft}
        onChange={(event) => type(event.target.value)}
        onBlur={commit}
        onKeyDown={onKeyDown}
      />
      {unit}
      {refused === undefined ? null : (
        <span id={problem} className="ww-css-grid-refused" role="alert" data-testid="css-grid-size-refused">
          {words.refused(refused.number, least)}
        </span>
      )}
    </span>
  );
}
