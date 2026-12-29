/**
 * A pointer for the stories: made up, so the browser does not let it be held — the element it presses hears all of it, as
 * one that is held does.
 */
import { fireEvent, waitFor } from "storybook/test";

export interface Point {
  clientX: number;
  clientY: number;
}

export function neverHeld(): void {
  Element.prototype.setPointerCapture = () => undefined;
}

export const middleOf = (element: Element): Point => {
  const { left, top, width, height } = element.getBoundingClientRect();
  return { clientX: left + width / 2, clientY: top + height / 2 };
};

const HELD = { pointerId: 1, pointerType: "mouse", isPrimary: true, button: 0, buttons: 1 };

export async function press(element: Element, from: Point = middleOf(element)) {
  await fireEvent.pointerDown(element, { ...HELD, ...from });
  let at = from;
  return {
    /** Goes there, and waits until the grid says what would happen: `sentence`. */
    to: async (point: Point, sentence: RegExp) => {
      at = point;
      await fireEvent.pointerMove(element, { ...HELD, button: -1, ...at });
      await waitFor(() => {
        const says = document.querySelector("[data-testid=css-grid-says]")?.textContent ?? "";
        if (!sentence.test(says)) throw new Error(`It says: ${says}`);
      });
    },
    letGo: async () => {
      await fireEvent.pointerUp(element, { ...HELD, buttons: 0, ...at });
      await fireEvent.click(element, { detail: 1, ...at });
    },
  };
}
