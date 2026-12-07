import {
  AGE_TARGET_SHEET,
  DEERAGE_EXACT_BUCKS,
  DEERAGE_EXACT_HITS,
  DEERAGE_RIGHT,
  DEERAGE_WITHIN_YEAR,
  DIFFERENT_PHOTOS_LABEL,
  PAYWALL_HERO_HEIGHT,
  PROS_BUCKS,
  PROS_CITATION_URL,
  PROS_COUNT,
  PROS_EXACT_PERCENT,
  TARGET_DEERAGE_CAPTION,
  TARGET_LEGEND,
  TARGET_PROS_CAPTION,
  TARGET_PROS_TITLE,
  exactAgeCompareOn,
  paywallHeroHeight,
} from "./exact-age-compare";

describe("age target facts", () => {
  it("keeps the published counts and does not print a 55 percent", () => {
    expect(DEERAGE_EXACT_HITS).toBe(28);
    expect(DEERAGE_WITHIN_YEAR).toBe(13);
    expect(DEERAGE_RIGHT).toBe(41);
    expect(DEERAGE_EXACT_BUCKS).toBe(51);
    expect(PROS_COUNT).toBe(106);
    expect(PROS_BUCKS).toBe(70);
    expect(PROS_EXACT_PERCENT).toBe(36);
    expect(TARGET_DEERAGE_CAPTION).toBe("8 of 10 right");
    expect(TARGET_PROS_TITLE).toBe("Deer biologists");
    expect(TARGET_PROS_CAPTION).toBe("About 4 of 10 right");
    expect(TARGET_LEGEND).toBe("Red = exact age · Dark ring = within 1 year · Cream = wrong");
    expect(DIFFERENT_PHOTOS_LABEL).toBe("Different photos");
    expect(AGE_TARGET_SHEET).toContain("41 of 51");
    expect(AGE_TARGET_SHEET).toContain("28 exact, 13 more within a one-year range");
    expect(AGE_TARGET_SHEET).toContain("36%");
    expect(AGE_TARGET_SHEET).toContain("Gee, Webb and Holman");
    expect(AGE_TARGET_SHEET).not.toContain("55%");
    expect(AGE_TARGET_SHEET).not.toContain(PROS_CITATION_URL);
  });

  it("stays off unless the flag is exactly true", () => {
    expect(exactAgeCompareOn(true)).toBe(true);
    expect(exactAgeCompareOn(false)).toBe(false);
    expect(exactAgeCompareOn(undefined)).toBe(false);
    expect(exactAgeCompareOn(null)).toBe(false);
  });

  it("keeps the photo short enough for the targets on one screen", () => {
    expect(paywallHeroHeight(false, true)).toBe(PAYWALL_HERO_HEIGHT);
    expect(paywallHeroHeight(true, true)).toBe(PAYWALL_HERO_HEIGHT);
    expect(paywallHeroHeight(true, false)).toBe(0);
    expect(PAYWALL_HERO_HEIGHT).toBeLessThanOrEqual(120);
  });
});
