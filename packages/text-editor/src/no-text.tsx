/** What stands in a text's place when there is none to show: a few words, in the middle of the room it would have. */
import type { ReactNode } from "react";

export function NoText({ testId, children }: { testId: string; children: ReactNode }) {
  return (
    <p className="ww-text-none" role="status" data-testid={testId}>
      {children}
    </p>
  );
}
