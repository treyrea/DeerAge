/**
 * Challenge and answer share text.
 * The challenge never includes the age or the call. The answer is the usual
 * read, then the App Store line.
 */

export const APP_STORE_URL = "https://apps.apple.com/us/app/deerage/id6755117006";

export const DEFAULT_CHALLENGE_TEXT = `How old is he? Make your call, then I'll show you DeerAge's second opinion.\n\nGet DeerAge: ${APP_STORE_URL}`;

export const DEFAULT_STORE_FOOTER = `Aged with DeerAge\n${APP_STORE_URL}`;

/** Remote copy when set. Otherwise the built-in challenge. */
export function challengeText(remote: string | null | undefined): string {
  const text = (remote ?? "").trim();
  return text || DEFAULT_CHALLENGE_TEXT;
}

/** Remote footer when set. Otherwise the built-in App Store line. */
export function storeFooter(remote: string | null | undefined): string {
  const text = (remote ?? "").trim();
  return text || DEFAULT_STORE_FOOTER;
}

/** The usual read, then the store line, without repeating a footer already present. */
export function answerMessage(body: string, footer: string): string {
  const message = body.trim();
  const line = footer.trim();
  if (!message) return line;
  if (!line || message.includes(line)) return message;
  return `${message}\n\n${line}`;
}

/** Empty proof copy stays hidden. A line can show without a footnote. */
export function proofCopy(line: string | null | undefined, footnote: string | null | undefined): { line: string; footnote: string } | null {
  const text = (line ?? "").trim();
  if (!text) return null;
  return { line: text, footnote: (footnote ?? "").trim() };
}
