/**
 * Product identifiers the app looks up in RevenueCat offerings.
 * Season Pass and Monthly come from DEFAULT_OFFERING_ID.
 * The current offering stays LEGACY_OFFERING_ID for live 1.0.7 subscribers.
 * Prices are never hardcoded. If a package is missing, that plan cannot be purchased.
 *
 * Create these in App Store Connect, then attach them in RevenueCat.
 * See the pull request description for the full setup.
 */

import { PREVIOUS_SEASON_PRODUCT_ID, SEASON_PASS_PRODUCT_ID } from "../../../shared/season-pass";

export { PREVIOUS_SEASON_PRODUCT_ID, SEASON_PASS_PRODUCT_ID };

export const MONTHLY_PRODUCT_ID = "deerage_monthly";

/** Auto-renewing yearly plan. Sold only when remote config turns Annual Pass on. */
export const ANNUAL_PASS_PRODUCT_ID = "deerage_annual";

export const LEGACY_PRODUCT_IDS = [
  "scout_monthly",
  "hunter_monthly",
  "trophy_monthly",
  "outfitter_monthly",
] as const;

export const LEGACY_OFFERING_ID = "tiers";

/** Offering that holds deerage_season_2026 and deerage_monthly. */
export const DEFAULT_OFFERING_ID = "default";

/** Entitlement both new products should grant. Legacy entitlements still unlock the app. */
export const SEASON_ENTITLEMENT_ID = "deerage_pro";

export const ACCESS_ENTITLEMENT_IDS = [
  SEASON_ENTITLEMENT_ID,
  "scout",
  "hunter",
  "trophy",
  "outfitter",
  "pro",
] as const;

export type AccessEntitlementId = (typeof ACCESS_ENTITLEMENT_IDS)[number];

export function isLegacyProduct(productId: string | null | undefined): boolean {
  if (!productId) return false;
  return (LEGACY_PRODUCT_IDS as readonly string[]).includes(productId);
}

export const FREE_LIFETIME_ANALYSES = 3;

/** Consumables. The paywall sells the 10-scan pack. The 30-scan pack is not sold. A balance already granted is still spent. */
export const SCAN_PACK_10_ID = "deerage_scans_10";
export const SCAN_PACK_30_ID = "deerage_scans_30";
export const SCAN_PACK_IDS = [SCAN_PACK_10_ID, SCAN_PACK_30_ID] as const;

export function allowanceLine(remainingFree: number, scanCredits: number): string {
  const free = `${remainingFree} of ${FREE_LIFETIME_ANALYSES} free analyses left`;
  if (scanCredits <= 0) return free;
  const noun = scanCredits === 1 ? "scan" : "scans";
  return `${free} · ${scanCredits} ${noun} left`;
}

export type PlanLabel = "Free" | "Season Pass" | "Annual Pass" | "Monthly" | "Scout" | "Hunter" | "Trophy" | "Outfitter" | "Member";

export interface PaywallResultSummary {
  imageUri?: string;
  headline: string;
  call: string;
  confidence?: number;
}

export function planLabelFor(entitlementIds: string[], productId?: string | null): PlanLabel {
  if (entitlementIds.includes("outfitter")) return "Outfitter";
  if (entitlementIds.includes("trophy") || entitlementIds.includes("pro")) return "Trophy";
  if (entitlementIds.includes("hunter")) return "Hunter";
  if (entitlementIds.includes("scout")) return "Scout";
  if (entitlementIds.includes(SEASON_ENTITLEMENT_ID)) {
    if (productId === MONTHLY_PRODUCT_ID) return "Monthly";
    if (productId === ANNUAL_PASS_PRODUCT_ID) return "Annual Pass";
    // season_annual is no longer sold. A purchase that already used it still reads as Season Pass.
    if (
      productId === SEASON_PASS_PRODUCT_ID
      || productId === PREVIOUS_SEASON_PRODUCT_ID
      || productId === "season_annual"
    ) return "Season Pass";
    return "Member";
  }
  if (entitlementIds.length > 0) return "Member";
  return "Free";
}
