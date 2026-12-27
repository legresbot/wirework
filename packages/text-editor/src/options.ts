/** What a host gives both widgets, once for every page it has. */
import type { TextLabels } from "./labels";

export interface TextWidgetOptions {
  /** The host's own words, over the defaults (English). */
  labels?: Partial<TextLabels> | undefined;
}
