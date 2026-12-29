/**
 * THE WIDGET AS IT WOULD BE, while its form is filled in: what is typed, on the page's own data where the form names
 * some — and on the widget's sample where there is none yet, for an empty box shows nothing. Never the page's store
 * itself: the preview gets a copy of the values, and what it holds inside is left out. Pure.
 */
import { isPlainObject, storePathSchema, type WidgetPreviewSpec } from "@wirework/schema";
import type { WidgetFormState } from "./use-widget-form";

/** So many entries of a list are enough to see what it looks like. */
const SOME = 20;
const partOf = (value: unknown): unknown => (Array.isArray(value) ? value.slice(0, SOME) : value);

const recordOf = (value: unknown): Record<string, unknown> => (isPlainObject(value) ? value : {});

/** A tab's or a panel's own layout is not drawn here. */
const withoutLayouts = (entries: unknown): unknown =>
  Array.isArray(entries)
    ? entries.map((entry: unknown) =>
        Object.fromEntries(Object.entries(recordOf(entry)).filter(([name]) => name !== "content")),
      )
    : undefined;

export interface LivePreview extends WidgetPreviewSpec {
  /** Another one asks for another sandbox: its data is there from the start. */
  key: string;
}

/**
 * `placed` is the view model of a widget that is on the page: what the form does not show of it (columns written as
 * JSON) is part of how it looks.
 */
export function livePreview(
  { definition, settings, missing, collect }: Pick<WidgetFormState, "definition" | "settings" | "missing" | "collect">,
  read: (path: string) => unknown,
  placed?: unknown,
): LivePreview {
  const sample = recordOf(definition?.preview?.viewModel);
  const typed = collect();
  const { inputs } = typed.bindings;
  /** The sample's data for what the form reads, and for what the widget does not do without. */
  const sampleInputs = Object.entries(recordOf(sample["inputs"])).filter(
    ([port]) => Object.hasOwn(inputs, port) || definition?.io.inputs[port]?.required !== false,
  );
  const keeps = definition?.preview?.keeps ?? [];
  const live = Object.fromEntries(
    Object.entries(inputs).flatMap(([port, path]) => {
      if (keeps.includes(port)) return [];
      // One that is being typed is no path yet: a store throws at it.
      const value = storePathSchema.safeParse(path).success ? read(path) : undefined;
      return value === undefined ? [] : [[port, partOf(value)]];
    }),
  );
  const shown = new Set(["inputs", "on", "when", "appear", "disappear", ...settings.map(({ name }) => name)]);
  const lacking = new Set(missing.filter(({ kind }) => kind === "setting").map(({ name }) => name));
  const holds = definition?.contains ?? [];
  // The sample's own columns are for the sample's rows.
  const rest = placed === undefined ? (Object.keys(live).length === 0 ? sample : {}) : recordOf(placed);
  const own = (entries: [string, unknown][]) => entries.filter(([name]) => !holds.includes(name));
  const kept = Object.entries(sample).filter(([name]) => keeps.includes(name));
  return {
    key: JSON.stringify([definition?.type, inputs, Object.keys(live)]),
    seed: { ...definition?.preview?.seed, live },
    viewModel: {
      ...Object.fromEntries(own(Object.entries(rest)).filter(([name]) => !shown.has(name))),
      ...Object.fromEntries(own(Object.entries(sample)).filter(([name]) => lacking.has(name))),
      ...Object.fromEntries(own(Object.entries(typed.settings))),
      ...Object.fromEntries(kept),
      ...Object.fromEntries(
        holds.flatMap((name) => {
          const entries = withoutLayouts(typed.settings[name]) ?? sample[name];
          return entries === undefined ? [] : [[name, entries]];
        }),
      ),
      inputs: {
        ...Object.fromEntries(sampleInputs),
        ...Object.fromEntries(Object.keys(live).map((port) => [port, `live.${port}`])),
      },
    },
  };
}
