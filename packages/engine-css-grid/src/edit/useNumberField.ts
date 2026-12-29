/**
 * ALL NumberField logic: what is typed counts on Enter and on leaving the field, one change for each; what is no number,
 * or less or more than the field takes, is refused in words and the size stays as it was. Another saved size resets the
 * draft.
 */
import { useCallback, useState, type KeyboardEvent } from "react";
import { FINEST, MOST, short } from "./tracks";

const NUMBER = /^\d+(?:[.,]\d+)?$/;

export function useNumberField(value: number, least: number | undefined, onCommit: (value: number) => void) {
  const saved = String(value);
  const [draft, setDraft] = useState(saved);
  /** What was typed and not taken: the number, where it was one. */
  const [refused, setRefused] = useState<{ number: number | undefined } | undefined>(undefined);
  // State derived from a changed prop, set during render as React has it.
  const [seen, setSeen] = useState(saved);
  if (saved !== seen) {
    setSeen(saved);
    setDraft(saved);
    setRefused(undefined);
  }
  const type = useCallback((text: string) => {
    setDraft(text);
    setRefused(undefined);
  }, []);
  const commit = useCallback(() => {
    const text = draft.trim();
    if (text === saved) return;
    const number = NUMBER.test(text) ? Number(text.replace(",", ".")) : undefined;
    if (number === undefined || number < (least ?? FINEST) || number > MOST) return setRefused({ number });
    const taken = Number(short(number));
    if (String(taken) === saved) setDraft(saved);
    else onCommit(taken);
  }, [draft, saved, least, onCommit]);
  const onKeyDown = useCallback(
    (event: KeyboardEvent<HTMLInputElement>) => {
      if (event.key !== "Enter") return;
      event.preventDefault();
      commit();
    },
    [commit],
  );
  return { draft, type, refused, commit, onKeyDown };
}
