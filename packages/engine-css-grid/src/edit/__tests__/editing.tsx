/** A page that is being laid out, and what a test asks of it: the bars, the edges, the sentence, what is read out. */
import { render, screen } from "@testing-library/react";
import { vi } from "vitest";
import { Laid, type LaidProps } from "../../__tests__/laid";
import type { CssGridChange } from "../../schema";

export const AREAS = ["a a b", "c d d", "e e e"];

export async function edit(props: LaidProps = {}) {
  const onChange = vi.fn<(change: CssGridChange) => void>();
  const page = { areas: AREAS, ...props };
  const { rerender } = render(<Laid {...page} onChange={onChange} />);
  await screen.findByTestId("css-grid-toolbar");
  return { onChange, again: (more: LaidProps) => rerender(<Laid {...page} onChange={onChange} {...more} />) };
}

const only = (elements: readonly HTMLElement[], what: string): HTMLElement => {
  const [first] = elements;
  if (first === undefined) throw new Error(`There is no ${what}`);
  return first;
};

/** What one takes hold of: a widget's bar, an empty area, a name in the tray. */
export const bar = (id: string): HTMLElement =>
  only(
    screen.queryAllByTestId(/^css-grid-(handle|tag|area-handle)$/).filter(({ dataset }) => dataset["cell"] === id),
    `bar of ${id}`,
  );
/** What of it has the keyboard's focus. */
export const nameOf = (id: string): HTMLElement => only([...bar(id).querySelectorAll("button")], `name of ${id}`);
export const edge = (id: string, side: string): HTMLElement =>
  only(
    screen
      .queryAllByTestId("css-grid-resize")
      .filter(({ dataset }) => dataset["cell"] === id && dataset["edge"] === side),
    `edge ${side} of ${id}`,
  );
/** The sentence at the pointer; "" while nothing is dragged. */
export const says = (): string => screen.queryByTestId("css-grid-says")?.textContent ?? "";
/** What is read out. */
export const said = (): string => screen.getByTestId("css-grid-said").textContent ?? "";
