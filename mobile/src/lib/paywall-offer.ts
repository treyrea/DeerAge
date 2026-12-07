/**
 * Paywall order, most expensive first: Season Pass, Monthly, Weekend Pack.
 * Prices are the store priceString. A missing product hides that card.
 * Season Pass stays selected. Monthly is selected when Season Pass is hidden.
 */

import { type PaywallResultSummary } from "./products";
import { PACK_BENEFIT, SEASON_ENDS_LINE } from "./pack-deal";
import { SEASON_PASS_PRODUCT_ID } from "../../../shared/season-pass";

export const SEASON_PASS_DETAIL = `${SEASON_ENDS_LINE}. One payment, no renewal`;
export const MONTHLY_DETAIL = "Billed every month. Cancel anytime.";
export const WEEKEND_PACK_DETAIL = PACK_BENEFIT;
export const MOMENT_VALUE_PROP = "Keep aging bucks like this one.";

export type PaywallPlanId = "season" | "monthly" | "pack";

export interface PricedPackage {
  productId: string;
  priceString: string;
}

export interface PaywallPlan {
  id: PaywallPlanId;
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
  packProductId?: string;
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
  const packId = input.packProductId?.trim() ?? "";
  const packPrice = packId ? priceOf(input.packages, packId) : "";
  if (packId && packPrice) {
    plans.push({
      id: "pack",
      title: "Weekend Pack",
      detail: WEEKEND_PACK_DETAIL,
      priceLabel: packPrice,
      productId: packId,
    });
  }
  const seasonHidden = !seasonPrice;
  const selected: "season" | "monthly" = seasonHidden ? "monthly" : "season";
  return { plans, selected, seasonHidden };
}

/** Bottom-of-paywall terms for the selected card. A pack is a one-time purchase. */
export function paywallDisclosure(planId: PaywallPlanId): string {
  if (planId === "pack") {
    return "One-time purchase charged to your Apple ID. Not a subscription. These scans never expire.";
  }
  if (planId === "monthly") {
    return "Billed every month until you cancel in App Store settings. Payment is charged to your Apple ID.";
  }
  return "One-time payment charged to your Apple ID. Season Pass does not renew.";
}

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
