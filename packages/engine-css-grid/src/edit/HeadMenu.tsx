/**
 * The MENU of a column's or a row's head: its size in plain words with the CSS number and unit in it (`2 fr`, `12 rem`),
 * a new one beside it, and removing it. Each choice is one change, shown at once. Render-only: logic in useHeadMenu.
 */
import { useId, useRef } from "react";
import { NumberField } from "./NumberField";
import { shareAmong, type SizeKind } from "./tracks";
import { UnitSelect } from "./UnitSelect";
import { useHeadMenu, type HeadMenuInput } from "./useHeadMenu";
import * as words from "./words";

export interface HeadMenuProps extends HeadMenuInput {
  /** Its size as it is on the page now, in pixels; undefined where the page shows all of them the same. */
  pixels: number | undefined;
  /** The names of those that have no other slot: it cannot go. Undefined where it can. */
  onlyHere: readonly string[] | undefined;
  onAdd: (line: number) => void;
  onRemove: () => void;
}

export function HeadMenu({ pixels, onlyHere, onAdd, onRemove, ...input }: HeadMenuProps) {
  const { axis, index, sizes } = input;
  const menu = useRef<HTMLDivElement | null>(null);
  const view = useHeadMenu(input, menu);
  const name = useId();
  const share = shareAmong(sizes, index);

  /** The number of the kind that is chosen — or, quietly, the units another kind would have. */
  const measure = (kind: SizeKind) => {
    const isChosen = view.kind === kind;
    switch (kind) {
      case "flexible":
        return isChosen ? (
          <NumberField
            value={view.share}
            label={words.sizeOf(axis, index)}
            least={axis === "row" ? 1 : undefined}
            unit={<b>fr</b>}
            onCommit={view.setShare}
          />
        ) : (
          <code>fr</code>
        );
      case "fixed":
        return isChosen && view.fixed !== undefined ? (
          <NumberField
            value={view.fixed.number}
            label={words.sizeOf(axis, index)}
            unit={
              <UnitSelect
                value={view.fixed.unit}
                units={view.units}
                label={words.unitOf(axis, index)}
                testId="css-grid-size-unit"
                onChange={view.setUnit}
              />
            }
            onCommit={(value) => view.setFixed(value, view.fixed?.unit ?? "px")}
          />
        ) : (
          <code>{view.units.join(", ")}</code>
        );
      case "least":
        return isChosen ? (
          <NumberField
            value={view.least ?? 0}
            label={words.sizeOf(axis, index)}
            unit={<b>px</b>}
            onCommit={view.setLeast}
          />
        ) : (
          <code>px</code>
        );
      case "content":
        // A row is as tall with each of them: the choice is a column's, or whatever the text editor wrote.
        return isChosen && (axis === "column" || view.keyword !== "auto") ? (
          <select
            className="ww-css-grid-unit"
            data-testid="css-grid-size-keyword"
            aria-label={words.CONTENT_HOW}
            value={view.keyword}
            onChange={(event) => view.setKeyword(event.target.value)}
          >
            {Object.entries(words.KEYWORDS).map(([keyword, how]) => (
              <option key={keyword} value={keyword}>
                {how}
              </option>
            ))}
          </select>
        ) : null;
      case "written":
        return null;
    }
  };

  return (
    <div
      ref={menu}
      className="ww-css-grid-menu"
      data-testid="css-grid-head-menu"
      data-axis={axis}
      data-end={index + 0.5 > sizes.length / 2 ? "true" : undefined}
      role="dialog"
      // A press on its words keeps the focus in here: the page around it would take it, and the menu would close.
      tabIndex={-1}
      aria-label={words.trackName(axis, index)}
      onKeyDownCapture={view.onKeyDownCapture}
      onPointerDownCapture={view.onPointerDownCapture}
    >
      <b className="ww-css-grid-menu-title">{words.trackName(axis, index)}</b>
      {view.kind === "written" ? <p className="ww-css-grid-menu-note">{words.writtenAs(view.size)}</p> : null}
      <div role="radiogroup" aria-label={words.sizeOf(axis, index)}>
        {view.kinds.map((kind) => {
          const isChosen = view.kind === kind;
          const { name: called, note } = words.KIND[axis][kind];
          // Whatever is chosen has a second line: the choices below it never slide under the pointer that chose it.
          const means = kind === "flexible" && share !== undefined ? words.shareWords(axis, share, pixels) : note;
          const isBeside = !isChosen || (kind === "flexible" && axis === "column");
          return (
            <div key={kind} className="ww-css-grid-choice" data-chosen={isChosen ? "true" : undefined}>
              <label>
                <input
                  type="radio"
                  name={name}
                  data-testid={`css-grid-size-${kind}`}
                  checked={isChosen}
                  onChange={() => view.choose(kind)}
                />
                {called}
              </label>
              {measure(kind)}
              {isBeside ? <span className="ww-css-grid-choice-note">{note}</span> : null}
              {isChosen ? (
                <p className="ww-css-grid-choice-means" data-testid="css-grid-size-means">
                  {means}
                </p>
              ) : null}
            </div>
          );
        })}
      </div>
      <hr />
      <button type="button" className="ww-css-grid-menu-item" onClick={() => onAdd(index)}>
        {words.ADD_BESIDE[axis].before}
      </button>
      <button type="button" className="ww-css-grid-menu-item" onClick={() => onAdd(index + 1)}>
        {words.ADD_BESIDE[axis].after}
      </button>
      <button
        type="button"
        className="ww-css-grid-menu-item"
        data-testid={`css-grid-remove-${axis}`}
        disabled={onlyHere !== undefined}
        onClick={onRemove}
      >
        {words.removeTrack(axis, index)}
      </button>
      {onlyHere === undefined ? null : <p className="ww-css-grid-menu-note">{words.onlyHere(axis, onlyHere)}</p>}
    </div>
  );
}
