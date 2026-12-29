/** The unit of a size as a choice; one the menu does not offer, written in the text editor, stands among them. Render-only. */
export interface UnitSelectProps {
  value: string;
  units: readonly string[];
  /** The accessible name: "Unit of column 1". */
  label: string;
  testId: string;
  onChange: (unit: string) => void;
}

export function UnitSelect({ value, units, label, testId, onChange }: UnitSelectProps) {
  return (
    <select
      className="ww-css-grid-unit"
      data-testid={testId}
      aria-label={label}
      value={value}
      onChange={(event) => onChange(event.target.value)}
    >
      {[...new Set([...units, value])].map((unit) => (
        <option key={unit}>{unit}</option>
      ))}
    </select>
  );
}
