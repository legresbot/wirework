/**
 * The BAR across the window — ONLY presentation: the application's name, a
 * link to its first page, and the breadcrumbs behind it. The breadcrumbs are
 * the standard widget, mounted by the host itself (hooks/use-shell-crumbs.ts).
 */
import { HomeOutlined } from "@ant-design/icons";
import { ConfigProvider, Flex, theme } from "antd";
import { Link } from "react-router";
import { WidgetMount } from "@wirework/react";
import { DEMO_HOME } from "../host/routes";
import { useShellCrumbs } from "../hooks/use-shell-crumbs";

/** For the picture of a dark bar over a light page. */
const DARK = false;

function Bar() {
  const crumbs = useShellCrumbs();
  return (
    <Flex component="header" align="center" className="pg-bar" data-dark={DARK} data-testid="bar">
      <Link to={DEMO_HOME} className="pg-bar__home" aria-label="Wirework Playground">
        <HomeOutlined className="pg-bar__home-icon" aria-hidden />
        <span className="pg-bar__home-name">Wirework Playground</span>
      </Link>
      <span className="pg-bar__separator" aria-hidden>
        /
      </span>
      <div className="pg-bar__crumbs">
        <WidgetMount {...crumbs} />
      </div>
    </Flex>
  );
}

export function ShellBar() {
  return DARK ? (
    <ConfigProvider theme={{ algorithm: theme.darkAlgorithm }}>
      <Bar />
    </ConfigProvider>
  ) : (
    <Bar />
  );
}
