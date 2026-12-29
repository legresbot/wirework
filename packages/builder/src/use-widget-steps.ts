/**
 * THE STEPS OF SETTING A WIDGET UP (doc/ADR/0026-customization-ux.md "Adding a widget"): what is asked first, and —
 * for who wants more — the whole form in four parts, to be opened in any order. Each says shortly how it stands, as
 * numbers: the words are the UI's.
 */
import { useCallback, useMemo, useState } from "react";
import { firstFieldsOf, type FirstFields } from "./first-fields";
import type { FormGap, WidgetFormState } from "./use-widget-form";

/** `first` is what is asked first; the others are the parts of the form, each whole. */
export type WidgetStepName = "first" | "settings" | "inputs" | "events" | "conditions";

export interface WidgetStep {
  name: WidgetStepName;
  /** How much there is to set in it, and how much of that is. */
  count: number;
  filled: number;
  /** Something in it is still needed before the widget can be added or saved. */
  unfinished: boolean;
}

/** The part of the form each gap is filled in. */
const PART_OF: Record<FormGap["kind"], WidgetStepName> = {
  setting: "settings",
  items: "settings",
  input: "inputs",
  reaction: "events",
  action: "events",
  condition: "conditions",
};

const isSet = (value: string | boolean) => (typeof value === "boolean" ? value : value.trim() !== "");

/** The parts a widget has something in, with how each stands. Any widget can be shown under a condition. */
export function stepsOf(form: WidgetFormState, { settings, inputs, events }: FirstFields): WidgetStep[] {
  const isUnfinished = (name: WidgetStepName) => form.missing.some((gap) => PART_OF[gap.kind] === name);
  const does = form.events.filter(
    ({ writesBack, reactions }) =>
      (writesBack !== undefined && writesBack.path !== "") || reactions.some((reaction) => reaction.filled),
  );
  const part = (name: WidgetStepName, count: number, filled: number): WidgetStep[] =>
    count === 0 ? [] : [{ name, count, filled, unfinished: isUnfinished(name) }];
  return [
    { name: "first", count: settings.length + inputs.length + events.length, filled: 0, unfinished: false },
    ...part("settings", form.settings.length, form.settings.filter(({ value }) => isSet(value)).length),
    ...part("inputs", form.fields.length, form.fields.filter(({ value }) => isSet(value)).length),
    ...part("events", form.events.length, does.length),
    { name: "conditions", count: 0, filled: form.conditions.length, unfinished: isUnfinished("conditions") },
  ];
}

export function useWidgetSteps(form: WidgetFormState) {
  const { definition } = form;
  /**
   * What is asked first is settled when it is shown, and stays while somebody types in it: a field that is emptied must
   * not make way for another under the caret.
   */
  const settle = () => ({ definition, step: "first" as WidgetStepName, more: false, first: firstFieldsOf(form) });
  const [shown, setShown] = useState(settle);
  // State derived from a changed prop, set during render as React has it: another widget starts at its first fields.
  if (shown.definition !== definition) setShown(settle());

  const goTo = useCallback(
    (step: WidgetStepName) =>
      setShown((now) => ({ ...now, step, more: true, first: step === "first" ? firstFieldsOf(form) : now.first })),
    [form],
  );
  /** "More options" opens on the first part there is; "Fewer options" is back at what is asked first. */
  const { more, first, step } = shown;
  const steps = useMemo(() => stepsOf(form, first), [form, first]);
  const [, opensOn] = steps;
  const toggleMore = useCallback(() => {
    if (more) setShown((now) => ({ ...now, step: "first", more: false, first: firstFieldsOf(form) }));
    else goTo(opensOn?.name ?? "conditions");
  }, [more, form, goTo, opensOn]);

  return { step, more, first, steps, goTo, toggleMore };
}

export type WidgetStepsState = ReturnType<typeof useWidgetSteps>;
