/**
 * Where the controls at the start of a row STAND (doc/ADR/0020-row-actions.md),
 * as stories with measurements: the column is as wide as its controls and no
 * wider, each control is in the middle of its part of it, and the header's
 * checkbox is over the rows'. The same stories for every table of the kit — a
 * table made with the host's row actions is handed in.
 */
import type { StoryObj } from "@storybook/react-vite";
import { Button } from "antd";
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

/** A host's action with a word: wider than its room. */
function WordAction({ act }: TableRowActionProps) {
  return (
    <Button size="small" type="text" onClick={() => act()}>
      Approve
    </Button>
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
): Record<"StarColumn" | "RowControlsColumn" | "WordBeforeStar" | "EveryColumnHidden", Story> {
  const definition = make({ wide: WideAction, word: WordAction });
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
    /**
     * AN ACTION WITH A WORD keeps to its 28 px, however much room the table has: the word is cut there, and the star
     * after it is seen and pressed.
     */
    WordBeforeStar: {
      render: () => (
        <div style={{ width: 900 }}>
          <WidgetStory
            key="word-before-star"
            definition={definition}
            seed={{ demo: { rows } }}
            viewModel={{
              inputs: { rows: "demo.rows" },
              columns,
              rowActions: [{ name: "word" }, { name: "favorite" }],
              on: { "row-action": [{ set: "demo.acted", from: "name" }] },
            }}
          />
        </div>
      ),
      play: async ({ canvas, userEvent }) => {
        const stars = await canvas.findAllByRole("button", { name: "Favorite" });
        await waitFor(() => near(cellOf(stars[0] as HTMLElement).width, 2 * ROOM));
        const words = canvas.getAllByRole("button", { name: "Approve" });
        for (const [row, star] of stars.entries()) {
          const cell = cellOf(star);
          const box = star.getBoundingClientRect();
          await near(middle(box).across, cell.left + 1.5 * ROOM);
          // What is under a press there: the word up to the end of its room, the star from its first pixel to its last.
          const pressed = (x: number) => document.elementFromPoint(x, middle(box).down)?.closest("button");
          await expect((words[row] as HTMLElement).getBoundingClientRect().width).toBeGreaterThan(ROOM);
          await expect(pressed(cell.left + ROOM - 2)).toBe(words[row]);
          await expect(pressed(box.left + 1)).toBe(star);
          await expect(pressed(middle(box).across)).toBe(star);
          await expect(pressed(box.right - 1)).toBe(star);
        }
        await userEvent.click(stars[1] as HTMLElement);
        await waitFor(() => expect(canvas.getByTestId("story-store")).toHaveTextContent('"acted": "favorite"'));
      },
    },
    /**
     * EVERY COLUMN HIDDEN in the column menu: the controls are all the table shows, and they stay at its start, each
     * in its 28 px, the header's checkbox over the rows' — not spread over the table.
     */
    EveryColumnHidden: {
      render: () => (
        <div style={{ width: 900 }}>
          <WidgetStory
            key="every-column-hidden"
            definition={definition}
            seed={{ demo: { rows, columns: { order: [], hidden: columns.map(({ property }) => property) } } }}
            viewModel={{
              inputs: { rows: "demo.rows", columnState: "demo.columns" },
              columns,
              columnMenu: true,
              rowSelection: "multiple",
              rowActions: [{ name: "favorite" }],
            }}
            showStore={false}
          />
        </div>
      ),
      play: async ({ canvas, canvasElement }) => {
        const stars = await canvas.findAllByRole("button", { name: "Favorite" });
        await expect(canvas.queryByRole("columnheader", { name: "Name" })).toBeNull();
        const { left } = (canvasElement.querySelector(".ww-table") as Element).getBoundingClientRect();
        const boxes = canvas.getAllByRole("checkbox", { name: /^Select row/ });
        for (const box of [...boxes, canvas.getByRole("checkbox", { name: "Select all rows" })])
          await near(middle(box.getBoundingClientRect()).across, left + 0.5 * ROOM);
        for (const star of stars) await near(middle(star.getBoundingClientRect()).across, left + 1.5 * ROOM);
      },
    },
  };
}
