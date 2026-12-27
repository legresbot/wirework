/**
 * Playground shell — ONLY presentation (guidelines: render-only
 * components): the BAR across the window (components/shell-bar.tsx) and the
 * MENU at the left under it, which stay while the router swaps the page
 * beside them (`Outlet`). The menu is the standard `menu` widget, mounted by
 * the host itself (hooks/use-shell-menu.ts): its edge is dragged, and how wide
 * it is stays the user's across reloads.
 * Styling: Ant Design components plus the app's own semantic classes
 * (index.css); engine and widget packages stay on semantic CSS.
 */
import { Outlet } from "react-router";
import { WidgetMount } from "@wirework/react";
import { ShellBar } from "./components/shell-bar";
import { useShellMenu } from "./hooks/use-shell-menu";

export function App() {
  const menu = useShellMenu();
  return (
    <>
      <ShellBar />
      <div className="pg-shell">
        {/* As tall as the window under the bar and in view however far the page is scrolled. */}
        <aside className="pg-menu" data-testid="nav">
          <WidgetMount {...menu} />
        </aside>
        <main className="pg-main">
          <Outlet />
        </main>
      </div>
    </>
  );
}
