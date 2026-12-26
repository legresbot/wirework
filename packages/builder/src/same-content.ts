/**
 * Whether two pieces of a page SAY the same, whatever the order of their keys. An edit leaves by reference what it
 * does not change, so two trees are compared only where they differ.
 */
import { isPlainObject } from "@wirework/schema";

export function sameContent(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (Array.isArray(a) && Array.isArray(b)) {
    return a.length === b.length && a.every((item, index) => sameContent(item, b[index]));
  }
  if (!isPlainObject(a) || !isPlainObject(b)) return false;
  return Object.keys({ ...a, ...b }).every((key) => sameContent(a[key], b[key]));
}
