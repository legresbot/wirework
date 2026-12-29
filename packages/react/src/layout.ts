/**
 * React binding of the framework-agnostic layout-engine contract: the
 * `renderer` slot is a React component receiving LayoutRendererProps.
 * Engine packages (@wirework/engine-*) build plugins with `defineLayoutEngine`.
 */
import type { ComponentType, ReactNode } from "react";
import type { LayoutEngine, NewCellPlace, PageViewModel } from "@wirework/schema";
import type { ResolvedCell } from "@wirework/engine";

export interface LayoutRendererProps<T extends PageViewModel = PageViewModel, C = unknown> {
  /** The page template, validated by this engine. */
  template: T;
  /** Every cell, resolved by id (definition, view model or problem). */
  cells: readonly ResolvedCell[];
  cellById: (id: string) => ResolvedCell | undefined;
  /** Edit mode: enable the engine's interactive editing, show chrome. */
  editable: boolean;
  /** Report an engine-specific change (drop, resize, ...). */
  onChange?: ((change: C) => void) | undefined;
  /** Render one cell's content (problem placeholder or widget); the engine places it. */
  renderCell: (cell: ResolvedCell) => ReactNode;
  /** Edit-mode chrome (edit/remove actions) to place per cell; absent outside edit mode. */
  renderChrome?: ((cell: ResolvedCell) => ReactNode) | undefined;
  /** A cell's name as a person reads it — on its handle, its tab —, where the host has one; the cell's id otherwise. */
  titleOf?: ((cellId: string) => string | undefined) | undefined;
  /**
   * A new widget is asked for at a place of the page. Absent where the host adds none, and the engine then offers none:
   * whether a person may add is the host's to know.
   */
  onNewWidget?: ((asked: NewWidgetAsked) => void) | undefined;
}

/** Where a new widget is asked for: the place as the engine takes it back (`appendCell`), and where that is in the window. */
export interface NewWidgetAsked {
  place: NewCellPlace;
  beside: Beside;
  /** What it was asked for with: it gets the keyboard back when no widget is added. */
  opener?: HTMLElement;
}

/** A rectangle of the window something opens beside, in pixels. */
export type Beside = Pick<DOMRectReadOnly, "left" | "top" | "right" | "bottom">;

export type ReactLayoutEngine<T extends PageViewModel = PageViewModel, C = unknown> = LayoutEngine<
  T,
  C,
  ComponentType<LayoutRendererProps<T, C>>
>;

/** Identity helper for authoring React layout engines with full type inference. */
export function defineLayoutEngine<T extends PageViewModel, C>(def: ReactLayoutEngine<T, C>): ReactLayoutEngine<T, C> {
  return def;
}
