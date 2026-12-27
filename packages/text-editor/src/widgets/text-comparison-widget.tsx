/**
 * The TEXT COMPARISON on a page — the module a page that shows one loads (index.ts): two texts of the page's data side by
 * side, to read. Render-only: logic in use-text-comparison-widget.
 */
import type { ContractProps } from "@wirework/schema";
import type { textComparisonContract } from "../contracts";
import type { TextWidgetOptions } from "../options";
import { TextComparison } from "../text-comparison";
import { TextField } from "./text-field";
import { useTextComparisonWidget } from "./use-text-comparison-widget";

export function createTextComparison(options: TextWidgetOptions) {
  return function TextComparisonWidget({ viewModel, store }: ContractProps<typeof textComparisonContract>) {
    const comparison = useTextComparisonWidget(store, viewModel, options);
    return (
      <TextField rows={viewModel.rows}>
        <TextComparison language={viewModel.language} {...comparison} />
      </TextField>
    );
  };
}
