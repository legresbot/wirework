/**
 * Edit-mode chrome for one cell: the Edit and Remove actions, and for a
 * container "Edit content" — or, for each of several tabs or panels,
 * "Edit “Runs”" by its label (doc/ADR/0009-containers.md) —
 * and, where the host offers it, "Reset to original" for a layout of the
 * viewer's own inside it.
 * Engines place it (grid handle bar, flex item header, a tab header, ...);
 * every button carries `.ww-cell-action` so drag handles can exclude it,
 * and a press on a button never propagates: a layout library that starts
 * a drag or a pointer capture on the surrounding element would otherwise
 * swallow the click, and one that answers the click itself (FlexLayout opens
 * the tab) would make a change of its own out of the same press. Render-only.
 */
import type { PointerEvent, MouseEvent } from "react";
import { layoutPart, layoutsOf, type ResolvedCell } from "@wirework/engine";

const keepPress = (event: PointerEvent | MouseEvent): void => event.stopPropagation();
/** The click does what the button says, and nothing else on the page hears of it. */
const only =
  (act: () => void) =>
  (event: MouseEvent): void => {
    keepPress(event);
    act();
  };

/** "Wrap in a card": the host names the button (it knows the container) and does the wrapping. */
export interface WrapCell {
  label: string;
  onWrap: (cellId: string) => void;
}

/**
 * "Reset to original" on a container: the host names the button and knows
 * which cells hold a layout of the viewer's own (the others have nothing to
 * reset — the button is there, disabled) and takes it away.
 */
export interface ResetLayout {
  label: string;
  /** The keys of the cells that hold a layout of their own. */
  cells: readonly string[];
  onReset: (cellId: string) => void;
}

export interface CellChromeProps {
  cell: ResolvedCell;
  onEdit?: ((cellId: string) => void) | undefined;
  onRemove?: ((cellId: string) => void) | undefined;
  /** Open the layout a container holds at `layoutPath` for editing. */
  onEditLayout?: ((cellId: string, layoutPath: string) => void) | undefined;
  wrapCell?: WrapCell | undefined;
  resetLayout?: ResetLayout | undefined;
  /** What the button of `onRemove` says: "Hide" where the cell only leaves one's own view. */
  removeLabel?: string | undefined;
  /** The cell's name as a person reads it: every cell has the same buttons, so each says of which cell it is. */
  title?: string | undefined;
}

export function CellChrome({
  cell,
  onEdit,
  onRemove,
  onEditLayout,
  wrapCell,
  resetLayout,
  removeLabel = "Remove",
  title,
}: CellChromeProps) {
  const held = cell.definition ? layoutsOf(cell.definition, cell.viewModel) : [];
  const layouts = onEditLayout ? held : [];
  const layoutLabel = (path: string) => {
    const part = layouts.length === 1 ? undefined : layoutPart(cell.viewModel, path);
    return part === undefined ? "Edit content" : `Edit “${part.label ?? part.number}”`;
  };
  const of = (label: string) => (title === undefined ? undefined : `${label}: ${title}`);
  return (
    <span className="ww-cell-actions">
      {onEdit ? (
        <button
          type="button"
          className="ww-cell-action"
          data-testid="cell-edit"
          data-cell={cell.key}
          aria-label={of("Edit")}
          disabled={!cell.definition || cell.viewModel === undefined}
          onPointerDown={keepPress}
          onMouseDown={keepPress}
          onClick={only(() => onEdit(cell.key))}
        >
          Edit
        </button>
      ) : null}
      {layouts.map(({ path }) => (
        <button
          key={path}
          type="button"
          className="ww-cell-action"
          data-testid="cell-edit-layout"
          data-cell={cell.key}
          data-layout={path}
          aria-label={of(layoutLabel(path))}
          onPointerDown={keepPress}
          onMouseDown={keepPress}
          onClick={only(() => onEditLayout?.(cell.key, path))}
        >
          {layoutLabel(path)}
        </button>
      ))}
      {resetLayout && held.length > 0 ? (
        <button
          type="button"
          className="ww-cell-action"
          data-testid="cell-reset-layout"
          data-cell={cell.key}
          aria-label={of(resetLayout.label)}
          disabled={!resetLayout.cells.includes(cell.key)}
          onPointerDown={keepPress}
          onMouseDown={keepPress}
          onClick={only(() => resetLayout.onReset(cell.key))}
        >
          {resetLayout.label}
        </button>
      ) : null}
      {wrapCell ? (
        <button
          type="button"
          className="ww-cell-action ww-cell-wrap"
          data-testid="cell-wrap"
          data-cell={cell.key}
          aria-label={of(wrapCell.label)}
          /* On a narrow cell the button is a sign (styles.css): under a mouse it says the words. */
          title={of(wrapCell.label) ?? wrapCell.label}
          onPointerDown={keepPress}
          onMouseDown={keepPress}
          onClick={only(() => wrapCell.onWrap(cell.key))}
        >
          {wrapCell.label}
        </button>
      ) : null}
      {onRemove ? (
        <button
          type="button"
          className="ww-cell-action"
          data-testid="cell-remove"
          data-cell={cell.key}
          aria-label={of(removeLabel)}
          onPointerDown={keepPress}
          onMouseDown={keepPress}
          onClick={only(() => onRemove(cell.key))}
        >
          {removeLabel}
        </button>
      ) : null}
    </span>
  );
}
