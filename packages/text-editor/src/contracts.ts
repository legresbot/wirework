/**
 * The two widgets' CONTRACTS (doc/ADR/0034-text-editor-widgets.md): one text to write in, and two texts to read side by
 * side. Both have the same inputs and settings.
 *
 * They are data and stay in the application's bundle. Nothing here may import CodeMirror, not even by way of a component
 * of this package: one import and the editor is in everybody's download (scripts/check-bundle.mjs).
 */
import { z } from "zod";
import { defineContract, NO_EVENTS } from "@wirework/schema";

/** The languages a text can be in; what each of them is to the editor is in languages.ts. */
export const TEXT_LANGUAGES = ["text", "json"] as const;
export type TextLanguage = (typeof TEXT_LANGUAGES)[number];

export const TEXT_EDITOR_KIND = "text-editor";
export const TEXT_COMPARISON_KIND = "text-comparison";

/** What both are told: how the texts are called, the language they are in, and how much of them is seen. */
const settings = z.object({
  label: z.string().default("Text").describe("What the text is called"),
  compareWithLabel: z.string().default("Compared with").describe("What the text it is compared with is called"),
  language: z.enum(TEXT_LANGUAGES).default("text").describe("The language the text is in: its colours and its check"),
  rows: z.number().int().min(3).max(60).default(5).describe("Lines in view; a longer text scrolls"),
});

const ORIGINAL = '{\n  "name": "nightly",\n  "retries": 1,\n  "notify": "team"\n}';
const preview = {
  seed: { preview: { text: ORIGINAL.replace("1", "3"), original: ORIGINAL } },
  viewModel: {
    inputs: { value: "preview.text", compareWith: "preview.original" },
    label: "Settings",
    language: "json",
    rows: 5,
  },
};

/**
 * A text to WRITE in, controlled like every input: it lives at the `value` port, every change the person makes EMITS
 * `changed` with the text and whether it is valid in its language, and the default reaction writes it back. A text that
 * comes from the page's data — another widget wrote it, a server answered — is shown and not emitted. With `compareWith`
 * bound what differs from that text is marked, each difference has an undo, and the two can be seen side by side.
 */
export const textEditorContract = defineContract({
  kind: TEXT_EDITOR_KIND,
  description:
    "A textarea for a longer text, code or JSON, with line numbers and undo; with a second text to compare with it marks what differs",
  io: {
    inputs: {
      value: { description: "Store path holding the text", value: z.string(), default: "" },
      compareWith: {
        description: "Store path of a text to compare with: what differs from it is marked and can be undone",
        value: z.string(),
        required: false,
      },
    },
  },
  events: {
    changed: {
      description: "Fired on every change a person makes, with the text and whether it is valid in its language",
      payload: z.object({
        value: z.string(),
        valid: z.boolean(),
        message: z.string().optional(),
      }),
      primary: "value",
      writesBack: "value",
    },
  },
  settings,
  preview,
  asksFirst: { settings: ["label"], inputs: ["value"] },
  cellSize: "tall",
});

/** Two texts to READ side by side: what differs is marked, and two buttons lead from one difference to the next. */
export const textComparisonContract = defineContract({
  kind: TEXT_COMPARISON_KIND,
  description: "Two texts, code or JSON, to compare: read side by side, with what differs between them marked",
  io: {
    inputs: {
      value: { description: "Store path holding the text", value: z.string() },
      compareWith: { description: "Store path of the text it is compared with", value: z.string() },
    },
  },
  events: NO_EVENTS,
  settings,
  preview,
  asksFirst: { inputs: ["value", "compareWith"] },
  cellSize: "tall",
});
