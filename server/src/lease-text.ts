// Copy of shared/lease-text.ts. Vercel's server bundle cannot import ../../shared
// at runtime (same crash as shared/score-angles.ts on the PR #54 preview).
// Keep in sync with shared/lease-text.ts.
/**
 * The words for "Text this to my lease manager".
 * The phone opens Messages. This string is not sent by the server.
 */

export interface LeaseTextInput {
  ageClass: string;
  call: string;
  minimum: number | string;
  region: string;
  time: string;
  link: string;
}

export const DEFAULT_LEASE_TEXT = "{age} · {call} · lease minimum {minimum}\n{region}\n{time}\n{link}";

/** Primary button. A saved number is required before the text can be addressed. */
export function leaseButtonLabel(name: string, phone: string, remote = ""): { ready: boolean; label: string } {
  if (!phone.trim()) return { ready: false, label: "Set up lease manager" };
  if (remote.trim()) return { ready: true, label: remote.trim() };
  return { ready: true, label: `Text ${name.trim() || "Lease Manager"} · Lease Manager` };
}

/** A missing link is left out. The share never explains that the link is missing. */
function dropMissingLink(template: string, link: string): string {
  if (link) return template;
  return template
    .replace(/[ \t]*\n[ \t]*\{link\}[ \t]*/g, "")
    .replace(/[ \t]*\{link\}[ \t]*/g, " ")
    .replace(/[ ]{2,}/g, " ")
    .replace(/[ \t]+\n/g, "\n");
}

export function leaseManagerMessage(input: LeaseTextInput, template = ""): string {
  const link = input.link.trim();
  const values: Record<string, string> = {
    age: input.ageClass.trim() || "Age class unavailable",
    call: input.call.trim() || "No call",
    minimum: String(input.minimum),
    region: input.region.trim() || "Hunt region not set",
    time: input.time.trim(),
    link,
  };
  const source = dropMissingLink(template.trim() || DEFAULT_LEASE_TEXT, link);
  return source
    .replaceAll("{age}", values.age)
    .replaceAll("{call}", values.call)
    .replaceAll("{minimum}", values.minimum)
    .replaceAll("{region}", values.region)
    .replaceAll("{time}", values.time)
    .replaceAll("{link}", values.link)
    .trim();
}
