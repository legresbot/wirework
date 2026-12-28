/**
 * PLACES in a page file: the keys and the indexes that lead to a value from the top. Unlike a store path a step may be
 * any key — a version's name has spaces —, so these are lists and not words with dots. Pure, and for any JSON.
 */
import { isPlainObject } from "@wirework/schema";

/** A place in a page file: the keys and the indexes that lead to it from the top. */
export type FilePath = readonly (string | number)[];

/** What an object has under a key of its own, or a list at an index. */
export const heldAt = (holder: unknown, step: string | number): unknown =>
  Array.isArray(holder)
    ? holder[Number(step)]
    : isPlainObject(holder) && Object.hasOwn(holder, step)
      ? holder[step]
      : undefined;

/** The value at a place; undefined where there is none. */
export const valueAt = (root: unknown, path: FilePath): unknown => path.reduce<unknown>(heldAt, root);

/** Whether a place is `start`, or in it. */
export const startsWith = (path: FilePath, start: FilePath): boolean =>
  start.length <= path.length && start.every((step, index) => path[index] === step);
