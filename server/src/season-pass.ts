// Copy of shared/season-pass.ts. Vercel's server bundle cannot import ../../shared
// at runtime (same crash as shared/score-angles.ts on the PR #54 preview).
// Keep in sync with shared/season-pass.ts.

/**
 * Season Pass is a non-renewing App Store purchase.
 * RevenueCat may leave the entitlement expiry null (lifetime) or set a
 * duration counted from the purchase. Neither is a calendar end date.
 * Access is the purchase date plus this fixed end: Jan 31, 2027, end of day
 * Central Standard Time. January is UTC-6, not daylight time.
 */

export const SEASON_PASS_PRODUCT_ID = "deerage_season_2026";

/** Previous id. Still labels an old purchase. New sales use SEASON_PASS_PRODUCT_ID. */
export const PREVIOUS_SEASON_PRODUCT_ID = "deerage_season";

/** Inclusive. One millisecond later is February 1, 00:00:00 Central. */
export const SEASON_PASS_ENDS_AT = "2027-01-31T23:59:59-06:00";

export function seasonPassEndsAtMs(): number {
  return Date.parse(SEASON_PASS_ENDS_AT);
}

export interface SeasonPurchase {
  productId: string;
  purchasedAtMs: number;
}

export type SeasonAccessReason = "active" | "after_cutoff" | "no_purchase" | "purchase_after_cutoff";

export function canonicalSeasonProductId(value: string | null | undefined): string {
  const text = (value ?? "").trim();
  if (!text || text === PREVIOUS_SEASON_PRODUCT_ID) return SEASON_PASS_PRODUCT_ID;
  return text;
}

export function purchaseMs(value: string | null | undefined): number | null {
  if (!value) return null;
  const ms = Date.parse(value);
  return Number.isFinite(ms) ? ms : null;
}

/**
 * A Season Pass purchase grants the same access as Monthly until the hard end.
 * Purchases after that instant do not grant access. A null RevenueCat expiry
 * does not extend past the hard end; that case is decided by the purchase date.
 */
export function seasonPassAccess(input: {
  nowMs: number;
  purchases: SeasonPurchase[];
}): { active: boolean; reason: SeasonAccessReason } {
  const end = seasonPassEndsAtMs();
  const seasonPurchases = input.purchases.filter(
    (purchase) => purchase.productId === SEASON_PASS_PRODUCT_ID && Number.isFinite(purchase.purchasedAtMs),
  );
  const inWindow = seasonPurchases.filter((purchase) => purchase.purchasedAtMs <= end);
  if (inWindow.length === 0) {
    return {
      active: false,
      reason: seasonPurchases.length > 0 ? "purchase_after_cutoff" : "no_purchase",
    };
  }
  if (input.nowMs > end) return { active: false, reason: "after_cutoff" };
  return { active: true, reason: "active" };
}
