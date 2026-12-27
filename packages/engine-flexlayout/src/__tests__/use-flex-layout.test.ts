/**
 * What the renderer reports of the library's model (doc/ADR/0003-layout-engines.md, FlexLayout): a change of the user's,
 * once, and nothing else that the library does to its model. Drawn on the server, which is enough for a hook that gives
 * its functions away.
 */
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { Actions, Model, type Action } from "flexlayout-react";
import { describe, expect, it, vi } from "vitest";
import type { FlexLayoutModelJson, FlexLayoutPage } from "../schema";
import { useFlexLayout } from "../useFlexLayout";

const pane = (weight: number, ...ids: string[]) => ({
  type: "tabset",
  id: `pane-${ids.join("-")}`,
  weight,
  children: ids.map((id) => ({ type: "tab", id, name: id, component: "cell" })),
});
const written: FlexLayoutModelJson = {
  layout: { type: "row", id: "row", children: [pane(30, "a", "b"), pane(70, "c")] },
};

function drawn(model: FlexLayoutModelJson, { editable = true } = {}) {
  const template: FlexLayoutPage = { engine: "flexlayout", cells: [], model };
  const onChange = vi.fn<(change: FlexLayoutModelJson) => void>();
  let state: ReturnType<typeof useFlexLayout> | undefined;
  const cellById = () => undefined;
  const renderCell = () => null;
  function Probe() {
    state = useFlexLayout({ template, cells: [], cellById, editable, onChange, renderCell });
    return null;
  }
  renderToStaticMarkup(createElement(Probe));
  if (state === undefined) throw new Error("nothing was drawn");
  const { model: library, onModelChange } = state;
  /** The library does it, and says so. */
  const act = (action: Action) => {
    library.doAction(action);
    onModelChange(library, action);
  };
  return { act, onChange };
}

/** A splitter while it is still pulled. */
const pulling = (weights: number[]) => {
  return Actions.adjustWeights("row", weights).setAdjusting(true);
};

describe("what is reported", () => {
  it("is a splitter once, when it is let go", () => {
    const { act, onChange } = drawn(written);
    for (const weight of [40, 50, 60]) act(pulling([weight, 100 - weight]));
    expect(onChange).not.toHaveBeenCalled();
    act(Actions.adjustWeights("row", [60, 40]));
    expect(onChange).toHaveBeenCalledOnce();
    expect(onChange.mock.lastCall?.[0]).toEqual({
      layout: { type: "row", id: "row", children: [pane(60, "a", "b"), pane(40, "c")] },
    });
  });

  it("is nothing where nothing was changed: the open tab pressed, a pane pressed, the tabs made to be dragged", () => {
    const { act, onChange } = drawn(written);
    act(Actions.selectTab("a"));
    act(Actions.setActiveTabset("pane-c", Model.MAIN_LAYOUT_ID));
    act(Actions.updateModelAttributes({ tabEnableDrag: false }));
    expect(onChange).not.toHaveBeenCalled();
    act(Actions.selectTab("b"));
    expect(onChange).toHaveBeenCalledOnce();
  });

  it("is nothing where a pane is alone in its row and has another weight there than is seen, until something is changed", () => {
    const alone = { type: "row", children: [pane(70, "c")] };
    const { act, onChange } = drawn({ layout: { type: "row", id: "row", children: [pane(100, "a", "b"), alone] } });
    act(Actions.selectTab("a"));
    expect(onChange).not.toHaveBeenCalled();
    act(Actions.selectTab("b"));
    expect(JSON.stringify(onChange.mock.lastCall?.[0])).not.toContain("70");
  });

  it("is nothing while the page is only looked at", () => {
    const { act, onChange } = drawn(written, { editable: false });
    act(Actions.selectTab("b"));
    expect(onChange).not.toHaveBeenCalled();
  });
});
