/**
 * How a text's lines END in the page's data is the data's: a file written on Windows has "\r\n". The editor holds every
 * text with "\n", so that two texts that say the same are the same, and gives it back as it came.
 */
export const plainEnds = (text: string): string => (text.includes("\r") ? text.replace(/\r\n?/g, "\n") : text);

/** `text`, its lines ended as those of `like` are. */
export const endsOf = (text: string, like: string): string =>
  like.includes("\r\n") ? text.replaceAll("\n", "\r\n") : text;
