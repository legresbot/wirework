/**
 * The layout engines as this host registers them: a page template names one (doc/ADR/0003-layout-engines.md). The two
 * on CSS alone are in what every page downloads; of the three on a library the RULES are there and the library is asked
 * for by the first page that uses it (doc/ADR/0018-lazy-widgets.md), through the demo's request tracking, as the code
 * of the lazy widgets is.
 */
import { cssGridEngine } from "@wirework/engine-css-grid";
import { flexRowsEngine } from "@wirework/engine-flex-rows";
import { flexLayoutRules, loadFlexLayoutView } from "@wirework/engine-flexlayout/lazy";
import { gridstackRules, loadGridstackView } from "@wirework/engine-gridstack/lazy";
import { loadGridLayoutView, reactGridLayoutRules } from "@wirework/engine-react-grid-layout/lazy";
import { defineLayoutEngine } from "@wirework/react";
import { loadedCode } from "../api/requests";

const reactGridLayoutEngine = defineLayoutEngine({
  ...reactGridLayoutRules,
  load: () => loadedCode(reactGridLayoutRules.name, loadGridLayoutView),
});
const gridstackEngine = defineLayoutEngine({
  ...gridstackRules,
  load: () => loadedCode(gridstackRules.name, loadGridstackView),
});
const flexLayoutEngine = defineLayoutEngine({
  ...flexLayoutRules,
  load: () => loadedCode(flexLayoutRules.name, loadFlexLayoutView),
});

export const engines = [reactGridLayoutEngine, flexRowsEngine, cssGridEngine, gridstackEngine, flexLayoutEngine];
