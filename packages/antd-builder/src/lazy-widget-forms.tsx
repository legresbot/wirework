/**
 * The forms a widget is set up in, as a host renders them: their code is a chunk of its own
 * (doc/ADR/0018-lazy-widgets.md), for most people who see a page never change it. It is asked for when an edit BEGINS
 * (`useFormsAhead`, the customize bar's), not when a form opens: by the time a widget's Edit is found it is there. A
 * host without the bar gets it with the first form it renders; until then, and when it does not arrive, the place of
 * the form says so.
 */
import { useEffect, useRef, useState, type FocusEventHandler, type ReactNode } from "react";
import { lazyComponent, loadingOf } from "@wirework/react";
import { useFocusBack } from "./use-pick-focus";
import type { WidgetBuilderProps } from "./widget-builder";
import type { WidgetEditorProps } from "./widget-editor";

const forms = () => import("./widget-forms");
const options = { name: "widget form", failed: "The form could not be loaded." };

const LateBuilder = lazyComponent<WidgetBuilderProps>(
  async () => ({ default: (await forms()).WidgetBuilder }),
  options,
);
const LateEditor = lazyComponent<WidgetEditorProps>(async () => ({ default: (await forms()).WidgetEditor }), options);

/** The place of a form. "Load again" goes when it is pressed: the keyboard stays here, and so is in the form when that comes. */
function Place({
  of,
  onFocus,
  children,
}: {
  of: unknown;
  onFocus?: FocusEventHandler | undefined;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const loading = loadingOf(of);
  return (
    <div
      ref={ref}
      tabIndex={-1}
      onFocus={onFocus}
      onClickCapture={() => {
        if (loading?.snapshot().status === "failed") ref.current?.focus();
      }}
    >
      {children}
    </div>
  );
}

/** Add a widget: widget-builder.tsx. As a dialog it has no place before it is asked for: nothing says that it loads. */
export function WidgetBuilder(props: WidgetBuilderProps) {
  const [isAsked, setAsked] = useState(false);
  // State derived from a changed prop, set during render as React has it: once there it stays, to say what was added.
  if (props.asked !== undefined && !isAsked) setAsked(true);
  if (props.onClose !== undefined && !isAsked) return null;
  return (
    <Place of={LateBuilder}>
      <LateBuilder {...props} />
    </Place>
  );
}

/** Set up a widget of the page: widget-editor.tsx. The button that opened it gets the keyboard back, however late the form came. */
export function WidgetEditor(props: WidgetEditorProps) {
  const onFocus = useFocusBack();
  return (
    <Place of={LateEditor} onFocus={onFocus}>
      <LateEditor {...props} />
    </Place>
  );
}

/** The page is being changed: the forms will be wanted — also those that did not arrive when they were last asked for. */
export function useFormsAhead(editing: boolean): void {
  useEffect(() => {
    if (!editing) return;
    for (const form of [LateBuilder, LateEditor]) {
      loadingOf(form)?.retry();
      loadingOf(form)?.preload();
    }
  }, [editing]);
}
