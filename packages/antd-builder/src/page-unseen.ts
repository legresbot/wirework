/**
 * Whether the page is UNSEEN — mounted under its text (page-structure.tsx) —, for what belongs to the page and stands
 * elsewhere: a dialog on the body is not hidden with the page by itself.
 */
import { createContext } from "react";

export const PageUnseen = createContext(false);
