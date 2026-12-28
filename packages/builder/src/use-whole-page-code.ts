/**
 * The code that writes and reads the WHOLE PAGE as text (page-text.ts), asked for when an edit begins that offers it
 * (doc/ADR/0018-lazy-widgets.md): nobody else downloads it. When it does not arrive, whoever shows the switch says so
 * and it is asked for again: by a press, or with the next edit.
 */
import { useCallback, useEffect, useReducer, useState } from "react";
import type * as PageText from "./page-text";

export interface WholePageCode {
  /** What the file has; undefined while it is not there. */
  module: typeof PageText | undefined;
  failed: boolean;
  loadAgain: () => void;
}

const load = () => import("./page-text");

export function useWholePageCode(needed: boolean): WholePageCode {
  const [{ module, failed }, setState] = useState<Pick<WholePageCode, "module" | "failed">>({
    module: undefined,
    failed: false,
  });
  const [asked, ask] = useReducer((times: number) => times + 1, 0);
  const waits = needed && module === undefined;
  useEffect(() => {
    if (!waits) return undefined;
    let wanted = true;
    load().then(
      (arrived) => {
        if (wanted) setState({ module: arrived, failed: false });
      },
      () => {
        if (wanted) setState({ module: undefined, failed: true });
      },
    );
    return () => {
      wanted = false;
    };
  }, [waits, asked]);
  const loadAgain = useCallback(() => {
    setState(({ module: there }) => ({ module: there, failed: false }));
    ask();
  }, []);
  return { module, failed, loadAgain };
}
