/**
 * `breadcrumbs` contract — a LINE OF SMALL LINKS that says where one is and
 * leads back, in which a crumb can be a CHOICE: `Applications › Billing ▾ ›
 * Runs › Run 123456` — press "Billing", pick another application, be there.
 *
 * - The crumbs are a NAMED LIST setting (`items`: a `key`, a `label`, an
 *   optional `icon` and `href`), from the outermost to where one is. The
 *   optional `items` PORT (a store path holding the same list) wins over it.
 * - PLACES. `{name}` in a label or an address is filled from the optional
 *   `values` port: a store path holding a record, for example what the
 *   router matched (`route.params`). It selects a value and nothing more,
 *   as a table's link cell does: in an address the value is URL-encoded, in
 *   a label it is text. A crumb with a place that nothing fills is LEFT OUT,
 *   so one list serves every depth of an application: where no run is open,
 *   the line ends before "Run {run}".
 * - The LAST crumb shown is where one is, and marked as the current page —
 *   unless it is a choice at which nothing is chosen yet: that one only
 *   offers to go further. A crumb with an address is a link, the last one
 *   too: a link pressed with the keyboard may become the last crumb, and the
 *   keyboard stays on it.
 * - A CHOICE says `choice: true`. What is chosen is the value of its own key
 *   (`values.application` for the crumb `application`), and it is shown by
 *   the option's label; with nothing chosen it says `placeholder`. Any number
 *   of crumbs may be choices. The options are the `options` port — the
 *   list itself, or `{ <crumb's key>: list }` where several crumbs choose —
 *   else the crumb's own `options`. A bound port that holds nothing yet is a
 *   list on its way: "Loading…". Of a list that is wrong at one place the good
 *   options are offered, and the console says what was left out (`readOptions`).
 * - WHERE A CHOICE LEADS is written once, on the crumb: `to`, an address with
 *   places, filled with the values AS THEY WOULD BE AFTER THE CHOICE — the
 *   new one, and nothing for the crumbs behind it: a run of Billing is not
 *   one of Shop. An option may have an address of its own (`href`), which
 *   wins. Nothing for a crumb is nothing at its KEY: name a crumb as the place
 *   it fills (`run` for "Run {run}"), or a choice before it leaves the old run.
 * - A crumb with `choice` AND `href` is both: its name is the link, and an
 *   arrow beside it opens the choice. Without `href` the whole crumb opens it.
 * - The widget only says what the user did. `selected` — go there: a link was
 *   pressed, or an option with an address was picked; the page's reaction
 *   goes (`nav/follow`). `chosen` — an option without an address was picked:
 *   it is a value, and the page's reaction puts it where it belongs. Nothing
 *   is written back by itself: where one is, is what the page says.
 * - WHO MAY SEE WHAT IS THE SERVER'S TO SAY, as with the menu: it leaves an
 *   application out of the options, or says `disabled`. Neither protects
 *   anything; the page it leads to refuses the user itself.
 *
 * Implementations render a navigation named by `label` holding an ordered
 * list; every crumb is `data-testid="breadcrumb"` with `data-key`, and where
 * one is has `aria-current="page"`. A choice is a combobox named by the crumb's
 * label whose value is what is chosen, and its options are a listbox. The
 * line never wraps: where there is no room the outermost crumbs are folded
 * into a button that lists them; the last crumb and the choices always stay.
 */
import { z } from "zod";
import { defineContract, getPath, isPlainObject, KEBAB_NAME, PATH_SEGMENT, valueText } from "@wirework/schema";
import { menuHrefSchema } from "./menu";
import { choiceOptionSchema } from "./select";
import { cellHref } from "./table-cell";

const iconSchema = z.string().regex(KEBAB_NAME, "An icon name is kebab-case");

/** One thing a crumb may be changed to. */
export const breadcrumbOptionSchema = choiceOptionSchema
  .extend({
    icon: iconSchema.optional(),
    /** The caption the option stands under, with the others that name the same one. */
    group: z.string().min(1).optional(),
    /** Where this option leads, when it is not where the crumb's `to` says. May have places. */
    href: menuHrefSchema.optional(),
  })
  .strict();
export type BreadcrumbOption = z.infer<typeof breadcrumbOptionSchema>;

export const breadcrumbItemSchema = z
  .object({
    key: z.string().regex(PATH_SEGMENT, "A key is one path segment"),
    /** What the crumb says; `{name}` is a place filled from the values. The NAME of a choice. */
    label: z.string().min(1),
    /** The icon's name as the host registered it — the menu's icons. */
    icon: iconSchema.optional(),
    /** Where the crumb leads: an address of the application, which may have places. */
    href: menuHrefSchema.optional(),
    /** The crumb is a choice: a press opens the options. */
    choice: z.boolean().optional(),
    /** Where a choice leads: an address of the application with a place for what is chosen. */
    to: menuHrefSchema.optional(),
    /** What there is to choose from, unless the `options` port says. */
    options: z.array(breadcrumbOptionSchema).optional(),
  })
  .strict()
  .refine((item) => item.choice === true || (item.to === undefined && item.options === undefined), {
    message: "`to` and `options` are for a crumb that says `choice: true`",
    path: ["choice"],
  });
export type BreadcrumbItem = z.infer<typeof breadcrumbItemSchema>;

/** The options as the port holds them: one list, or a list per crumb that chooses. */
export const breadcrumbOptionsSchema = z.union([
  z.array(breadcrumbOptionSchema),
  z.record(z.string(), z.array(breadcrumbOptionSchema)),
]);
export type BreadcrumbOptions = z.infer<typeof breadcrumbOptionsSchema>;

/** What is wrong with the options a store holds, in words for the console; `crumb` where each crumb has a list of its own. */
export interface OptionsProblem {
  crumb?: string;
  text: string;
}

const knownPartsSchema = breadcrumbOptionSchema.strip();

/** The good options of a list: a broken one is left out, a part nobody knows is not taken along — and either is said. */
function readList(raw: unknown, said: (text: string) => void): BreadcrumbOption[] {
  if (!Array.isArray(raw)) {
    said("not a list of options");
    return [];
  }
  return raw.flatMap((entry: unknown, index) => {
    const read = knownPartsSchema.safeParse(entry);
    if (!read.success) {
      const [issue] = read.error.issues;
      const part = issue === undefined || issue.path.length === 0 ? "" : `${issue.path.join(".")}: `;
      said(`option ${index + 1} is left out — ${part}${issue?.message ?? "not an option"}`);
      return [];
    }
    for (const name of Object.keys(entry as object)) {
      if (!Object.hasOwn(knownPartsSchema.shape, name)) said(`an option has no "${name}" — it is ignored`);
    }
    return [read.data];
  });
}

/**
 * What a store path holds, as options: undefined while it holds nothing — the list is on its way — and else always a
 * list, with what is good in it. A server's answer that is wrong at one place is not a list that never comes.
 */
export function readOptions(raw: unknown): { options: BreadcrumbOptions | undefined; problems: OptionsProblem[] } {
  const problems: OptionsProblem[] = [];
  if (raw === undefined || raw === null) return { options: undefined, problems };
  if (!isPlainObject(raw)) return { options: readList(raw, (text) => problems.push({ text })), problems };
  const lists = Object.entries(raw)
    .filter(([, list]) => list !== undefined && list !== null)
    .map(([crumb, list]) => [crumb, readList(list, (text) => problems.push({ crumb, text }))] as const);
  return { options: Object.fromEntries(lists), problems };
}

export const breadcrumbValuesSchema = z.record(z.string(), z.unknown());
export type BreadcrumbValues = z.infer<typeof breadcrumbValuesSchema>;

const PLACE = /\{([^{}]+)\}/g;

/** A label with its places filled, as text; undefined when a place has no value. */
export function filledLabel(label: string, values: BreadcrumbValues): string | undefined {
  let missing = false;
  const text = label.replace(PLACE, (_, name: string) => {
    const value = valueText(getPath(values, name.trim()));
    if (value === "") missing = true;
    return value;
  });
  return missing ? undefined : text;
}

/**
 * A segment "." or "..", however it is written — a browser takes `%2e` for a dot and `\` for a slash: it walks up the
 * address with it, so the link would lead elsewhere than it says.
 */
const DOTS = /^[^?#]*[/\\](?:\.|%2e){1,2}(?=[/\\?#]|$)/i;

/** A browser takes these off the end of an address, and what is left may be such a segment after all. */
const CONTROL = /\p{Cc}/u;

/**
 * An address with its places filled, each value URL-encoded; undefined when a place has no value — and when what
 * comes out is no address of the application: the values may come from anywhere, so the result is checked, not only
 * the pattern.
 */
export function filledHref(pattern: string, values: BreadcrumbValues): string | undefined {
  let href: string | undefined;
  try {
    href = cellHref(pattern, values);
  } catch {
    // Half a character — an emoji cut in two — cannot be written into an address.
    return undefined;
  }
  if (href === undefined || DOTS.test(href) || CONTROL.test(href)) return undefined;
  return menuHrefSchema.safeParse(href).success ? href : undefined;
}

/** The values as they are once `value` is chosen at the crumb `key`: the crumbs behind it have none. */
export function valuesAfter(
  items: readonly BreadcrumbItem[],
  key: string,
  value: string,
  values: BreadcrumbValues,
): BreadcrumbValues {
  const at = items.findIndex((item) => item.key === key);
  const behind = new Set(items.slice(at + 1).map((item) => item.key));
  return { ...Object.fromEntries(Object.entries(values).filter(([name]) => !behind.has(name))), [key]: value };
}

/** An option as it is offered: its words, and where it leads when it leads somewhere. */
export interface OfferedOption {
  value: string;
  text: string;
  icon?: string;
  group?: string;
  href?: string;
  disabled: boolean;
}

/** A crumb as it is shown. */
export interface Crumb {
  key: string;
  text: string;
  icon?: string;
  href?: string;
  /** What a choice is: its name, the value chosen ("" for none) and what is offered — undefined while nobody has said. */
  choice?: { name: string; value: string; options: readonly OfferedOption[] | undefined };
}

const optionsOf = (
  item: BreadcrumbItem,
  offered: BreadcrumbOptions | undefined,
): readonly BreadcrumbOption[] | undefined => {
  if (Array.isArray(offered)) return offered;
  return offered !== undefined && Object.hasOwn(offered, item.key) ? offered[item.key] : item.options;
};

/** The line as it is shown with these values: the places filled, a crumb with an empty place left out. */
export function crumbsOf(
  items: readonly BreadcrumbItem[],
  values: BreadcrumbValues,
  offered: BreadcrumbOptions | undefined,
  placeholder: string,
): Crumb[] {
  return items.flatMap((item): Crumb[] => {
    const href = item.href === undefined ? undefined : filledHref(item.href, values);
    const own = {
      key: item.key,
      ...(item.icon === undefined ? {} : { icon: item.icon }),
      ...(href === undefined ? {} : { href }),
    };
    if (item.choice !== true) {
      const text = filledLabel(item.label, values);
      return text === undefined || (item.href !== undefined && href === undefined) ? [] : [{ ...own, text }];
    }
    const value = valueText(getPath(values, item.key));
    const options = optionsOf(item, offered)?.map((option): OfferedOption => {
      const pattern = option.href ?? item.to;
      const leads =
        pattern === undefined || option.disabled === true
          ? undefined
          : filledHref(pattern, valuesAfter(items, item.key, option.value, values));
      return {
        value: option.value,
        text: option.label ?? option.value,
        // Also one that is to lead somewhere and has no address the application would go to: a press would do nothing.
        disabled: option.disabled === true || (pattern !== undefined && leads === undefined),
        ...(option.icon === undefined ? {} : { icon: option.icon }),
        ...(option.group === undefined ? {} : { group: option.group }),
        ...(leads === undefined ? {} : { href: leads }),
      };
    });
    const chosen = options?.find((option) => option.value === value);
    return [
      {
        ...own,
        text: chosen?.text ?? (value === "" ? placeholder : value),
        choice: { name: item.label, value, options },
      },
    ];
  });
}

export const breadcrumbsContract = defineContract({
  kind: "breadcrumbs",
  description: "A line of small links that says where one is; a crumb can be a choice, for example of the application",
  io: {
    inputs: {
      values: {
        description:
          "Store path holding what fills the places of the crumbs, { <name>: value } — for example route.params; a choice's value is at its crumb's key (optional)",
        value: breadcrumbValuesSchema,
        required: false,
      },
      options: {
        description:
          "Store path holding what a choice offers: [{ value, label?, icon?, group?, href?, disabled? }], or { <crumb's key>: such a list } for several choices (optional; wins over the crumb's own options)",
        value: breadcrumbOptionsSchema,
        required: false,
      },
      items: {
        description: "Store path holding the crumbs (optional; wins over the items setting)",
        value: z.array(breadcrumbItemSchema),
        required: false,
      },
    },
  },
  events: {
    selected: {
      description:
        "Fired when the user goes somewhere: a crumb's link pressed, or an option with an address picked — call nav/follow",
      payload: z.object({ key: z.string(), href: z.string(), value: z.string().optional() }),
      primary: "href",
    },
    chosen: {
      description:
        "Fired when the user picks an option without an address, with the crumb's key, the value, and the values as they are then (nothing for the crumbs behind it) — set the path of the values from `values`",
      payload: z.object({ key: z.string(), value: z.string(), values: breadcrumbValuesSchema }),
      primary: "value",
    },
  },
  settings: z.object({
    label: z.string().min(1).default("Breadcrumbs").describe("The accessible name of the navigation"),
    items: z
      .array(breadcrumbItemSchema)
      .default([
        { key: "home", label: "Home", href: "/" },
        { key: "here", label: "Here" },
      ])
      .describe(
        "The crumbs, from the outermost to where one is; {name} in a label or an address is filled from values. A crumb's key is the name of the place it fills: a choice before it empties that place",
      ),
    placeholder: z.string().min(1).default("Select…").describe("Shown at a choice while nothing is chosen"),
  }),
  asksFirst: { settings: ["items"] },
  preview: {
    seed: { preview: { at: { application: "billing", run: "123456" } } },
    viewModel: {
      inputs: { values: "preview.at" },
      on: { chosen: [{ set: "preview.at", from: "values" }] },
      items: [
        { key: "applications", label: "Applications", href: "/applications" },
        {
          key: "application",
          label: "Application",
          choice: true,
          options: [
            { value: "billing", label: "Billing" },
            { value: "shop", label: "Shop" },
          ],
        },
        { key: "run", label: "Run {run}" },
      ],
    },
  },
});
