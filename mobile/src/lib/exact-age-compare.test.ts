import {
  DEERAGE_BAR_LABEL,
  DEERAGE_EXACT_BUCKS,
  DEERAGE_EXACT_HITS,
  DEERAGE_EXACT_PERCENT,
  DIFFERENT_PHOTOS_LABEL,
  EXACT_AGE_ACCESSIBILITY_LABEL,
  EXACT_AGE_CITATION,
  EXACT_AGE_COMPARE_BLOCK,
  EXACT_AGE_LABEL,
  PAYWALL_HERO_HEIGHT,
  PROS_BAR_LABEL,
  PROS_CITATION_URL,
  PROS_EXACT_PERCENT,
  exactAgeBarWidth,
  exactAgeCompareOn,
  paywallHeroHeight,
} from "./exact-age-compare";

const CITATION = "Gee, Webb & Holman, Wildlife Society Bulletin 2014 (https://doi.org/10.1002/wsb.359): 106 wildlife professionals aged photos of 70 known-age bucks and named the right year class 36% of the time on average. DeerAge: exact age class on 28 of 51 known-age live bucks.";

describe("exact age comparison facts", () => {
  it("keeps the published rates and the citation word for word", () => {
    expect(EXACT_AGE_LABEL).toBe("Exact age");
    expect(DEERAGE_BAR_LABEL).toBe("DeerAge 55%");
    expect(PROS_BAR_LABEL).toBe("Wildlife pros 36%");
    expect(DIFFERENT_PHOTOS_LABEL).toBe("Different photos");
    expect(DEERAGE_EXACT_PERCENT).toBe(55);
    expect(PROS_EXACT_PERCENT).toBe(36);
    expect(DEERAGE_EXACT_HITS).toBe(28);
    expect(DEERAGE_EXACT_BUCKS).toBe(51);
    expect(EXACT_AGE_CITATION).toBe(CITATION);
    expect(EXACT_AGE_CITATION).toContain(PROS_CITATION_URL);
    expect(EXACT_AGE_CITATION).toContain("28 of 51 known-age live bucks");
    expect(EXACT_AGE_CITATION).toContain("36% of the time on average");
    expect(EXACT_AGE_CITATION).not.toContain("54");
    expect(EXACT_AGE_CITATION).not.toContain("55%");
    expect(EXACT_AGE_ACCESSIBILITY_LABEL).toBe("Exact age. DeerAge 55%. Wildlife pros 36%.");
  });

  it("draws the bars to scale on a 0 to 100 track", () => {
    expect(exactAgeBarWidth(DEERAGE_EXACT_PERCENT)).toBe("55%");
    expect(exactAgeBarWidth(PROS_EXACT_PERCENT)).toBe("36%");
    expect(DEERAGE_EXACT_PERCENT).toBeGreaterThan(PROS_EXACT_PERCENT);
  });

  it("stays off unless the flag is exactly true", () => {
    expect(exactAgeCompareOn(true)).toBe(true);
    expect(exactAgeCompareOn(false)).toBe(false);
    expect(exactAgeCompareOn(undefined)).toBe(false);
    expect(exactAgeCompareOn(null)).toBe(false);
  });

  it("shortens the photo by the comparison block so the paywall does not grow", () => {
    expect(paywallHeroHeight(false, true)).toBe(PAYWALL_HERO_HEIGHT);
    expect(paywallHeroHeight(true, true)).toBe(PAYWALL_HERO_HEIGHT - EXACT_AGE_COMPARE_BLOCK);
    expect(PAYWALL_HERO_HEIGHT - paywallHeroHeight(true, true)).toBe(EXACT_AGE_COMPARE_BLOCK);
    expect(paywallHeroHeight(true, false)).toBe(0);
  });
});
