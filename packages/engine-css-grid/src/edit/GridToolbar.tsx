/**
 * The bar above the grid: the two looks, the gap, a hint — and, for a picture the browser would not take, what is wrong
 * with it and a button that puts it right. Render-only.
 */
import type { Look } from "../useCssGridView";
import type { Fault } from "./board";
import { NumberField } from "./NumberField";
import { trackParts } from "./tracks";
import { UnitSelect } from "./UnitSelect";
import * as words from "./words";

/** The stylesheet's gap, shown until the page says one. */
const DEFAULT_GAP = "0.5rem";
const GAP_UNITS = ["px", "rem"] as const;
const LOOKS: readonly Look[] = ["page", "names"];

export interface GridToolbarProps {
  look: Look;
  onLook: (look: Look) => void;
  gap: string | undefined;
  onGap: (value: number, unit: string) => void;
  onGapUnit: (unit: string) => void;
  hint: string | undefined;
  faults: readonly { fault: Fault; problem: string; repair: string }[];
  onRepair: (fault: Fault) => void;
}

function Gap({ gap = DEFAULT_GAP, onGap, onGapUnit }: Pick<GridToolbarProps, "gap" | "onGap" | "onGapUnit">) {
  const parts = trackParts(gap);
  const unit = (
    <UnitSelect
      value={parts !== undefined && "unit" in parts ? parts.unit : gap}
      units={GAP_UNITS}
      label={words.GAP_UNIT}
      testId="css-grid-gap-unit"
      onChange={onGapUnit}
    />
  );
  return (
    <span className="ww-css-grid-gap" data-testid="css-grid-gap">
      {words.GAP}
      {parts !== undefined && "unit" in parts ? (
        <NumberField
          value={Number(parts.number)}
          label={words.GAP}
          least={0}
          unit={unit}
          testId="css-grid-gap-number"
          onCommit={(value) => onGap(value, parts.unit)}
        />
      ) : (
        // Written in the text editor and no plain length: it stands there as it is until another unit is chosen.
        unit
      )}
    </span>
  );
}

export function GridToolbar({ look, onLook, hint, faults, onRepair, ...gap }: GridToolbarProps) {
  return (
    <div className="ww-css-grid-toolbar" data-testid="css-grid-toolbar">
      <span className="ww-css-grid-looks" role="group" aria-label={words.LOOK}>
        {LOOKS.map((one) => (
          <button
            key={one}
            type="button"
            className="ww-css-grid-look"
            data-testid={`css-grid-look-${one}`}
            aria-pressed={look === one}
            title={one === "names" ? words.NAMES_TITLE : undefined}
            onClick={() => onLook(one)}
          >
            {words.LOOKS[one]}
          </button>
        ))}
      </span>
      <Gap {...gap} />
      {hint === undefined ? null : <span className="ww-css-grid-hint">{hint}</span>}
      {faults.map(({ fault, problem, repair }) => (
        <p key={JSON.stringify(fault)} className="ww-css-grid-fault" data-testid="css-grid-fault">
          {problem}{" "}
          <button type="button" className="ww-cell-action" onClick={() => onRepair(fault)}>
            {repair}
          </button>
        </p>
      ))}
    </div>
  );
}
