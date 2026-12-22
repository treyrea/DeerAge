/**
 * What the paywall knows about prices, as distinct outcomes.
 * Package ids and plan labels only. No prices, no messages, no secrets.
 */

import { PREVIOUS_SEASON_PRODUCT_ID, SEASON_PASS_PRODUCT_ID } from "./season-pass";

export const PAYWALL_OFFERINGS_TIMEOUT_MS = 12_000;

export const MONTHLY_PRODUCT_ID = "deerage_monthly";

export const ANNUAL_PASS_PRODUCT_ID = "deerage_annual";

/** Weekend Pack consumable. Logged as plan `pack`, never as a price or product id. */
export const PACK_PRODUCT_ID = "deerage_scans_10";

export const OFFERINGS_OUTCOMES = ["pending", "loaded", "empty", "failed", "not_configured"] as const;
export type OfferingsOutcome = (typeof OFFERINGS_OUTCOMES)[number];

/** Latest bucket used by the daily counts. `unreported` is pending and not yet hung. */
export const LATEST_BUCKETS = ["loaded", "empty", "failed", "not_configured", "pending", "unreported"] as const;
export type LatestBucket = (typeof LATEST_BUCKETS)[number];

export const SEEN_TOKENS = ["opened", "pending", "loaded", "empty", "failed", "not_configured"] as const;
export type SeenToken = (typeof SEEN_TOKENS)[number];

export const APP_USER_ID_KINDS = ["revenuecat", "local_fallback", "missing"] as const;
export type AppUserIdKind = (typeof APP_USER_ID_KINDS)[number];

export const PAYWALL_PLANS = ["season", "monthly", "pack", "other"] as const;
export type PaywallPlan = (typeof PAYWALL_PLANS)[number];

export const PAYWALL_PHASES = ["opened", "offerings"] as const;
export type PaywallPhase = (typeof PAYWALL_PHASES)[number];

export interface PaywallPackageFact {
  id: string;
  plan: PaywallPlan;
  storeProduct: boolean;
  priced: boolean;
}

export interface RawPackage {
  packageId?: unknown;
  productId?: unknown;
  priceString?: unknown;
  price?: unknown;
}

export interface RawOfferings {
  ok: boolean;
  reason?: unknown;
  errorCode?: unknown;
  errorName?: unknown;
  currentOfferingId?: unknown;
  presentedOfferingId?: unknown;
  packages?: RawPackage[];
}

export interface ClassifiedOfferings {
  offerings: OfferingsOutcome;
  currentOfferingId: string;
  presentedOfferingId: string;
  packages: PaywallPackageFact[];
  errorCode: string;
  errorName: string;
}

const TOKEN = /^[A-Za-z0-9_.:$+-]+$/;

/** A short code. Blank when the text is not a token, or looks like a key. */
export function paywallToken(value: unknown, max: number): string {
  let text = "";
  if (typeof value === "number" && Number.isFinite(value)) text = String(Math.trunc(value));
  else if (typeof value === "string") text = value.trim();
  else return "";
  text = text.slice(0, max);
  if (!text || !TOKEN.test(text)) return "";
  const lower = text.toLowerCase();
  if (
    lower.startsWith("sk_")
    || lower.startsWith("appl_")
    || lower.startsWith("goog_")
    || lower.startsWith("amzn_")
    || lower.includes("secret")
    || lower.includes("api_key")
    || lower.includes("apikey")
  ) {
    return "";
  }
  return text;
}

export function classifyAppUserId(appUserId: string): AppUserIdKind {
  const id = appUserId.trim();
  if (!id) return "missing";
  if (id.startsWith("local-")) return "local_fallback";
  return "revenuecat";
}

export function packageHasPrice(priceString: unknown, price: unknown): boolean {
  if (typeof priceString === "string" && priceString.trim().length > 0) return true;
  return typeof price === "number" && Number.isFinite(price) && price > 0;
}

export function planForPackage(
  packageId: string,
  productId: string,
  ids?: { seasonProductId?: string; monthlyProductId?: string; packProductId?: string },
): PaywallPlan {
  const season = ids?.seasonProductId?.trim() || SEASON_PASS_PRODUCT_ID;
  const monthly = ids?.monthlyProductId?.trim() || MONTHLY_PRODUCT_ID;
  const pack = ids?.packProductId?.trim() || PACK_PRODUCT_ID;
  if (
    productId === season
    || productId === SEASON_PASS_PRODUCT_ID
    || productId === PREVIOUS_SEASON_PRODUCT_ID
    || productId === ANNUAL_PASS_PRODUCT_ID
    || packageId === "season"
    || packageId === "$rc_season"
    || packageId === "$rc_annual"
  ) {
    return "season";
  }
  if (
    productId === monthly
    || productId === MONTHLY_PRODUCT_ID
    || packageId === "monthly"
    || packageId === "$rc_monthly"
  ) {
    return "monthly";
  }
  if (productId === pack || productId === PACK_PRODUCT_ID || packageId === "pack") return "pack";
  return "other";
}

function packageFacts(
  packages: RawPackage[] | undefined,
  ids?: { seasonProductId?: string; monthlyProductId?: string; packProductId?: string },
): PaywallPackageFact[] {
  const facts: PaywallPackageFact[] = [];
  for (const pkg of packages ?? []) {
    const id = paywallToken(pkg.packageId, 64);
    if (!id) continue;
    const productId = typeof pkg.productId === "string" ? pkg.productId.trim() : "";
    facts.push({
      id,
      plan: planForPackage(id, productId, ids),
      storeProduct: productId.length > 0,
      priced: packageHasPrice(pkg.priceString, pkg.price),
    });
    if (facts.length >= 12) break;
  }
  return facts;
}

/**
 * `raw === null` while the SDK key is present means getOfferings has not finished.
 * A missing SDK key is `not_configured`, even if a result is also passed.
 * Success with no current offering is `empty`. Success with a current offering is
 * `loaded`, including when a package has no store price.
 */
export function classifyOfferings(input: {
  sdkKeyPresent: boolean;
  raw: RawOfferings | null;
  seasonProductId?: string;
  monthlyProductId?: string;
  packProductId?: string;
}): ClassifiedOfferings {
  const ids = {
    seasonProductId: input.seasonProductId,
    monthlyProductId: input.monthlyProductId,
    packProductId: input.packProductId,
  };
  if (!input.sdkKeyPresent) {
    return {
      offerings: "not_configured",
      currentOfferingId: "",
      presentedOfferingId: "",
      packages: [],
      errorCode: "not_configured",
      errorName: "",
    };
  }
  if (!input.raw) {
    return {
      offerings: "pending",
      currentOfferingId: "",
      presentedOfferingId: "",
      packages: [],
      errorCode: "",
      errorName: "",
    };
  }
  if (!input.raw.ok) {
    const reason = paywallToken(input.raw.reason, 64);
    const errorName = paywallToken(input.raw.errorName, 64);
    if (reason === "not_configured" || reason === "web_not_supported") {
      return {
        offerings: "not_configured",
        currentOfferingId: "",
        presentedOfferingId: "",
        packages: [],
        errorCode: reason,
        errorName,
      };
    }
    return {
      offerings: "failed",
      currentOfferingId: "",
      presentedOfferingId: "",
      packages: [],
      errorCode: paywallToken(input.raw.errorCode, 64) || reason || "sdk_error",
      errorName,
    };
  }
  const currentOfferingId = paywallToken(input.raw.currentOfferingId, 64);
  if (!currentOfferingId) {
    return {
      offerings: "empty",
      currentOfferingId: "",
      presentedOfferingId: "",
      packages: [],
      errorCode: "",
      errorName: "",
    };
  }
  const presentedOfferingId = paywallToken(input.raw.presentedOfferingId, 64) || currentOfferingId;
  return {
    offerings: "loaded",
    currentOfferingId,
    presentedOfferingId,
    packages: packageFacts(input.raw.packages, ids),
    errorCode: "",
    errorName: "",
  };
}

function packLookup(productId: string, storeResult: unknown): { found: boolean; priceString: unknown; price: unknown } {
  const missed = { found: false, priceString: "", price: 0 };
  if (!storeResult || typeof storeResult !== "object") return missed;
  const row = storeResult as { ok?: unknown; data?: unknown };
  if (row.ok !== true || !Array.isArray(row.data)) return missed;
  const match = row.data.find((item) => {
    if (!item || typeof item !== "object") return false;
    return (item as { identifier?: unknown }).identifier === productId;
  }) as { priceString?: unknown; price?: unknown } | undefined;
  if (!match) return missed;
  return { found: true, priceString: match.priceString, price: match.price };
}

/**
 * Adds the Weekend Pack to a loaded offerings report.
 * The product id and the price stay out of the row. A failed offerings
 * result is unchanged. A pack row already classified from the offering is kept
 * when the store lookup did not find the product.
 */
export function withPackProduct(
  classified: ClassifiedOfferings,
  productId: string,
  storeResult: unknown,
): ClassifiedOfferings {
  const id = productId.trim();
  if (!id || classified.offerings !== "loaded") return classified;
  const lookup = packLookup(id, storeResult);
  const existing = classified.packages.some((pkg) => pkg.plan === "pack" || pkg.id === "pack");
  if (!lookup.found && existing) return classified;
  const fact: PaywallPackageFact = {
    id: "pack",
    plan: "pack",
    storeProduct: lookup.found,
    priced: lookup.found && packageHasPrice(lookup.priceString, lookup.price),
  };
  const rest = classified.packages.filter((pkg) => pkg.plan !== "pack" && pkg.id !== "pack");
  return { ...classified, packages: [...rest, fact].slice(0, 12) };
}

/** Code and name only. Message text is ignored, including when it contains a key. */
export function offeringsErrorFacts(error: unknown): { errorCode: string; errorName: string } {
  if (!error || typeof error !== "object") {
    return { errorCode: paywallToken(error, 64), errorName: "" };
  }
  const record = error as Record<string, unknown>;
  const userInfo = record.userInfo && typeof record.userInfo === "object"
    ? record.userInfo as Record<string, unknown>
    : {};
  const errorCode = paywallToken(record.code, 64)
    || paywallToken(record.readableErrorCode, 64)
    || paywallToken(userInfo.readableErrorCode, 64);
  return { errorCode, errorName: paywallToken(record.name, 64) };
}
