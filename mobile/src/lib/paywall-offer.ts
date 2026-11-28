/**
 * Paywall order. Prices are the store priceString. A missing Season Pass
 * product hides that card and leaves Monthly, which is today's paywall.
 */

import { SCAN_PACK_10_ID, SCAN_PACK_30_ID, type PaywallResultSummary } from "./products";
import { SEASON_PASS_PRODUCT_ID } from "../../../shared/season-pass";

export const SEASON_PASS_DETAIL = "Through Jan 31 — one payment, no renewal";
export const MONTHLY_DETAIL = "Billed every month. Cancel anytime.";
export const MOMENT_VALUE_PROP = "Keep aging bucks like this one.";

export interface PricedPackage {
  productId: string;
  priceString: string;
}

export interface PaywallPlan {
  id: "season" | "monthly";
  title: string;
  detail: string;
  priceLabel: string;
  productId: string;
}

export interface PaywallOffer {
  plans: PaywallPlan[];
  selected: "season" | "monthly";
  seasonHidden: boolean;
}

function priceOf(packages: PricedPackage[], productId: string): string {
  const match = packages.find((pkg) => pkg.productId === productId);
  return match?.priceString?.trim() ?? "";
}

export function paywallOffer(input: {
  packages: PricedPackage[];
  seasonProductId?: string;
  monthlyProductId: string;
}): PaywallOffer {
  const seasonId = input.seasonProductId?.trim() || SEASON_PASS_PRODUCT_ID;
  const seasonPrice = priceOf(input.packages, seasonId);
  const monthlyPrice = priceOf(input.packages, input.monthlyProductId);
  const plans: PaywallPlan[] = [];
  if (seasonPrice) {
    plans.push({
      id: "season",
      title: "Season Pass",
      detail: SEASON_PASS_DETAIL,
      priceLabel: seasonPrice,
      productId: seasonId,
    });
  }
  if (monthlyPrice) {
    plans.push({
      id: "monthly",
      title: "Monthly",
      detail: MONTHLY_DETAIL,
      priceLabel: monthlyPrice,
      productId: input.monthlyProductId,
    });
  }
  const seasonHidden = !seasonPrice;
  const selected: "season" | "monthly" = seasonHidden ? "monthly" : "season";
  return { plans, selected, seasonHidden };
}

export interface TertiaryPack {
  id: string;
  scans: number;
  priceLabel: string;
}

/** Small options under the plans. A blank store price is left out. */
export function paywallMoment(input: {
  imageUri?: string | null;
  ageLabel?: string | null;
  call?: string | null;
  score?: number | null;
  confidence?: number | null;
}): PaywallResultSummary | null {
  const age = (input.ageLabel ?? "").trim();
  const call = (input.call ?? "").trim();
  const score = typeof input.score === "number" && Number.isFinite(input.score) && input.score > 0
    ? `${Math.round(input.score)} gross`
    : "";
  const line = [call, score].filter(Boolean).join(" · ");
  const imageUri = input.imageUri?.trim() || undefined;
  if (!age && !line && !imageUri) return null;
  const confidence = typeof input.confidence === "number" && input.confidence > 0
    ? Math.round(input.confidence)
    : undefined;
  return {
    imageUri,
    headline: age || "Your last deer",
    call: line || "Aged",
    confidence,
  };
}

export function tertiaryPacks(products: { identifier: string; priceString: string }[]): TertiaryPack[] {
  const specs = [
    { id: SCAN_PACK_10_ID, scans: 10 },
    { id: SCAN_PACK_30_ID, scans: 30 },
  ];
  return specs.flatMap((spec) => {
    const product = products.find((item) => item.identifier === spec.id);
    const priceLabel = product?.priceString?.trim() ?? "";
    if (!priceLabel) return [];
    return [{ id: spec.id, scans: spec.scans, priceLabel }];
  });
}
