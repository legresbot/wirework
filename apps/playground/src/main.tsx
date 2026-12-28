import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App as AntApp } from "antd";
import "antd/dist/reset.css";
import "@wirework/react/styles.css";
import "@wirework/engine-flex-rows/styles.css";
import "@wirework/engine-css-grid/styles.css";
import "@wirework/engine-react-grid-layout/styles.css";
import "@wirework/engine-gridstack/styles.css";
import "@wirework/engine-flexlayout/styles.css";
import "@wirework/antd-widgets/styles.css";
import "@wirework/ag-grid/styles.css";
// … with those of @wirework/text-editor, whose editor is a page's layout's, too.
import "@wirework/antd-builder/styles.css";
import "./index.css";
import { RouterProvider } from "react-router/dom";
import { installDevtoolsCommand } from "./devtools";
import { createInsideHistory } from "./host/inside-history";
import { createPlaygroundRouter } from "./host/router";

const container = document.getElementById("root");
if (!container) throw new Error("Missing #root element");

// `wirework.devtools(true)` in the console connects every store to Redux DevTools (devtools.ts).
installDevtoolsCommand();
const root = createRoot(container);
const inside = createInsideHistory(window);
// Loaded again inside a widget, the page is opened from its start: the router begins at the page's own entry.
void inside.ready().then(() => {
  // Once, outside React: the router owns the playground's boot (host/router.tsx).
  const router = createPlaygroundRouter(inside);
  root.render(
    <StrictMode>
      {/* antd's App: theme-aware defaults (typography, colours) for everything below. */}
      <AntApp>
        <RouterProvider router={router} />
      </AntApp>
    </StrictMode>,
  );
});
