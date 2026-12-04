/**
 * Classifies what the paywall screen learned about store prices.
 * The outcomes stay separate. A boolean would hide "opened but still loading"
 * from "the offering came back empty" and from "the SDK call failed".
 * Price strings, error messages, and keys are never part of the result.
 */

export const PAYWALL_OFFERINGS_TIMEOUT_MS = 12_000;

export const PAYWALL_OUTCOMES = [
  "opened",
  "loaded",
  "empty",
  "failed",
  "timeout",
  "not_configured",
] as const;

export type PaywallOutcome = (typeof PAYWALL_OUTCOMES)[number];

export type PaywallAppUserIdKind = "revenuecat" | "local_fallback" | "missing";

export type PaywallPlanId = "season" | "monthly";

const TOKEN = /^[A-Za-z0-9_$.:+-]{1,80}$/;

export function paywallToken(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!TOKEN.test(trimmed)) return null;
  const lower = trimmed.toLowerCase();
  if (
    lower.startsWith("sk_")
    || lower.startsWith("appl_")
    || lower.startsWith("goog_")
    || lower.includes("secret")
    || lower.includes("bearer")
  ) {
    return null;
  }
  return trimmed;
}

export function classifyAppUserId(appUserId: string): PaywallAppUserIdKind {
  const trimmed = appUserId.trim();
  if (!trimmed) return "missing";
  if (trimmed.startsWith("local-")) return "local_fallback";
  return "revenuecat";
}

export interface PackageFact {
  packageId: string;
  productId: string;
  priceString: string;
  price: number | null;
}

export interface OfferingsFacts {
  ok: boolean;
  reason: "web_not_supported" | "not_configured" | "sdk_error" | null;
  errorCode: string | null;
  errorName: string | null;
  currentOfferingId: string | null;
  offeringId: string | null;
  packages: PackageFact[];
}

export interface PaywallClassification {
  outcome: PaywallOutcome;
  appUserIdKind: PaywallAppUserIdKind;
  revenueCatConfigured: boolean;
  revenueCatKeyPresent: boolean;
  offeringId: string | null;
  currentOfferingId: string | null;
  packagesWithPrice: string[];
  packagesMissingPrice: string[];
  pricedPlans: PaywallPlanId[];
  errorCode: string | null;
  errorName: string | null;
}

interface RawPackage {
  identifier?: string;
  product?: {
    identifier?: string;
    priceString?: string;
    price?: number;
  } | null;
}

interface RawOffering {
  identifier?: string;
  availablePackages?: readonly RawPackage[] | null;
}

function guardReason(value: unknown): OfferingsFacts["reason"] {
  if (value === "web_not_supported" || value === "not_configured" || value === "sdk_error") return value;
  return null;
}

function packageFact(raw: RawPackage): PackageFact | null {
  const packageId = typeof raw.identifier === "string" ? raw.identifier : "";
  const productId = typeof raw.product?.identifier === "string" ? raw.product.identifier : "";
  if (!packageId && !productId) return null;
  const priceString = typeof raw.product?.priceString === "string" ? raw.product.priceString : "";
  const priceValue = raw.product?.price;
  const price = typeof priceValue === "number" && Number.isFinite(priceValue) ? priceValue : null;
  return { packageId, productId, priceString, price };
}

function offeringPackages(offering: RawOffering | null | undefined): PackageFact[] {
  const packages = offering?.availablePackages;
  if (!packages) return [];
  const facts: PackageFact[] = [];
  for (const raw of packages) {
    const fact = packageFact(raw);
    if (fact) facts.push(fact);
  }
  return facts;
}

export function offeringsErrorFacts(error: unknown): { errorCode: string | null; errorName: string | null } {
  if (!error || typeof error !== "object") return { errorCode: null, errorName: null };
  const record = error as Record<string, unknown>;
  const name = paywallToken(record.name);
  const userInfo = record.userInfo;
  let readable: string | null = null;
  if (userInfo && typeof userInfo === "object") {
    readable = paywallToken((userInfo as Record<string, unknown>).readableErrorCode);
  }
  let code = readable;
  if (!code) code = paywallToken(record.code);
  if (!code && typeof record.code === "number" && Number.isFinite(record.code)) {
    code = paywallToken(String(Math.trunc(record.code)));
  }
  return { errorCode: code, errorName: name };
}

/**
 * The offering the paywall actually renders: `all[offeringId]`, or current.
 * A missing current offering is the "Plans couldn't be loaded" path, so packages
 * from any other offering are ignored.
 */
export function offeringsFactsFromResult(
  result:
    | { ok: true; data: { current?: RawOffering | null; all?: Record<string, RawOffering> | null } }
    | { ok: false; reason?: string | null; error?: unknown },
  offeringIdWanted: string,
): OfferingsFacts {
  if (!result.ok) {
    const error = offeringsErrorFacts(result.error);
    return {
      ok: false,
      reason: guardReason(result.reason),
      errorCode: error.errorCode,
      errorName: error.errorName,
      currentOfferingId: null,
      offeringId: null,
      packages: [],
    };
  }
  const current = result.data.current ?? null;
  const currentOfferingId = paywallToken(current?.identifier);
  if (!current) {
    return {
      ok: true,
      reason: null,
      errorCode: null,
      errorName: null,
      currentOfferingId: null,
      offeringId: null,
      packages: [],
    };
  }
  const wanted = result.data.all?.[offeringIdWanted] ?? current;
  return {
    ok: true,
    reason: null,
    errorCode: null,
    errorName: null,
    currentOfferingId,
    offeringId: paywallToken(wanted?.identifier) ?? currentOfferingId,
    packages: offeringPackages(wanted),
  };
}

function hasStorePrice(pkg: PackageFact): boolean {
  if (pkg.priceString.trim().length > 0) return true;
  return typeof pkg.price === "number" && Number.isFinite(pkg.price) && pkg.price > 0;
}

function emptyDetails(input: {
  appUserId: string;
  revenueCatKeyPresent: boolean;
  revenueCatConfigured: boolean;
}): Pick<
  PaywallClassification,
  | "appUserIdKind"
  | "revenueCatConfigured"
  | "revenueCatKeyPresent"
  | "offeringId"
  | "currentOfferingId"
  | "packagesWithPrice"
  | "packagesMissingPrice"
  | "pricedPlans"
  | "errorCode"
  | "errorName"
> {
  return {
    appUserIdKind: classifyAppUserId(input.appUserId),
    revenueCatConfigured: input.revenueCatKeyPresent && input.revenueCatConfigured,
    revenueCatKeyPresent: input.revenueCatKeyPresent,
    offeringId: null,
    currentOfferingId: null,
    packagesWithPrice: [],
    packagesMissingPrice: [],
    pricedPlans: [],
    errorCode: null,
    errorName: null,
  };
}

export function classifyPaywallSnapshot(input: {
  phase: "opened" | "timeout" | "resolved";
  appUserId: string;
  revenueCatKeyPresent: boolean;
  revenueCatConfigured: boolean;
  offerings?: OfferingsFacts | null;
  seasonProductId?: string;
  monthlyProductId?: string;
}): PaywallClassification {
  const base = emptyDetails(input);
  if (input.phase === "opened") return { ...base, outcome: "opened" };
  if (!input.revenueCatKeyPresent) return { ...base, outcome: "not_configured" };
  if (input.phase === "timeout") return { ...base, outcome: "timeout" };

  const offerings = input.offerings;
  if (!offerings || !offerings.ok) {
    if (!offerings || offerings.reason === "not_configured" || offerings.reason === "web_not_supported") {
      return { ...base, outcome: "not_configured" };
    }
    return {
      ...base,
      outcome: "failed",
      errorCode: offerings.errorCode,
      errorName: offerings.errorName,
    };
  }
  if (!offerings.currentOfferingId) {
    return { ...base, outcome: "empty" };
  }

  const packagesWithPrice: string[] = [];
  const packagesMissingPrice: string[] = [];
  const pricedPlans: PaywallPlanId[] = [];
  const seasonId = input.seasonProductId?.trim() ?? "";
  const monthlyId = input.monthlyProductId?.trim() ?? "";
  for (const pkg of offerings.packages) {
    const packageId = paywallToken(pkg.packageId);
    const priced = hasStorePrice(pkg);
    if (packageId) {
      const list = priced ? packagesWithPrice : packagesMissingPrice;
      if (!list.includes(packageId)) list.push(packageId);
    }
    if (!priced) continue;
    const plan: PaywallPlanId | null = seasonId && pkg.productId === seasonId
      ? "season"
      : monthlyId && pkg.productId === monthlyId
        ? "monthly"
        : null;
    if (plan && !pricedPlans.includes(plan)) pricedPlans.push(plan);
  }
  if (pricedPlans.includes("season") && pricedPlans.includes("monthly")) {
    pricedPlans.splice(0, pricedPlans.length, "season", "monthly");
  }

  const details = {
    ...base,
    offeringId: offerings.offeringId,
    currentOfferingId: offerings.currentOfferingId,
    packagesWithPrice,
    packagesMissingPrice,
    pricedPlans,
  };
  if (packagesWithPrice.length === 0 && pricedPlans.length === 0) {
    return { ...details, outcome: "empty" };
  }
  return { ...details, outcome: "loaded" };
}
