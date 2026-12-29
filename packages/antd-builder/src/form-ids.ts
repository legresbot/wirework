/**
 * Two forms may be open at once — a widget is added while another is set up —, and both have a "Text": the ids of their
 * ELEMENTS begin with the form's own, or a press on the word would lead into the other form. The test ids (ids.ts) are
 * the same in every form.
 */
import { createContext, useContext } from "react";

export const FormIds = createContext("");

/** A field's id, by its test id: for the control, and for the label over it. */
export function useElementId(): (testId: string) => string {
  const form = useContext(FormIds);
  return (testId) => form + testId;
}
