/**
 * Paywall age comparison. The numbers are fixed facts. Do not recompute them.
 * DeerAge was right on 41 of 51 known-age live bucks: 28 exact, 13 within one year.
 * Wildlife professionals named the exact year class 36% of the time (Gee, Webb and Holman 2014).
 */

export const DIFFERENT_PHOTOS_LABEL = "Different photos";

export const DEERAGE_EXACT_HITS = 28;
export const DEERAGE_WITHIN_YEAR = 13;
export const DEERAGE_EXACT_BUCKS = 51;
export const DEERAGE_RIGHT = DEERAGE_EXACT_HITS + DEERAGE_WITHIN_YEAR;
export const PROS_COUNT = 106;
export const PROS_BUCKS = 70;
export const PROS_EXACT_PERCENT = 36;

export const PROS_CITATION_URL = "https://doi.org/10.1002/wsb.359";

export const TARGET_DEERAGE_TITLE = "DeerAge";
export const TARGET_PROS_TITLE = "Deer biologists";
export const TARGET_DEERAGE_CAPTION = "8 of 10 right";
export const TARGET_PROS_CAPTION = "About 4 of 10 right";
export const TARGET_LEGEND = "Red = exact age · Dark ring = within 1 year · Cream = wrong";

/** Sheet opened from the (i) next to the targets. */
export const AGE_TARGET_SHEET =
  "DeerAge was right on 41 of 51 known-age live bucks (28 exact, 13 more within a one-year range). Biologists: 106 wildlife pros aged 70 known-age bucks, exact year class only, 36% (Gee, Webb and Holman, Wildlife Society Bulletin 2014). Different photo sets.";

/** Photo height. Short enough that the targets, review, and Season Pass stay on one 390×844 screen. */
export const PAYWALL_HERO_HEIGHT = 112;

/** Off unless remote config sends true. The targets replaced the bars; the flag no longer draws them. */
export function exactAgeCompareOn(flag: boolean | null | undefined): boolean {
  return flag === true;
}

export function paywallHeroHeight(_showCompare: boolean, hasPhoto: boolean): number {
  if (!hasPhoto) return 0;
  return PAYWALL_HERO_HEIGHT;
}
