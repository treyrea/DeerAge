/**
 * Paywall order, most expensive first: Season Pass or Annual Pass, Monthly, Weekend Pack.
 * Prices are the store priceString. A missing product hides that card.
 * The primary pass stays selected. Monthly is selected when that card is hidden.
 * Annual Pass stays off until remote config turns it on. If the annual product
 * is missing from the offering, the Season Pass card is the fallback.
 */

import { ANNUAL_PASS_PRODUCT_ID, type PaywallResultSummary } from "./products";
import { SEASON_PASS_PRODUCT_ID } from "../../../shared/season-pass";

export { ANNUAL_PASS_PRODUCT_ID };

export const SEASON_PASS_DETAIL = "Through Jan 31 · One payment";
export const ANNUAL_PASS_DETAIL = "Every year · Auto-renews";
export const MONTHLY_DETAIL = "Every month · Cancel anytime";
export const WEEKEND_PACK_DETAIL = "10 scans · Never expire";
export const MOMENT_VALUE_PROP = "Keep aging bucks like this one.";
export const SEASON_PASS_NOTE = "One payment covers the rest of the season. Monthly bills every month.";
export const ANNUAL_PASS_NOTE = "Annual Pass bills once a year and renews unless you cancel. Monthly bills every month.";
export const SEASON_PASS_DISCLOSURE = "One-time payment charged to your Apple ID. Season Pass does not renew.";
export const ANNUAL_PASS_DISCLOSURE = "Billed every year until you cancel in App Store settings. Payment is charged to your Apple ID. Annual Pass auto-renews annually unless canceled.";
export const MONTHLY_DISCLOSURE = "Billed every month until you cancel in App Store settings. Payment is charged to your Apple ID.";
export const PACK_DISCLOSURE = "One-time purchase charged to your Apple ID. Not a subscription. These scans never expire.";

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
  /** True only when the Annual Pass card is the one on screen. */
  annualPass: boolean;
  primaryProductId: string;
}

function priceOf(packages: PricedPackage[], productId: string): string {
  const match = packages.find((pkg) => pkg.productId === productId);
  return match?.priceString?.trim() ?? "";
}

function seasonCard(productId: string, priceLabel: string): PaywallPlan {
  return {
    id: "season",
    title: "Season Pass",
    detail: SEASON_PASS_DETAIL,
    priceLabel,
    productId,
  };
}

function annualCard(productId: string, priceLabel: string): PaywallPlan {
  return {
    id: "season",
    title: "Annual Pass",
    detail: ANNUAL_PASS_DETAIL,
    priceLabel,
    productId,
  };
}

export function paywallOffer(input: {
  packages: PricedPackage[];
  seasonProductId?: string;
  monthlyProductId: string;
  packProductId?: string;
  /** Remote-config switch. Missing or false keeps Season Pass. */
  annualPass?: boolean;
  annualProductId?: string;
}): PaywallOffer {
  const seasonId = input.seasonProductId?.trim() || SEASON_PASS_PRODUCT_ID;
  const annualId = input.annualProductId?.trim() || ANNUAL_PASS_PRODUCT_ID;
  const annualWanted = input.annualPass === true;
  const annualPrice = annualWanted ? priceOf(input.packages, annualId) : "";
  const seasonPrice = priceOf(input.packages, seasonId);
  const monthlyPrice = priceOf(input.packages, input.monthlyProductId);
  const plans: PaywallPlan[] = [];
  let annualPass = false;
  let primaryProductId = seasonId;
  if (annualPrice) {
    plans.push(annualCard(annualId, annualPrice));
    annualPass = true;
    primaryProductId = annualId;
  } else if (seasonPrice) {
    plans.push(seasonCard(seasonId, seasonPrice));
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
  const seasonHidden = plans.every((plan) => plan.id !== "season");
  const selected: "season" | "monthly" = seasonHidden ? "monthly" : "season";
  return { plans, selected, seasonHidden, annualPass, primaryProductId };
}

/** Bottom-of-paywall terms for the selected card. A pack is a one-time purchase. */
export function paywallDisclosure(planId: PaywallPlanId, annualPass = false): string {
  if (planId === "pack") return PACK_DISCLOSURE;
  if (planId === "monthly") return MONTHLY_DISCLOSURE;
  if (annualPass) return ANNUAL_PASS_DISCLOSURE;
  return SEASON_PASS_DISCLOSURE;
}

export function paywallPlanNote(annualPass: boolean): string {
  return annualPass ? ANNUAL_PASS_NOTE : SEASON_PASS_NOTE;
}

export function primaryPassName(annualPass: boolean): "Annual Pass" | "Season Pass" {
  return annualPass ? "Annual Pass" : "Season Pass";
}

export function winBackCta(offerId: string, annualPass: boolean): string {
  if (offerId.trim()) return "See the return offer";
  return `See ${primaryPassName(annualPass)}`;
}

export function quotaPassLine(annualPass: boolean): string {
  return annualPass
    ? "An Annual Pass keeps Quick Check, Age, and Score available"
    : "A Season Pass keeps Quick Check, Age, and Score available";
}

export function modeSelectPassLine(annualPass: boolean): string {
  return annualPass ? "An Annual Pass keeps them coming" : "A Season Pass keeps them coming";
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
