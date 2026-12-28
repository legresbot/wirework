/** The code of the whole page's text (page-text.ts) is asked for when an edit offers it, and again when it did not arrive. */
import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import { useWholePageCode } from "../use-whole-page-code";

const file = vi.hoisted(() => ({ asked: 0, gone: false }));
vi.mock("../page-text", async (original) => {
  file.asked += 1;
  if (file.gone) throw new Error("the file is gone");
  return original();
});
beforeEach(() => {
  file.gone = false;
});

it("is asked for by nobody who does not need it, says that it did not arrive, and arrives when it is asked for again", async () => {
  const { result, rerender } = renderHook((needed: boolean) => useWholePageCode(needed), { initialProps: false });
  await act(() => new Promise((resolve) => setTimeout(resolve, 20)));
  expect([file.asked, result.current.module, result.current.failed]).toEqual([0, undefined, false]);
  file.gone = true;
  rerender(true);
  await waitFor(() => expect(result.current.failed).toBe(true));
  file.gone = false;
  act(() => result.current.loadAgain());
  expect(result.current.failed).toBe(false);
  await waitFor(() => expect(result.current.module?.pageAsText).toBeTypeOf("function"));
  // Once there it stays: the next edit has it at once.
  const { module } = result.current;
  rerender(false);
  rerender(true);
  expect(result.current.module).toBe(module);
});
