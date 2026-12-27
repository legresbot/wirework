/**
 * How a text's lines END in the page's data is the data's: a file written on Windows has "\r\n". The editor holds every
 * text with "\n", so that two texts that say the same are the same, and gives it back with the data's ends. A text of
 * mixed ends has the ones of Windows from the first key on: it is one text, and gets one kind.
 */
export const plainEnds = (text: string): string => (text.includes("\r") ? text.replace(/\r\n?/g, "\n") : text);

/** How the lines of a text end: undefined for one line, which has no end to tell it by. */
export const lineEndOf = (text: string): "\r\n" | "\n" | undefined => {
  if (text.includes("\r\n")) return "\r\n";
  return /[\r\n]/.test(text) ? "\n" : undefined;
};

/** `text`, whose lines end with "\n", with that end instead. */
export const endedWith = (text: string, end: "\r\n" | "\n"): string =>
  end === "\n" ? text : text.replaceAll("\n", end);
