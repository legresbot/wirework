/**
 * One page for the applications, for the runs of one and for one run: the
 * address says which, and the breadcrumbs in the bar lead back and change the
 * application (shell-crumbs.ts).
 */
import { demoPageData } from "@wirework/view-data-models-examples";
import { definePage } from "@app/services";

export default definePage({ initialState: () => demoPageData.applications });
