/**
 * The one short line under the age on a result.
 * It comes from the read's own words, never invented: "Lean toward 3.5 because
 * the legs look long..." becomes "Leans 3.5: the legs look long...".
 * Anything that does not fit that shape falls back to the first sentence.
 */

const MAX_CAUSE = 90;

function clean(text: string | null | undefined): string {
  return (text ?? "").replace(/\s+/g, " ").trim();
}

function firstSentence(text: string): string {
  const match = text.match(/^(.+?[.!?])(\s|$)/);
  return (match ? match[1] : text).trim();
}

function cut(text: string, max: number): string {
  if (text.length <= max) return text;
  const slice = text.slice(0, max);
  const space = slice.lastIndexOf(" ");
  return `${(space > 40 ? slice.slice(0, space) : slice).replace(/[,;:\s]+$/, "")}…`;
}

export function leanLine(read: string | null | undefined): string {
  const text = clean(read);
  if (!text) return "";
  const lean = text.match(/^lean(?:s|ing)?\s+(?:toward|towards|to)\s+(\d+(?:\.\d+)?\+?)\s+because\s+(.+)$/i);
  if (lean) {
    const cause = lean[2].split(/,?\s+and\s+only\s+/i)[0].replace(/[.\s]+$/, "").trim();
    if (cause) return `Leans ${lean[1]}: ${cut(cause, MAX_CAUSE)}`;
  }
  return cut(firstSentence(text), MAX_CAUSE + 20);
}
