/**
 * The components of this package in jsdom: unmount after each test (without vitest globals Testing Library cannot do it
 * by itself), and give the page what jsdom has not: a `ResizeObserver` that observes nothing, an element's way into
 * sight, where nothing is out of it, a box that scrolls, and a pointer that is held by the element that caught it.
 */
import { cleanup } from "@testing-library/react";
import { flushSync } from "react-dom";
import { afterEach } from "vitest";

afterEach(cleanup);

const idle = (): undefined => undefined;
class IdleResizeObserver {
  observe = idle;
  unobserve = idle;
  disconnect = idle;
}
Object.defineProperty(window, "ResizeObserver", { writable: true, value: IdleResizeObserver });
Object.defineProperty(Element.prototype, "scrollIntoView", { writable: true, value: idle });
Object.defineProperty(Element.prototype, "scrollBy", { writable: true, value: idle });

const held = new WeakMap<Element, Set<number>>();
Object.defineProperties(Element.prototype, {
  setPointerCapture: {
    writable: true,
    value(this: Element, pointer: number) {
      held.set(this, new Set([...(held.get(this) ?? []), pointer]));
    },
  },
  releasePointerCapture: {
    writable: true,
    value(this: Element, pointer: number) {
      held.get(this)?.delete(pointer);
    },
  },
  hasPointerCapture: {
    writable: true,
    value(this: Element, pointer: number) {
      return held.get(this)?.has(pointer) ?? false;
    },
  },
});

// A browser lets React draw between two listeners of one event, made-up events do not: what the first listener takes off
// the page has to be gone for the next one here, too.
for (const type of ["pointerdown", "click", "keydown"]) {
  window.addEventListener(
    type,
    ({ target }) => target?.addEventListener(type, () => flushSync(() => undefined), { once: true }),
    { capture: true },
  );
}
