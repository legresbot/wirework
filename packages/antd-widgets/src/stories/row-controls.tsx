/**
 * Where the controls at the start of a row STAND (doc/ADR/0020-row-actions.md),
 * as stories with measurements: the column is as wide as its controls and no
 * wider, each control is in the middle of its part of it, and the header's
 * checkbox is over the rows'. The same two stories for every table of the kit
 * — a table made with the host's row actions is handed in.
 */
import type { StoryObj } from "@storybook/react-vite";
import { expect, waitFor, within } from "storybook/test";
import type { AnyWidgetDefinition } from "@wirework/schema";
import type { TableRowActionProps, TableRowActions } from "../hooks/use-row-actions";
import { WidgetStory } from "./harness";

// Assignable to every story file, as the conformance set is (conformance.tsx).
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Story = StoryObj<any>;
type Canvas = ReturnType<typeof within>;

/** The room of one control, px: what a page author and a host count on. */
const ROOM = 28;
/** Lines a table draws at a cell's edge are a pixel. */
const TOLERANCE = 1;

const LONG = "A name that is much too long for one line of a narrow column";
const rows = [
  { id: "1", name: "Nightly", note: "Short", favorite: false },
  { id: "2", name: LONG, note: LONG, favorite: true },
];
const columns = [
  { title: "#", property: "id" },
  { title: "Name", property: "name" },
  { title: "Note", property: "note" },
];
/** 88 for the id and 110 for each other column. */
const DATA_WIDTH = 308;

/** A host's own action, as wide as its room. */
function WideAction({ act }: TableRowActionProps) {
  return (
    <button type="button" aria-label="Wide" style={{ boxSizing: "border-box", width: ROOM }} onClick={() => act()}>
      W
    </button>
  );
}

const middle = ({ left, width, top, height }: DOMRect) => ({ across: left + width / 2, down: top + height / 2 });
const cellOf = (control: Element): DOMRect =>
  (control.closest("td, th, [role='gridcell'], [role='columnheader']") as Element).getBoundingClientRect();
const near = (value: number, wanted: number) => expect(Math.abs(value - wanted)).toBeLessThanOrEqual(TOLERANCE);
const header = (canvas: Canvas) => canvas.getByRole("columnheader", { name: /Row actions/ }).getBoundingClientRect();

/** Every control of the rows in the middle of its part of the column, whole, and none over the next. */
async function expectControlsInPlace(canvas: Canvas, names: readonly (string | RegExp)[]): Promise<void> {
  for (const [at, name] of names.entries()) {
    const controls = canvas.getAllByRole(typeof name === "string" ? "button" : "checkbox", { name });
    await expect(controls).toHaveLength(rows.length);
    for (const control of controls) {
      const cell = cellOf(control);
      const box = control.getBoundingClientRect();
      await near(cell.width, names.length * ROOM);
      await near(middle(box).across, cell.left + (at + 0.5) * ROOM);
      await near(middle(box).down, middle(cell).down);
      await expect(box.width).toBeLessThanOrEqual(ROOM);
      await expect(box.left).toBeGreaterThanOrEqual(cell.left - 0.1);
      await expect(box.right).toBeLessThanOrEqual(cell.right + 0.1);
    }
  }
}

/** `make`: the table's definition with these row actions registered. */
export function tableRowControls(
  make: (rowActions: TableRowActions) => AnyWidgetDefinition,
): Record<"StarColumn" | "RowControlsColumn", Story> {
  const definition = make({ wide: WideAction });
  return {
    /**
     * A STAR ALONE is in the middle of its cell, and the column takes 28 px however wide the table is: the data
     * columns share the rest. The star is 24 px to press, and the keyboard's ring lies inside it, where no edge cuts it.
     */
    StarColumn: {
      render: () => (
        <div style={{ width: 900 }}>
          <WidgetStory
            key="star-column"
            definition={definition}
            seed={{ demo: { rows } }}
            viewModel={{ inputs: { rows: "demo.rows" }, columns, rowActions: [{ name: "favorite" }] }}
          />
        </div>
      ),
      play: async ({ canvas, canvasElement }) => {
        const stars = await canvas.findAllByRole("button", { name: "Favorite" });
        await expect(canvasElement.querySelector(".ww-table")).toHaveAttribute(
          "data-min-width",
          String(DATA_WIDTH + ROOM),
        );
        // The table fills its box: the columns are laid out.
        const last = () => canvas.getByRole("columnheader", { name: "Note" }).getBoundingClientRect();
        await waitFor(() => expect(last().right - header(canvas).left).toBeGreaterThan(890));
        await near(header(canvas).width, ROOM);
        await expectControlsInPlace(canvas, ["Favorite"]);
        // What is left is shared by the widths the columns have: 110 and 110 beside 88.
        const id = canvas.getByRole("columnheader", { name: "#" }).getBoundingClientRect();
        await near(last().width / id.width, 110 / 88);

        const [star] = stars as [HTMLElement];
        await expect(star.getBoundingClientRect().width).toBeGreaterThanOrEqual(24);
        await expect(star.getBoundingClientRect().height).toBeGreaterThanOrEqual(24);
        star.focus();
        const ring = getComputedStyle(star);
        await expect(ring.outlineStyle).toBe("solid");
        await expect(parseFloat(ring.outlineOffset) + parseFloat(ring.outlineWidth)).toBeLessThanOrEqual(0);
      },
    },
    /**
     * EVERYTHING THE COLUMN CAN HOLD, in rows of several lines and a table that scrolls sideways: the checkbox, the
     * star, a host's action as wide as its room, a button and the three dots — 28 px each, in the middle of its part,
     * whole, and still there when the table is scrolled; the header's checkbox is over the rows'.
     */
    RowControlsColumn: {
      render: () => (
        <div style={{ width: 340 }}>
          <WidgetStory
            key="row-controls-column"
            definition={definition}
            seed={{ demo: { rows } }}
            viewModel={{
              inputs: { rows: "demo.rows" },
              columns,
              wrapCells: true,
              rowSelection: "multiple",
              rowActions: [
                { name: "favorite" },
                { name: "wide" },
                { name: "button", params: { id: "approve", label: "Approve", icon: "check" } },
                { name: "menu", params: { items: [{ id: "archive", label: "Archive" }] } },
              ],
            }}
            showStore={false}
          />
        </div>
      ),
      play: async ({ canvas, canvasElement }) => {
        const controls = [/^Select row/, "Favorite", "Wide", "Approve", "More actions"];
        const expectInPlace = async () => {
          await expectControlsInPlace(canvas, controls);
          await near(header(canvas).width, controls.length * ROOM);
          const all = canvas.getByRole("checkbox", { name: "Select all rows" }).getBoundingClientRect();
          const [first] = canvas.getAllByRole("checkbox", { name: /^Select row/ }) as [HTMLElement];
          await near(middle(all).across, middle(first.getBoundingClientRect()).across);
        };
        await canvas.findAllByRole("button", { name: "Favorite" });
        // The second row is taller than one line, and its controls are in the middle of it still.
        const tall = () => cellOf(canvas.getByRole("checkbox", { name: "Select row 2" })).height;
        await waitFor(() => expect(tall()).toBeGreaterThan(48));
        await waitFor(expectInPlace);

        const box = [...canvasElement.querySelectorAll<HTMLElement>(".ww-table *")].find(
          (element) =>
            ["auto", "scroll"].includes(getComputedStyle(element).overflowX) &&
            element.scrollWidth > element.clientWidth + 1,
        );
        await expect(box).toBeDefined();
        const id = canvas.getByRole("columnheader", { name: "#" });
        const stood = id.getBoundingClientRect().left;
        box?.scrollTo({ left: 60 });
        await waitFor(() => expect(id.getBoundingClientRect().left).toBeLessThan(stood - 50));
        await waitFor(expectInPlace);
      },
    },
  };
}
