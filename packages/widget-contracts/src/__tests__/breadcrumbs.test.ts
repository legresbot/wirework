import { describe, expect, it } from "vitest";
import {
  breadcrumbItemSchema,
  breadcrumbsContract,
  crumbsOf,
  filledHref,
  filledLabel,
  readOptions,
  valuesAfter,
  type BreadcrumbItem,
  type BreadcrumbOptions,
  type BreadcrumbValues,
} from "../breadcrumbs";

const items: BreadcrumbItem[] = [
  { key: "applications", label: "Applications", href: "/applications" },
  { key: "application", label: "Application", choice: true, to: "/applications/{application}/runs" },
  { key: "runs", label: "Runs", href: "/applications/{application}/runs" },
  { key: "run", label: "Run {run}" },
];
const offered = [
  { value: "billing", label: "Billing" },
  { value: "shop", label: "Shop", href: "/shop" },
  { value: "payroll", disabled: true },
];
const line = (values: BreadcrumbValues, options: BreadcrumbOptions | undefined = offered, own = items) =>
  crumbsOf(own, values, options, "Select…");
const texts = (values: BreadcrumbValues, options?: BreadcrumbOptions) =>
  line(values, options).map((crumb) => crumb.text);
/** What the choice of the line offers. */
const optionsAt = (values: BreadcrumbValues, options?: BreadcrumbOptions, own = items) =>
  line(values, options, own).find((crumb) => crumb.choice !== undefined)?.choice?.options;

describe("crumbsOf — one list for every depth", () => {
  it("fills the places, and leaves out a crumb with a place that nothing fills", () => {
    expect(texts({ application: "billing", run: 123456 })).toEqual(["Applications", "Billing", "Runs", "Run 123456"]);
    expect(texts({ application: "billing" })).toEqual(["Applications", "Billing", "Runs"]);
    expect(texts({})).toEqual(["Applications", "Select…"]);
  });

  it("shows what is chosen by its label, and by its value where nobody knows the label", () => {
    expect(texts({ application: "payroll" })[1]).toBe("payroll");
    expect(texts({ application: "unheard-of" })[1]).toBe("unheard-of");
    expect(line({ application: "billing" })[1]?.choice).toMatchObject({ name: "Application", value: "billing" });
  });

  it("leaves out a crumb whose address the values make unusable: a link that leads nowhere is none", () => {
    expect(line({ application: ".." }).map((crumb) => crumb.key)).toEqual(["applications", "application"]);
  });
});

describe("crumbsOf — what a choice offers", () => {
  it("leads where the crumb says, with the option in its place, or where the option itself says", () => {
    expect(optionsAt({ application: "billing" })?.map((option) => option.href)).toEqual([
      "/applications/billing/runs",
      "/shop",
      undefined,
    ]);
  });

  it("fills an address with the values as they are AFTER the pick: nothing of the crumbs behind it", () => {
    const own = items.map((item) => (item.key === "application" ? { ...item, to: "/a/{application}/{run}" } : item));
    // A run of Billing is none of Shop: the address has a place nobody fills, so there is nowhere to go.
    expect(optionsAt({ application: "billing", run: "1" }, [{ value: "shop" }], own)).toEqual([
      { value: "shop", text: "shop", disabled: true },
    ]);
  });

  it("disables an option that is to lead somewhere and has no address the application goes to", () => {
    expect(optionsAt({}, [{ value: ".." }, { value: "a/b" }])).toEqual([
      { value: "..", text: "..", disabled: true },
      { value: "a/b", text: "a/b", disabled: false, href: "/applications/a%2Fb/runs" },
    ]);
  });

  it("has no address where nobody gave one: the pick is a value", () => {
    const own: BreadcrumbItem[] = [{ key: "application", label: "Application", choice: true }];
    expect(optionsAt({}, [{ value: "billing" }], own)).toEqual([
      { value: "billing", text: "billing", disabled: false },
    ]);
  });

  it("takes the port's list before the crumb's own, and each crumb its own list where the port holds several", () => {
    const own: BreadcrumbItem[] = [
      { key: "application", label: "Application", choice: true, options: [{ value: "own" }] },
      { key: "environment", label: "Environment", choice: true, options: [{ value: "own" }] },
    ];
    const of = (options: BreadcrumbOptions | undefined) =>
      crumbsOf(own, {}, options, "Select…").map((crumb) => crumb.choice?.options?.map((option) => option.value));
    expect(of(undefined)).toEqual([["own"], ["own"]]);
    expect(of([{ value: "port" }])).toEqual([["port"], ["port"]]);
    expect(of({ environment: [{ value: "port" }] })).toEqual([["own"], ["port"]]);
  });

  it("knows of no list while nobody has said: that is not an empty one", () => {
    expect(crumbsOf(items, {}, undefined, "Select…")[1]?.choice?.options).toBeUndefined();
    expect(optionsAt({}, [])).toEqual([]);
  });

  // A name every object has is no list of options.
  it("is not taken in by a crumb named as something every object has", () => {
    const own: BreadcrumbItem[] = [{ key: "constructor", label: "C", choice: true }];
    expect(crumbsOf(own, {}, {}, "Select…")[0]?.choice?.options).toBeUndefined();
  });
});

describe("filledHref — no value leads out of the application", () => {
  it("encodes a value: it is one segment, whatever is in it", () => {
    expect(filledHref("/a/{x}", { x: "b c/d?e#f" })).toBe("/a/b%20c%2Fd%3Fe%23f");
    expect(filledHref("/a/{x}", { x: 0 })).toBe("/a/0");
  });

  it("gives no address for a place without a value", () => {
    for (const x of [undefined, null, ""]) expect(filledHref("/a/{x}", { x })).toBeUndefined();
  });

  it("gives none for half a character, which no address can hold", () => {
    expect(filledHref("/a/{x}", { x: "\uD83D" })).toBeUndefined();
    expect(filledHref("/a/{x}", { x: "\uD83D\uDE00" })).toBe("/a/%F0%9F%98%80");
  });

  it("gives none for a segment that walks up", () => {
    for (const x of [".", ".."]) {
      expect(filledHref("/a/{x}", { x })).toBeUndefined();
      expect(filledHref("/a/{x}/b", { x })).toBeUndefined();
    }
    expect(filledHref("/a/{x}", { x: "..." })).toBe("/a/...");
  });

  it("gives none for one that walks up in another writing: `%2e` is a dot to a browser, and `\\` a slash", () => {
    for (const href of ["/a/%2e%2e/%2E%2e/admin", "/a\\..\\b", "/a/.%2E", "/a/%2e?b"]) {
      expect(filledHref(href, {}), href).toBeUndefined();
    }
    for (const href of ["/a/v1.2/.b", "/a/...", "/a?next=/../b"]) expect(filledHref(href, {})).toBe(href);
  });

  it("gives none with a control character: a browser takes it off the end, and what is left may walk up", () => {
    for (const href of ["/a/b/..\u0001", "/a/b/%2e%2e\u0000", "/a\u001F", "/a/\u007F/b", "/a/\u0085"]) {
      expect(filledHref(href, {}), JSON.stringify(href)).toBeUndefined();
    }
    // As a value it is written out, and is a segment like any other.
    expect(filledHref("/a/{x}", { x: "..\u0001" })).toBe("/a/..%01");
  });

  it("gives only addresses the browser reads as they are written, segment by segment", () => {
    const parts = ["/", "\\", ".", "%2e", "%2E", "a", "?", "#", "\u0001"];
    const grow = (text: string, left: number): string[] =>
      left === 0 ? [text] : [text, ...parts.flatMap((part) => grow(text + part, left - 1))];
    const read = grow("/a", 4).flatMap((written) => filledHref(written, {}) ?? []);
    expect(read.length).toBeGreaterThan(1000);
    const segments = (path: string) => path.split(/[?#]/)[0]?.split(/[/\\]/).length;
    expect(read.filter((href) => segments(href) !== segments(new URL(href, "https://here.example").pathname))).toEqual(
      [],
    );
  });

  it("cannot be made another site or a script, also where a value stands first", () => {
    for (const x of [
      "/elsewhere.example",
      "\\elsewhere.example",
      "//elsewhere.example",
      "javascript:alert(1)",
      "\t/x",
    ]) {
      const href = filledHref("/{x}", { x });
      expect(href === undefined || new URL(href, "https://here.example").origin === "https://here.example").toBe(true);
      expect(href ?? "/").toMatch(/^\/(?![/\\])/);
    }
  });
});

describe("filledLabel — a place is text", () => {
  it("fills every place, nested ones too, and is no label with one empty", () => {
    expect(filledLabel("Run {run.id} of {name}", { run: { id: 7 }, name: "Billing" })).toBe("Run 7 of Billing");
    expect(filledLabel("Run {run.id} of {name}", { run: { id: 7 } })).toBeUndefined();
    expect(filledLabel("Runs", {})).toBe("Runs");
  });
});

describe("valuesAfter — a choice empties what stands behind it", () => {
  it("keeps what stands before it and what is no crumb", () => {
    expect(
      valuesAfter(items, "application", "shop", { applications: 1, application: "billing", run: "1", q: "x" }),
    ).toEqual({ applications: 1, application: "shop", q: "x" });
  });
});

describe("breadcrumbItemSchema — what a crumb may say", () => {
  const takes = (item: object) => breadcrumbItemSchema.safeParse({ key: "a", label: "A", ...item }).success;

  it("takes addresses of the application only, with places or without", () => {
    expect(takes({ href: "/a/{b}" })).toBe(true);
    for (const href of ["https://elsewhere.example", "//elsewhere.example", "/\\x", "javascript:alert(1)", "a"]) {
      expect(takes({ href })).toBe(false);
      expect(takes({ choice: true, to: href })).toBe(false);
      expect(takes({ choice: true, options: [{ value: "x", href }] })).toBe(false);
    }
  });

  it("has a choice's settings only on a choice", () => {
    expect(takes({ choice: true, to: "/{a}", options: [{ value: "x" }] })).toBe(true);
    expect(takes({ to: "/{a}" })).toBe(false);
    expect(takes({ options: [] })).toBe(false);
  });

  it("names no part it does not know, and has a key of one path segment", () => {
    expect(takes({ colour: "red" })).toBe(false);
    expect(takes({ key: "a.b" })).toBe(false);
  });
});

describe("readOptions — a list wrong at one place is still a list", () => {
  const read = (raw: unknown) => readOptions(raw).options;
  const said = (raw: unknown) =>
    readOptions(raw).problems.map(({ crumb, text }) => (crumb === undefined ? text : `${crumb}: ${text}`));

  it("keeps an option with a part nobody knows, without that part, and says which", () => {
    const list = [
      { value: "billing", id: 6 },
      { value: "shop", label: "Shop", id: 7 },
    ];
    expect(read(list)).toEqual([{ value: "billing" }, { value: "shop", label: "Shop" }]);
    expect(new Set(said(list))).toEqual(new Set(['an option has no "id" — it is ignored']));
  });

  it("leaves out a broken option, offers the others, and says which one and why", () => {
    const list = [{ value: "a", href: "https://elsewhere.example" }, { value: "b" }, { label: "C" }, 4];
    expect(read(list)).toEqual([{ value: "b" }]);
    expect(said(list)).toEqual([
      expect.stringMatching(/^option 1 is left out — href: /),
      "option 3 is left out — value: Required",
      expect.stringMatching(/^option 4 is left out — Expected object/),
    ]);
  });

  it("does so in each crumb's own list, and names the crumb", () => {
    const lists = { application: [{ value: "a" }], environment: [{}, { value: "b" }], region: "none" };
    expect(read(lists)).toEqual({ application: [{ value: "a" }], environment: [{ value: "b" }], region: [] });
    expect(said(lists)).toEqual([
      "environment: option 1 is left out — value: Required",
      "region: not a list of options",
    ]);
  });

  it("has no list yet only while nothing is there; what is no list is an empty one", () => {
    for (const raw of [undefined, null]) expect(readOptions(raw)).toEqual({ options: undefined, problems: [] });
    expect(read({ application: undefined })).toEqual({});
    for (const raw of ["a", 0, false])
      expect(readOptions(raw)).toEqual({ options: [], problems: [{ text: "not a list of options" }] });
    expect(readOptions([])).toEqual({ options: [], problems: [] });
  });
});

describe("the `options` port", () => {
  it("takes a list of options, or one for each crumb, and nothing else", () => {
    const { value } = breadcrumbsContract.io.inputs.options;
    expect(value.safeParse([{ value: "a", href: "https://elsewhere.example" }]).success).toBe(false);
    expect(value.safeParse({ application: [{ value: "a" }] }).success).toBe(true);
    expect(value.safeParse("a").success).toBe(false);
  });
});
