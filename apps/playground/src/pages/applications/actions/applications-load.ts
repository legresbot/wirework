/** What the page's `load` reaction calls: the applications to choose from, and what the address asks for. */
import { z } from "zod";
import { defineAction } from "@app/services";
import { APPLICATIONS, runsOf } from "../shared/applications";

const params = z.object({ application: z.string().default(""), run: z.string().default("") });

export default defineAction({
  name: "applications/load",
  description:
    "Put the applications into applications.options, and the runs the address names (route.params) into applications.rows",
  uses: [],
  handler:
    () =>
    ({ store }) => {
      const { application, run } = store.getAs("route.params", params) ?? { application: "", run: "" };
      const label = APPLICATIONS.find(({ value }) => value === application)?.label;
      const runs = runsOf(application);
      store.set("applications.options", APPLICATIONS);
      store.set("applications.rows", run === "" ? runs : runs.filter(({ id }) => id === run));
      store.set(
        "applications.shown",
        label === undefined
          ? "Choose an application in the line above"
          : run === ""
            ? `The runs of ${label}`
            : `Run ${run} of ${label}`,
      );
    },
});
