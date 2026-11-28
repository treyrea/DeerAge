/**
 * Client-side Season Pass check. Mirrors the server: a non-renewing purchase
 * is subscribed until 2027-01-31T23:59:59-06:00, even when RevenueCat leaves
 * the entitlement expiry null.
 */

import { ACCESS_ENTITLEMENT_IDS, MONTHLY_PRODUCT_ID, type AccessEntitlementId } from "./products";
import {
  SEASON_PASS_PRODUCT_ID,
  purchaseMs,
  seasonPassAccess,
  type SeasonPurchase,
} from "../../../shared/season-pass";

export interface EntitlementSlice {
  identifier?: string;
  productIdentifier?: string;
  expirationDate?: string | null;
  latestPurchaseDate?: string;
  originalPurchaseDate?: string;
}

export interface CustomerAccessInput {
  entitlements?: {
    active?: Record<string, EntitlementSlice | null | undefined>;
    all?: Record<string, EntitlementSlice | null | undefined>;
  };
  nonSubscriptionTransactions?: { productIdentifier?: string; purchaseDate?: string }[];
  activeSubscriptions?: string[];
  /** RevenueCat map of product id to purchase date. */
  allPurchaseDates?: { [key: string]: string | null };
}

export interface ResolvedAccess {
  entitled: boolean;
  entitlementIds: AccessEntitlementId[];
  productIds: string[];
  planProductId: string | null;
  seasonPass: boolean;
}

function seasonPurchases(info: CustomerAccessInput): SeasonPurchase[] {
  const purchases: SeasonPurchase[] = [];
  for (const tx of info.nonSubscriptionTransactions ?? []) {
    if (tx.productIdentifier !== SEASON_PASS_PRODUCT_ID) continue;
    const bought = purchaseMs(tx.purchaseDate);
    if (bought == null) continue;
    purchases.push({ productId: SEASON_PASS_PRODUCT_ID, purchasedAtMs: bought });
  }
  const dated = purchaseMs(info.allPurchaseDates?.[SEASON_PASS_PRODUCT_ID] ?? undefined);
  if (dated != null) purchases.push({ productId: SEASON_PASS_PRODUCT_ID, purchasedAtMs: dated });
  const groups = [info.entitlements?.active, info.entitlements?.all];
  for (const group of groups) {
    for (const entitlement of Object.values(group ?? {})) {
      if (!entitlement || entitlement.productIdentifier !== SEASON_PASS_PRODUCT_ID) continue;
      const bought = purchaseMs(entitlement.latestPurchaseDate) ?? purchaseMs(entitlement.originalPurchaseDate);
      if (bought == null) continue;
      purchases.push({ productId: SEASON_PASS_PRODUCT_ID, purchasedAtMs: bought });
    }
  }
  return purchases;
}

function subscriptionStillActive(entitlement: EntitlementSlice, nowMs: number): boolean {
  if (entitlement.productIdentifier === SEASON_PASS_PRODUCT_ID) return false;
  if (!entitlement.expirationDate) return true;
  const expires = Date.parse(entitlement.expirationDate);
  return Number.isFinite(expires) && expires > nowMs;
}

export function resolveCustomerAccess(info: CustomerAccessInput, nowMs: number): ResolvedAccess {
  const season = seasonPassAccess({ nowMs, purchases: seasonPurchases(info) });
  const active = info.entitlements?.active ?? {};
  const entitlementIds = ACCESS_ENTITLEMENT_IDS.filter((id) => {
    const entitlement = active[id];
    if (!entitlement) return false;
    if (entitlement.productIdentifier === SEASON_PASS_PRODUCT_ID) return season.active;
    return subscriptionStillActive(entitlement, nowMs);
  });
  if (season.active && !entitlementIds.includes("deerage_pro")) {
    entitlementIds.unshift("deerage_pro");
  }

  const productIds = new Set<string>();
  for (const id of entitlementIds) {
    const product = active[id]?.productIdentifier;
    if (product && product !== SEASON_PASS_PRODUCT_ID) productIds.add(product);
    else if (product && season.active) productIds.add(product);
  }
  for (const id of info.activeSubscriptions ?? []) {
    if (id) productIds.add(id);
  }
  if (season.active) productIds.add(SEASON_PASS_PRODUCT_ID);

  const monthly = entitlementIds.some((id) => active[id]?.productIdentifier === MONTHLY_PRODUCT_ID)
    || (info.activeSubscriptions ?? []).includes(MONTHLY_PRODUCT_ID);
  const planProductId = monthly
    ? MONTHLY_PRODUCT_ID
    : season.active
      ? SEASON_PASS_PRODUCT_ID
      : entitlementIds.map((id) => active[id]?.productIdentifier).find((id): id is string => Boolean(id)) ?? null;

  return {
    entitled: entitlementIds.length > 0,
    entitlementIds,
    productIds: [...productIds],
    planProductId,
    seasonPass: season.active,
  };
}
