/**
 * When to show the install-day offer, and the scan timeline copy.
 * Prices are store price strings passed in. This file never names a price.
 */

import { FREE_LIFETIME_ANALYSES } from "./products";

export type PaywallPlacement = "first_result" | "quota";

export const GROUP_LINE = "Age every deer your buddies text you, too.";
export const BUDDY_PHOTO_LINE = "Got a pic from a buddy? Pick it from your photos.";
export const NO_SURPRISES = "No charge unless you pick";
export const BUCK_HEADLINE = "You know this buck";
export const GENERIC_RESULT_HEADLINE = BUCK_HEADLINE;

const NOT_AN_AGE = new Set(["", "age class unavailable", "your last deer"]);

export type TimelineIcon = "now" | "check" | "lock" | "safe";

export interface TimelineStep {
  id: string;
  icon: TimelineIcon;
  label: string;
  /** Empty when the icon and label already say it. */
  detail: string;
  /** Highlighted step. The lock is current once the free scans are used. */
  current?: boolean;
  /** Scan count. Smaller than the buck he already knows. */
  small?: boolean;
}

export interface ScanTimeline {
  steps: TimelineStep[];
}

export interface StorePrice {
  price: number;
  priceString: string;
}

function clampRemaining(remaining: number, total: number): number {
  if (!Number.isFinite(remaining)) return 0;
  return Math.max(0, Math.min(total, Math.floor(remaining)));
}

/** A store price string with a digit. Blank when the product did not load. */
export function cleanStorePrice(value: string | null | undefined): string {
  const price = (value ?? "").trim();
  if (!price || !/\d/.test(price)) return "";
  return price;
}

/**
 * Lowest numeric store price, shown with that product's own price string.
 * A missing number or a blank string is skipped. Ties keep the earlier product.
 */
export function lowestStorePrice(products: StorePrice[]): string | null {
  let best: { price: number; priceString: string } | null = null;
  for (const product of products) {
    const priceString = cleanStorePrice(product.priceString);
    if (!priceString) continue;
    if (typeof product.price !== "number" || !Number.isFinite(product.price) || product.price <= 0) continue;
    if (!best || product.price < best.price) best = { price: product.price, priceString };
  }
  return best?.priceString ?? null;
}

/**
 * Three icon steps. The store price stays on the plan cards, not in this list.
 * Nothing here names a reminder or a charge date.
 */
/** One reading of the free-scan counter. The timeline and the exit button both use it. */
export function freeScanFacts(remainingFree: number, total = FREE_LIFETIME_ANALYSES): {
  used: number;
  remaining: number;
  total: number;
} {
  const safeTotal = Number.isFinite(total) && total > 0 ? Math.floor(total) : FREE_LIFETIME_ANALYSES;
  const remaining = clampRemaining(remainingFree, safeTotal);
  return { used: safeTotal - remaining, remaining, total: safeTotal };
}

function knownCountLabel(remaining: number): string {
  if (remaining <= 0) return "Scans used";
  if (remaining === 1) return "1 free left";
  return `${remaining} free left`;
}

function knownPlanLabel(remaining: number, total: number): string {
  if (remaining <= 0) return "Pick a plan";
  return `Plan after ${total} free`;
}

export function scanTimeline(input: {
  remainingFree: number;
  total?: number;
  lowestPrice?: string | null;
  /** What this photo already showed, e.g. "3.5 yrs · SHOOTER". */
  known?: string | null;
}): ScanTimeline {
  const facts = freeScanFacts(input.remainingFree, input.total);
  const { used, remaining } = facts;
  const safeTotal = facts.total;
  const known = (input.known ?? "").replace(/\s+/g, " ").trim();
  const progress: TimelineStep = used <= 0
    ? { id: "now", icon: "now", label: `${safeTotal} free scans`, detail: "" }
    : used >= safeTotal
      ? { id: "used", icon: "check", label: "Scans used", detail: "" }
      : { id: "used", icon: "check", label: `Scan ${used} done`, detail: "" };
  const planLabel = safeTotal === 3 ? "Scan 3: pick a plan" : `Scan ${safeTotal}: plan`;
  const plan: TimelineStep = used >= safeTotal
    ? { id: "plan", icon: "lock", label: "Pick a plan", detail: "", current: true }
    : { id: "plan", icon: "lock", label: planLabel, detail: "" };
  const safe: TimelineStep = { id: "safe", icon: "safe", label: NO_SURPRISES, detail: "" };
  if (!known) {
    return { steps: [progress, plan, safe] };
  }
  return {
    steps: [
      { id: "known", icon: "check", label: known, detail: "", current: used < safeTotal },
      { id: "count", icon: used >= safeTotal ? "check" : "now", label: knownCountLabel(remaining), detail: "", small: true },
      remaining > 0 ? { ...plan, label: knownPlanLabel(remaining, safeTotal), current: false } : plan,
      safe,
    ],
  };
}

export function shouldShowFirstResultPaywall(input: {
  successfulAge: boolean;
  alreadyShown: boolean;
  entitled: boolean;
  scanCredits: number;
  remainingFree: number | null;
  hydrated: boolean;
  total?: number;
}): boolean {
  if (!input.hydrated || !input.successfulAge || input.alreadyShown || input.entitled) return false;
  if (input.scanCredits > 0) return false;
  if (input.remainingFree == null || !Number.isFinite(input.remainingFree)) return false;
  const total = input.total ?? FREE_LIFETIME_ANALYSES;
  return input.remainingFree === total - 1;
}

/** End of onboarding, once, before the first scan. Not a purchase screen. */
export function shouldShowScanIntro(input: {
  alreadyShown: boolean;
  entitled: boolean;
  scanCredits: number;
  editing?: boolean;
  hydrated: boolean;
}): boolean {
  if (!input.hydrated || input.editing || input.alreadyShown || input.entitled) return false;
  if (input.scanCredits > 0) return false;
  return true;
}

/** Short headline about the buck he just read. The age and the call sit on the photo. */
export function firstResultHeadline(_ageLabel: string | null | undefined): string {
  return BUCK_HEADLINE;
}

/** Bold overlay, e.g. "3.5 yrs · SHOOTER". A missing age or call is left out. */
export function ageCallBadge(age: string | null | undefined, call: string | null | undefined): string {
  const raw = (age ?? "").replace(/\s+/g, " ").trim();
  const ageBit = !raw || NOT_AN_AGE.has(raw.toLowerCase())
    ? ""
    : `${raw.replace(/\s*years?\b/gi, "").trim()} yrs`;
  const callBit = (call ?? "").split("·")[0].replace(/\s+/g, " ").trim();
  return [ageBit, callBit].filter(Boolean).join(" · ");
}

/** First-result exit. Hidden once no free scans remain. */
export function keepScanningLabel(remaining: number | null, total = FREE_LIFETIME_ANALYSES): string | null {
  if (remaining == null || !Number.isFinite(remaining) || remaining <= 0) return null;
  const facts = freeScanFacts(remaining, total);
  if (facts.remaining <= 0) return null;
  return `Keep scanning free (${facts.remaining} left)`;
}

export function freeScansLeftLine(input: {
  entitled: boolean;
  remaining: number | null;
  scanCredits?: number;
}): string | null {
  if (input.entitled || input.remaining == null || !Number.isFinite(input.remaining)) return null;
  const remaining = Math.max(0, Math.floor(input.remaining));
  if (remaining === 0 && (input.scanCredits ?? 0) > 0) return null;
  if (remaining === 1) return "1 free scan left";
  return `${remaining} free scans left`;
}

/** `free_limit` is the existing paywall after the free scans are used. */
export function paywallPlacement(input: {
  reason?: string | null;
  placement?: string | null;
}): PaywallPlacement | null {
  const placement = (input.placement ?? "").trim();
  if (placement === "first_result" || placement === "quota") return placement;
  const reason = (input.reason ?? "").trim();
  if (reason === "first_result") return "first_result";
  if (reason === "free_limit" || reason === "quota") return "quota";
  return null;
}
