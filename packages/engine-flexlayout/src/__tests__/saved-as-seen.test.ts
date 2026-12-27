/**
 * What is saved is what was seen (doc/ADR/0003-layout-engines.md, FlexLayout): whatever is done to whatever layout, the
 * document that `asWritten` makes of it shows, when it is read again, the panes and the sizes that were on the screen.
 * Random layouts and actions, the same ones each time.
 */
import { Actions, DockLocation, Model, type Action, type IJsonModel, type Node } from "flexlayout-react";
import { expect, it } from "vitest";
import type { FlexLayoutModelJson } from "../schema";
import { asWritten, removeTab, tabIds } from "../tree";

type Part = Record<string, unknown> & { children?: Part[] };

/** The same numbers for the same seed, each below what is asked for. */
function numbers(seed: number): (below: number) => number {
  let state = seed;
  return (below) => {
    state = (state * 48271) % 2147483647;
    return state % below;
  };
}

/** Rows in rows, with and without ids and weights, as somebody could have written them. */
function randomLayout(next: (below: number) => number): FlexLayoutModelJson {
  let made = 0;
  const some = (part: Part): Part => (next(3) === 0 ? {} : part);
  const weight = () => some({ weight: [10, 25, 50, 60, 100][next(5)] });
  const id = () => (next(3) === 0 ? { id: `part-${made++}` } : {});
  const tab = (): Part => ({ type: "tab", id: `tab-${made++}`, name: "a tab", component: "cell" });
  const many = (make: () => Part) => Array.from({ length: 1 + next(3) }, make);
  const pane = (): Part => ({ type: "tabset", ...id(), ...weight(), children: many(tab) });
  const row = (depth: number): Part => ({
    type: "row",
    ...id(),
    ...weight(),
    children: many(() => (depth > 0 && next(2) === 0 ? row(depth - 1) : pane())),
  });
  return { layout: { ...row(3), weight: 100 } };
}

const read = (document: FlexLayoutModelJson) => Model.fromJson(structuredClone(document) as unknown as IJsonModel);
const writtenBy = (model: Model) => model.toJson() as unknown as FlexLayoutModelJson;

/** What is on the screen: the panes in their rows, how large each is, its tabs and the one in front. */
function seen(model: Model): unknown {
  const look = ({ type, id, weight = 100, selected = 0, children = [] }: Part): unknown =>
    type === "tab" ? id : [type, Number(weight).toFixed(3), type === "tabset" ? selected : "", children.map(look)];
  return look(writtenBy(model).layout as Part);
}

/** Something a person can do: put a tab elsewhere, press one, pull a splitter. */
function randomAction(model: Model, next: (below: number) => number): Action | undefined {
  const nodes: Node[] = [];
  model.visitNodes((node) => void nodes.push(node));
  const one = (type: string, of = nodes.filter((node) => node.getType() === type)) =>
    of[next(of.length)]?.getId() ?? "";
  const places = [DockLocation.CENTER, DockLocation.LEFT, DockLocation.RIGHT, DockLocation.TOP, DockLocation.BOTTOM];
  if (one("tab") === "") return undefined;
  const what = next(3);
  if (what === 0) return Actions.moveNode(one("tab"), one("tabset"), places[next(5)] ?? DockLocation.CENTER, -1);
  if (what === 1) return Actions.selectTab(one("tab"));
  // A splitter stands between two at least.
  const split = nodes.filter((node) => node.getType() === "row" && node.getChildren().length > 1);
  const row = split[next(split.length || 1)];
  return (
    row &&
    Actions.adjustWeights(
      row.getId(),
      row.getChildren().map(() => 10 + next(90)),
    )
  );
}

it("regression: what is saved shows the panes and the sizes that were on the screen, whatever was done", () => {
  for (let seed = 1; seed <= 400; seed++) {
    const next = numbers(seed);
    let written = randomLayout(next);
    let model = read(written);
    let drawn = writtenBy(model);
    for (let step = 1; step <= 6; step++) {
      const ids = tabIds(written);
      if (next(5) === 0 && ids.length > 1) {
        // A widget is removed from the document itself, which is read anew.
        written = removeTab(written, ids[next(ids.length)] ?? "");
        model = read(written);
        drawn = writtenBy(model);
        continue;
      }
      const action = randomAction(model, next);
      if (action === undefined) break;
      model.doAction(action);
      const now = writtenBy(model);
      written = asWritten(written, drawn, now);
      drawn = now;
      expect(seen(read(written)), `seed ${seed}, step ${step}`).toEqual(seen(model));
    }
  }
});
