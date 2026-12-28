/**
 * The BAR one takes hold of: a widget's, an empty area's, or the widget's name in the tray. All of it is the handle; its
 * name is the button the keyboard has. Render-only.
 */
import type { KeyboardEvent, MouseEvent, PointerEvent, ReactNode } from "react";
import * as words from "./words";

/** What one does with it; the same for all three. */
export interface BarActions {
  onStart: (id: string, event: PointerEvent<HTMLElement>) => void;
  /** A press that is no gesture: a key's or a finger's. */
  onTap: (id: string, event: MouseEvent<HTMLElement>) => void;
  onNameKey: (id: string, event: KeyboardEvent<HTMLElement>) => void;
}

export interface GridBarProps extends BarActions {
  id: string;
  /** What is read out: the name, and where it is. */
  label: string;
  title?: string | undefined;
  className?: string | undefined;
  testId: string;
  isLeaving?: boolean | undefined;
  isPlacing?: boolean | undefined;
  isOpen?: boolean | undefined;
  /** What is seen of the name. */
  name: ReactNode;
  /** The buttons beside it. */
  children?: ReactNode;
}

const flag = (on: boolean | undefined) => (on === true ? "true" : undefined);

export function GridBar(props: GridBarProps) {
  const { id, label, title, className, testId, name, children, onStart, onTap, onNameKey } = props;
  return (
    <div
      className={className === undefined ? "ww-css-grid-handle" : `ww-css-grid-handle ${className}`}
      data-testid={testId}
      data-cell={id}
      data-leaving={flag(props.isLeaving)}
      data-placing={flag(props.isPlacing)}
      data-open={flag(props.isOpen)}
      onPointerDown={(event) => onStart(id, event)}
      onClick={(event) => onTap(id, event)}
    >
      <button
        type="button"
        className="ww-css-grid-name"
        aria-label={label}
        title={title}
        onKeyDown={(event) => onNameKey(id, event)}
      >
        <span className="ww-css-grid-grip" aria-hidden="true">
          ✥
        </span>
        {name}
      </button>
      {children}
    </div>
  );
}

/** The buttons in a bar: a press on one of them is its own and never takes hold of the bar. */
export function BarTools({
  className,
  opened,
  children,
}: {
  className?: string;
  opened?: boolean;
  children: ReactNode;
}) {
  return (
    <span
      className={className === undefined ? "ww-css-grid-tools" : `ww-css-grid-tools ${className}`}
      data-opened={flag(opened)}
      onPointerDown={(event) => event.stopPropagation()}
      onClick={(event) => event.stopPropagation()}
    >
      {children}
    </span>
  );
}

/** A widget's name in its bar or in the tray. */
export const NameLabel = ({ children }: { children: string }) => (
  <span className="ww-css-grid-handle-label" data-testid="css-grid-handle-label">
    {children}
  </span>
);

export const barTitle = (name: string): string => `${name}. ${words.BAR_TITLE}`;
