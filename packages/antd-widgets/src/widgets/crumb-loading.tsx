import { Spin } from "antd";

/** What stands in a choice's list while its options are on their way — and, the same to look at, while its code is. */
export function CrumbLoading() {
  return (
    <>
      <Spin size="small" /> Loading…
    </>
  );
}
