/**
 * Whether a person's own document may be read at all. It is refused WHOLE
 * when it is not what the schema says — a setting that holds wiring, a key
 * nobody knows — or of a data format this version does not read
 * (doc/ADR/0017-versioning-and-upgrades.md): the page shows without it and
 * says why. One answer for everybody who reads it: `overlayLayers`
 * (layers.ts) makes no layer of a document refused here, so the page, the
 * layouts inside its containers, the builder and validation cannot differ.
 */
import { userViewModelsSchema, type UserViewModels } from "@wirework/schema";
import { issuesText } from "./messages";
import { stampProblem, type Migrations } from "./migrations";

/** The document as it may be read, or why it is refused; neither when there is none. */
export interface CheckedOverlay {
  overlay?: UserViewModels;
  problem?: string;
}

/**
 * What the schema said of a document: asked for every layer list made of it,
 * and a document in the store is never changed in place. What is kept is the
 * schema's own copy, so not even one that is could slip something in later.
 */
const parsed = new WeakMap<object, CheckedOverlay>();

function read(userViewModels: UserViewModels): CheckedOverlay {
  const result = userViewModelsSchema.safeParse(userViewModels);
  return result.success
    ? { overlay: result.data }
    : { problem: `user view models ignored: ${issuesText(result.error)}` };
}

/**
 * The user overlay when it is structurally valid; otherwise undefined and
 * WHY — an invalid overlay is ignored as a whole, and that must be visible.
 */
export function checkOverlay(userViewModels: UserViewModels | undefined, migrations?: Migrations): CheckedOverlay {
  if (userViewModels === undefined) return {};
  // The boundary: what a host stored may be anything. A document this version cannot read — saved by a newer one,
  // say — is not guessed at: the page shows without it, and it is never written over.
  const stored = userViewModels as { versions?: unknown } | null;
  const unread = stampProblem(stored?.versions, migrations);
  if (unread !== undefined) return { problem: `user view models ignored: ${unread}` };
  if (typeof stored !== "object" || stored === null) return read(userViewModels);
  const known = parsed.get(stored);
  if (known !== undefined) return known;
  const checked = read(userViewModels);
  parsed.set(stored, checked);
  return checked;
}
