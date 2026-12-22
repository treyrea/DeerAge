/**
 * Honest Weekend Pack copy. The billed store price stays the large number.
 * A per-scan line is derived from that price. It is hidden when the price is missing.
 */

export const SHELLS_LINE = "Less than a box of shells. Know before you pull the trigger.";
export const SEASON_ENDS_LINE = "Season ends Jan 31";
export const PACK_BENEFIT = "10 scans · never expire · carry over to next season · no subscription";
export const NEXT_BUCK_HEADLINE = "Know if he's a shooter.";
export const QUOTA_HEADLINE_FALLBACK = "Keep aging deer";

export const STORE_REVIEW_QUOTE = "Super accurate! Errors on being a younger buck so you don't shoot younger than legal (cool aspect of it).";
export const STORE_REVIEW_BYLINE = "The Roachster, App Store review";

export function perScanLine(price: number, priceString: string, scans = 10): string | null {
  if (!Number.isFinite(price) || price <= 0 || !Number.isFinite(scans) || scans <= 0) return null;
  const raw = priceString.trim();
  if (!raw || !/\d/.test(raw)) return null;
  const each = price / scans;
  if (!Number.isFinite(each) || each <= 0) return null;
  const prefix = raw.match(/^[^\d.,]+/)?.[0]?.trim() ?? "";
  const suffix = raw.match(/[^\d.,]+$/)?.[0]?.trim() ?? "";
  const commaDecimal = /,\d{2}(?!\d)/.test(raw) && !/\.\d{2}(?!\d)/.test(raw);
  if ((prefix === "$" || prefix === "US$" || prefix === "USD") && each < 1) {
    const cents = Math.round(each * 100);
    if (cents <= 0) return null;
    return `about ${cents}¢ a scan`;
  }
  const amount = commaDecimal ? each.toFixed(2).replace(".", ",") : each.toFixed(2);
  const money = prefix ? `${prefix}${amount}` : suffix ? `${amount} ${suffix}` : amount;
  return `about ${money} a scan`;
}

/** Third-scan headline. The next-buck line needs a result already on screen. */
export function quotaHeadline(hasLastResult: boolean, remoteHeadline?: string | null): string {
  if (hasLastResult) return NEXT_BUCK_HEADLINE;
  const remote = remoteHeadline?.trim() ?? "";
  return remote || QUOTA_HEADLINE_FALLBACK;
}

/**
 * A pack buyer at 2, 1, or 0 credits. Zero only counts after this phone has
 * seen a pack balance, so a free hunter is not nudged. Dismissing one count
 * hides that count only.
 */
export function shouldShowLowPackPrompt(input: {
  entitled: boolean;
  scanCredits: number;
  packBuyer: boolean;
  dismissedAt: number | null;
}): boolean {
  if (input.entitled) return false;
  if (!Number.isFinite(input.scanCredits)) return false;
  const credits = Math.floor(input.scanCredits);
  if (credits < 0 || credits > 2) return false;
  if (credits === 0 && !input.packBuyer) return false;
  if (input.dismissedAt === credits) return false;
  return true;
}

export function lowPackLine(scanCredits: number, annualPass = false): string {
  const credits = Math.max(0, Math.floor(scanCredits));
  const noun = credits === 1 ? "scan" : "scans";
  const pass = annualPass ? "Annual Pass" : "Season Pass";
  return `${credits} ${noun} left · ${pass} covers the rest`;
}
