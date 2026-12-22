import {
  NEXT_BUCK_HEADLINE,
  PACK_BENEFIT,
  QUOTA_HEADLINE_FALLBACK,
  SEASON_ENDS_LINE,
  SHELLS_LINE,
  STORE_REVIEW_BYLINE,
  STORE_REVIEW_QUOTE,
  lowPackLine,
  perScanLine,
  quotaHeadline,
  shouldShowLowPackPrompt,
} from "./pack-deal";

describe("per-scan price", () => {
  it("turns the store price into cents for a dollar pack", () => {
    expect(perScanLine(2.99, "$2.99")).toBe("about 30¢ a scan");
    expect(perScanLine(4.99, "$4.99")).toBe("about 50¢ a scan");
  });

  it("keeps another currency's own symbol and decimal mark", () => {
    expect(perScanLine(2.99, "€2,99")).toBe("about €0,30 a scan");
    expect(perScanLine(2.99, "2,99 €")).toBe("about 0,30 € a scan");
    expect(perScanLine(12.99, "£12.99")).toBe("about £1.30 a scan");
  });

  it("hides the line when the store price is missing", () => {
    expect(perScanLine(Number.NaN, "$2.99")).toBeNull();
    expect(perScanLine(0, "$2.99")).toBeNull();
    expect(perScanLine(2.99, "  ")).toBeNull();
    expect(perScanLine(2.99, "free")).toBeNull();
    expect(JSON.stringify(perScanLine(2.99, "$2.99"))).not.toContain("2.99");
  });
});

describe("third-scan headline", () => {
  it("talks about the next buck when a result is on screen", () => {
    expect(quotaHeadline(true)).toBe(NEXT_BUCK_HEADLINE);
    expect(quotaHeadline(true, "Keep aging deer")).toBe(NEXT_BUCK_HEADLINE);
  });

  it("falls back when there is no last result", () => {
    expect(quotaHeadline(false)).toBe(QUOTA_HEADLINE_FALLBACK);
    expect(quotaHeadline(false, "  ")).toBe(QUOTA_HEADLINE_FALLBACK);
    expect(quotaHeadline(false, "Age every deer")).toBe("Age every deer");
  });
});

describe("low-pack prompt", () => {
  const open = { entitled: false, scanCredits: 2, packBuyer: true, dismissedAt: null as number | null };

  it("shows at 2 and at 1, and again when the count drops", () => {
    expect(shouldShowLowPackPrompt(open)).toBe(true);
    expect(shouldShowLowPackPrompt({ ...open, scanCredits: 1 })).toBe(true);
    expect(shouldShowLowPackPrompt({ ...open, dismissedAt: 2 })).toBe(false);
    expect(shouldShowLowPackPrompt({ ...open, scanCredits: 1, dismissedAt: 2 })).toBe(true);
  });

  it("shows at zero only for someone who already had a pack", () => {
    expect(shouldShowLowPackPrompt({ ...open, scanCredits: 0, packBuyer: true })).toBe(true);
    expect(shouldShowLowPackPrompt({ ...open, scanCredits: 0, packBuyer: false })).toBe(false);
    expect(shouldShowLowPackPrompt({ ...open, scanCredits: 0, packBuyer: true, dismissedAt: 0 })).toBe(false);
  });

  it("stays quiet for a subscriber, a full pack, and a dismissed count", () => {
    expect(shouldShowLowPackPrompt({ ...open, entitled: true })).toBe(false);
    expect(shouldShowLowPackPrompt({ ...open, scanCredits: 3 })).toBe(false);
    expect(shouldShowLowPackPrompt({ ...open, scanCredits: 10 })).toBe(false);
    expect(lowPackLine(2)).toBe("2 scans left · Season Pass covers the rest");
    expect(lowPackLine(1)).toBe("1 scan left · Season Pass covers the rest");
    expect(lowPackLine(1, true)).toBe("1 scan left · Annual Pass covers the rest");
  });
});

describe("plain pack copy", () => {
  it("states the season end once and does not invent urgency or extra reviews", () => {
    expect(SEASON_ENDS_LINE).toBe("Season ends Jan 31");
    expect(SEASON_ENDS_LINE.toLowerCase()).not.toMatch(/hour|left today|countdown/);
    expect(PACK_BENEFIT).toBe("10 scans · never expire · carry over to next season · no subscription");
    expect(SHELLS_LINE).toBe("Less than a box of shells. Know before you pull the trigger.");
    expect(STORE_REVIEW_QUOTE).toBe("Super accurate! Errors on being a younger buck so you don't shoot younger than legal (cool aspect of it).");
    expect(STORE_REVIEW_BYLINE).toBe("The Roachster, App Store review");
  });
});
