/**
 * When to show the install-day offer, and the scan timeline copy.
 * Prices are store price strings passed in. This file never names a price.
 */

import { FREE_LIFETIME_ANALYSES } from "./products";

export type PaywallPlacement = "first_result" | "quota";

export const GROUP_LINE = "Age every deer your buddies text you, too.";
export const BUDDY_PHOTO_LINE = "Got a pic from a buddy? Pick it from your photos.";
export const NO_SURPRISES = "You're never charged unless you choose a plan.";
export const GENERIC_RESULT_HEADLINE = "Keep aging every deer this season.";

const NOT_AN_AGE = new Set(["", "age class unavailable", "your last deer"]);

export type TimelineIcon = "now" | "check" | "plan" | "safe";

export interface TimelineStep {
  id: string;
  icon: TimelineIcon;
  label: string;
  detail: string;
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

function planDetail(lowestPrice: string | null | undefined): string {
  const price = cleanStorePrice(lowestPrice);
  return price ? `Pick a plan from ${price}` : "Pick a plan";
}

/**
 * Three vertical steps. No reminder and no charge date: nothing bills on its own.
 * The plan price is a store price string when the caller has one.
 */
export function scanTimeline(input: {
  remainingFree: number;
  total?: number;
  lowestPrice?: string | null;
}): ScanTimeline {
  const total = input.total ?? FREE_LIFETIME_ANALYSES;
  const safeTotal = Number.isFinite(total) && total > 0 ? Math.floor(total) : FREE_LIFETIME_ANALYSES;
  const remaining = clampRemaining(input.remainingFree, safeTotal);
  const used = safeTotal - remaining;
  const progress: TimelineStep = used <= 0
    ? { id: "now", icon: "now", label: "Now", detail: `${safeTotal} free scans, no card needed` }
    : used >= safeTotal
      ? { id: "used", icon: "check", label: "Free scans used", detail: `All ${safeTotal} free scans are used` }
      : {
          id: "used",
          icon: "check",
          label: `Scan ${used} done`,
          detail: remaining === 1 ? "1 free scan left" : `${remaining} free scans left`,
        };
  const plan: TimelineStep = used >= safeTotal
    ? { id: "plan", icon: "now", label: "Now", detail: "Pick a plan to keep scanning" }
    : {
        id: "plan",
        icon: "plan",
        label: safeTotal === 3 ? "After your 3rd scan" : `After scan ${safeTotal}`,
        detail: planDetail(input.lowestPrice),
      };
  return {
    steps: [
      progress,
      plan,
      { id: "safe", icon: "safe", label: "No surprises", detail: NO_SURPRISES },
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

export function firstResultHeadline(ageLabel: string | null | undefined): string {
  const age = (ageLabel ?? "").replace(/\s+/g, " ").trim();
  if (NOT_AN_AGE.has(age.toLowerCase())) return GENERIC_RESULT_HEADLINE;
  const withYears = /years?/i.test(age) ? age : `${age} years`;
  return `Your buck: ${withYears}. ${GENERIC_RESULT_HEADLINE}`;
}

/** First-result exit. Hidden once no free scans remain. */
export function keepScanningLabel(remaining: number | null): string | null {
  if (remaining == null || !Number.isFinite(remaining) || remaining <= 0) return null;
  return `Keep scanning free (${Math.floor(remaining)} left)`;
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
