/**
 * The BREADCRUMBS of the bar — the standard `breadcrumbs` widget, mounted by
 * the host as the menu is (use-shell-menu.ts). The address says where one is;
 * what a choice offers is read in the store of the page that is open.
 */
import { useEffect, useMemo, useState } from "react";
import { useLocation, useNavigate } from "react-router";
import { eventFilter } from "@wirework/schema";
import { createEventBus } from "@wirework/events";
import { createStore } from "@wirework/store";
import { useStorePath } from "@wirework/react";
import { antdBreadcrumbs } from "@wirework/antd-widgets";
import { crumbsAt } from "../shell-crumbs";
import { useOpenStore } from "./use-open-store";

const SHELL_CRUMBS = "crumbs";
const VIEW_MODEL = {
  inputs: { items: "shell.crumbs", values: "shell.at", options: "shell.options" },
  label: "Where you are",
  items: [],
};

export function useShellCrumbs() {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const line = useMemo(() => crumbsAt(pathname), [pathname]);
  const [{ store, bus }] = useState(() => ({
    store: createStore({ shell: { crumbs: line.items, at: line.values } }),
    bus: createEventBus(),
  }));

  useEffect(() => {
    store.set("shell.crumbs", line.items);
    store.set("shell.at", line.values);
  }, [store, line]);

  // A page opened anew has no list yet: the one the bar has is kept until the new one is there.
  const offered = useStorePath<unknown>(useOpenStore() ?? store, line.options);
  useEffect(() => {
    if (offered !== undefined || line.options === undefined) store.set("shell.options", offered);
  }, [store, offered, line]);

  // The widget only says where to; going there is the host's. Where one is already is no second step for Back.
  useEffect(
    () =>
      bus.subscribe(eventFilter(antdBreadcrumbs, "selected", { cell: SHELL_CRUMBS }), ({ payload }) => {
        void navigate(payload.href, { replace: payload.href === pathname });
      }),
    [bus, navigate, pathname],
  );

  return useMemo(
    () => ({ definition: antdBreadcrumbs, viewModel: VIEW_MODEL, store, bus, name: SHELL_CRUMBS }),
    [store, bus],
  );
}
