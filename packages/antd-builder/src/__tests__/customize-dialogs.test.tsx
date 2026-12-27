/**
 * The bar's dialogs are loaded when the first of them opens (doc/ADR/0018-lazy-widgets.md): when their code does not
 * arrive — the network gone, a new version deployed — the bar says so and asks for it again on "Load again".
 */
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { Customized } from "./customized";

const network = vi.hoisted(() => ({ down: true }));
vi.mock("../customize-dialogs", async (original) => {
  if (network.down) throw new Error("the network is down");
  return original();
});

it("regression: a dialog whose code did not arrive says so and is there after “Load again”", async () => {
  render(<Customized />);
  fireEvent.click(screen.getByRole("button", { name: "More actions" }));
  fireEvent.click(await screen.findByText("Save as a new version…"));
  await waitFor(() => expect(screen.getByRole("alert").textContent).toContain("could not be loaded"));
  expect(screen.queryByRole("dialog")).toBeNull();

  network.down = false;
  fireEvent.click(screen.getByRole("button", { name: "Load again" }));
  expect(await screen.findByRole("dialog")).toBeTruthy();
  expect(screen.getByTestId<HTMLInputElement>("view-name").value).toBe("Original page copy");
});
