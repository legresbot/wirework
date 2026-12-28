/**
 * The page of the TEXT EDITOR and the TEXT COMPARISON (doc/ADR/0034-text-editor-widgets.md), both LAZY
 * (doc/ADR/0018-lazy-widgets.md): their code is asked for here only.
 */
import { demoPageData } from "@wirework/view-data-models-examples";
import { definePage } from "@app/services";

export default definePage({ initialState: () => demoPageData.editor });
