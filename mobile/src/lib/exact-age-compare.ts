/**
 * Exact-age comparison on the paywall.
 * The rates are fixed facts. Do not recompute or re-round them.
 * DeerAge named the exact age class on 28 of 51 known-age live bucks (shown as 55%).
 * Wildlife professionals named the right year class 36% of the time (Gee, Webb & Holman 2014).
 */

export const EXACT_AGE_LABEL = "Exact age";
export const DEERAGE_BAR_LABEL = "DeerAge 55%";
export const PROS_BAR_LABEL = "Wildlife pros 36%";
export const DIFFERENT_PHOTOS_LABEL = "Different photos";

export const DEERAGE_EXACT_HITS = 28;
export const DEERAGE_EXACT_BUCKS = 51;
export const DEERAGE_EXACT_PERCENT = 55;
export const PROS_EXACT_PERCENT = 36;

export const PROS_CITATION_URL = "https://doi.org/10.1002/wsb.359";

/** Full sheet copy, including the DOI. */
export const EXACT_AGE_CITATION =
  "Gee, Webb & Holman, Wildlife Society Bulletin 2014 (https://doi.org/10.1002/wsb.359): 106 wildlife professionals aged photos of 70 known-age bucks and named the right year class 36% of the time on average. DeerAge: exact age class on 28 of 51 known-age live bucks.";

export const EXACT_AGE_ACCESSIBILITY_LABEL = "Exact age. DeerAge 55%. Wildlife pros 36%.";

/** Photo height before the comparison is turned on. */
export const PAYWALL_HERO_HEIGHT = 220;
/** Laid-out height of the comparison, not counting the gap under it. */
export const EXACT_AGE_COMPARE_HEIGHT = 58;
/** Gap between the comparison and the plan cards. */
export const EXACT_AGE_COMPARE_MARGIN_BOTTOM = 6;
/** Space the comparison adds. The photo gives this back so the paywall does not grow. */
export const EXACT_AGE_COMPARE_BLOCK = EXACT_AGE_COMPARE_HEIGHT + EXACT_AGE_COMPARE_MARGIN_BOTTOM;

/** Width of a bar on a 0–100 scale. The two widths stay in the ratio 55:36. */
export function exactAgeBarWidth(percent: number): `${number}%` {
  return `${percent}%`;
}

/** Off unless remote config sends true. A missing flag (older server or cached flags) stays off. */
export function exactAgeCompareOn(flag: boolean | null | undefined): boolean {
  return flag === true;
}

/**
 * Photo height. With the comparison on, the photo shortens by that block
 * so a 6.1-inch paywall does not grow and does not gain another scroll.
 */
export function paywallHeroHeight(showCompare: boolean, hasPhoto: boolean): number {
  if (!hasPhoto) return 0;
  if (!showCompare) return PAYWALL_HERO_HEIGHT;
  return PAYWALL_HERO_HEIGHT - EXACT_AGE_COMPARE_BLOCK;
}
