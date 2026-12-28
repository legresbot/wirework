/**
 * The code of the whole page's text did not arrive, or is on the way (doc/ADR/0033-page-structure-as-text.md): said at the
 * switch, and asked for again there.
 */
import { useState } from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { Customized } from "./customized";

/** As when the file does not arrive the first time it is asked for. */
vi.mock("../../../builder/src/use-whole-page-code", async (original) => {
  const { useWholePageCode } = await original<typeof import("../../../builder/src/use-whole-page-code")>();
  return {
    useWholePageCode: (needed: boolean) => {
      const [gone, setGone] = useState(true);
      const real = useWholePageCode(needed && !gone);
      return gone ? { module: undefined, failed: needed, loadAgain: () => setGone(false) } : real;
    },
  };
});

it(
  "is said beside the switch, the layout can be changed, and a press asks for it again",
  { timeout: 30_000 },
  async () => {
    render(<Customized text wholePage target="base" />);
    fireEvent.click(screen.getByTestId("page-edit"));
    const again = await screen.findByRole("button", { name: "Load again" }, { timeout: 20_000 });
    const whole = screen.getByRole<HTMLInputElement>("radio", { name: "Whole page" });
    expect(screen.getByTestId("structure-view-hint").textContent).toBe("The whole page could not be loaded.");
    expect(whole.disabled).toBe(true);
    expect(screen.getByTestId("page-structure-text").textContent).toContain('"cells"');
    fireEvent.click(again);
    // Why it is locked while it comes.
    expect(whole.disabled).toBe(true);
    expect(screen.getByTestId("structure-view-hint").textContent).toBe("The whole page is loading.");
    await waitFor(() => expect(whole.disabled).toBe(false));
    expect(screen.queryByRole("button", { name: "Load again" })).toBeNull();
    expect(screen.getByTestId("structure-view-hint").textContent).toBe(
      "Which widgets the page has, and where they stand.",
    );
  },
);
