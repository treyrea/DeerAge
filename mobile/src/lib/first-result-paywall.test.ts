import {
  BUDDY_PHOTO_LINE,
  CHARGE_NOTE,
  GENERIC_RESULT_HEADLINE,
  GROUP_LINE,
  firstResultHeadline,
  freeScansLeftLine,
  lowestStorePrice,
  paywallPlacement,
  scanTimeline,
  shouldShowFirstResultPaywall,
  shouldShowScanIntro,
} from "./first-result-paywall";

const ready = {
  successfulAge: true,
  alreadyShown: false,
  entitled: false,
  scanCredits: 0,
  remainingFree: 2,
  hydrated: true,
};

describe("first-result paywall, once", () => {
  it("shows after the first successful age, with two free scans left", () => {
    expect(shouldShowFirstResultPaywall(ready)).toBe(true);
  });

  it("does not show twice, or before the store has rehydrated", () => {
    expect(shouldShowFirstResultPaywall({ ...ready, alreadyShown: true })).toBe(false);
    expect(shouldShowFirstResultPaywall({ ...ready, hydrated: false })).toBe(false);
  });

  it("does not show to a subscriber or someone with pack credits", () => {
    expect(shouldShowFirstResultPaywall({ ...ready, entitled: true })).toBe(false);
    expect(shouldShowFirstResultPaywall({ ...ready, scanCredits: 10 })).toBe(false);
  });

  it("does not show on a failed read, the second scan, or the quota paywall", () => {
    expect(shouldShowFirstResultPaywall({ ...ready, successfulAge: false })).toBe(false);
    expect(shouldShowFirstResultPaywall({ ...ready, remainingFree: 3 })).toBe(false);
    expect(shouldShowFirstResultPaywall({ ...ready, remainingFree: 1 })).toBe(false);
    expect(shouldShowFirstResultPaywall({ ...ready, remainingFree: 0 })).toBe(false);
    expect(shouldShowFirstResultPaywall({ ...ready, remainingFree: null })).toBe(false);
  });
});

describe("onboarding scan intro, once", () => {
  const intro = { alreadyShown: false, entitled: false, scanCredits: 0, hydrated: true };

  it("shows at the end of onboarding before the first scan", () => {
    expect(shouldShowScanIntro(intro)).toBe(true);
  });

  it("shows only once, and not while editing an old profile", () => {
    expect(shouldShowScanIntro({ ...intro, alreadyShown: true })).toBe(false);
    expect(shouldShowScanIntro({ ...intro, editing: true })).toBe(false);
    expect(shouldShowScanIntro({ ...intro, hydrated: false })).toBe(false);
  });

  it("skips subscribers and pack credits", () => {
    expect(shouldShowScanIntro({ ...intro, entitled: true })).toBe(false);
    expect(shouldShowScanIntro({ ...intro, scanCredits: 1 })).toBe(false);
  });
});

describe("scan timeline", () => {
  it("describes the first result from the scans still left", () => {
    const timeline = scanTimeline({ remainingFree: 2 });
    expect(timeline.steps.map((step) => step.label)).toEqual([
      "Scan 1 done",
      "Scan 2 free",
      "Scan 3 free",
      "Pick a plan",
    ]);
    expect(timeline.steps.map((step) => step.state)).toEqual(["done", "free", "free", "plan"]);
    expect(timeline.line).toBe(
      `Scan 1 done · Scan 2 free · Scan 3 free · then pick a plan. ${CHARGE_NOTE}`,
    );
    expect(timeline.line).not.toMatch(/\$/);
  });

  it("marks every free scan used on the quota paywall", () => {
    const timeline = scanTimeline({ remainingFree: 0 });
    expect(timeline.steps.filter((step) => step.state === "done").map((step) => step.label)).toEqual([
      "Scan 1 done",
      "Scan 2 done",
      "Scan 3 done",
    ]);
    expect(timeline.line).toBe(
      `Scan 1 done · Scan 2 done · Scan 3 done · then pick a plan. ${CHARGE_NOTE}`,
    );
    expect(timeline.line).not.toMatch(/\bfree\b/);
  });

  it("counts a middle scan and clamps out-of-range remaining", () => {
    expect(scanTimeline({ remainingFree: 1 }).steps.map((step) => step.state)).toEqual([
      "done",
      "done",
      "free",
      "plan",
    ]);
    expect(scanTimeline({ remainingFree: 3 }).steps.every((step) => step.state !== "done")).toBe(true);
    expect(scanTimeline({ remainingFree: -4 }).line.startsWith("Scan 1 done · Scan 2 done · Scan 3 done")).toBe(true);
    expect(scanTimeline({ remainingFree: 9 }).line.startsWith("Scan 1 free · Scan 2 free · Scan 3 free")).toBe(true);
  });

  it("puts the lowest store price on the intro line and nowhere else", () => {
    const priced = scanTimeline({ remainingFree: 3, lowestPrice: "€2,99" });
    expect(priced.line).toBe(
      `Scan 1 free · Scan 2 free · Scan 3 free · then pick a plan from €2,99. ${CHARGE_NOTE}`,
    );
    expect(scanTimeline({ remainingFree: 3, lowestPrice: "  " }).line).not.toMatch(/from/);
    expect(scanTimeline({ remainingFree: 2, lowestPrice: "€2,99" }).line).not.toMatch(/€2,99/);
  });
});

describe("lowest store price", () => {
  it("uses the cheapest product's own price string", () => {
    expect(lowestStorePrice([
      { price: 19.99, priceString: "€19,99" },
      { price: 2.99, priceString: "€2,99" },
      { price: 12.99, priceString: "€12,99" },
    ])).toBe("€2,99");
  });

  it("skips a blank string even when that number is lower", () => {
    expect(lowestStorePrice([
      { price: 1, priceString: "  " },
      { price: 12.99, priceString: "£12.99" },
    ])).toBe("£12.99");
    expect(lowestStorePrice([{ price: Number.NaN, priceString: "$2.99" }])).toBeNull();
    expect(lowestStorePrice([])).toBeNull();
  });
});

describe("first-result headline and scans left", () => {
  it("builds the headline from the age the result already shows", () => {
    expect(firstResultHeadline("3.5")).toBe(`Your buck: 3.5 years. ${GENERIC_RESULT_HEADLINE}`);
    expect(firstResultHeadline("3.5–4.5")).toBe(`Your buck: 3.5–4.5 years. ${GENERIC_RESULT_HEADLINE}`);
    expect(firstResultHeadline("2.5-3.5 years")).toBe(`Your buck: 2.5-3.5 years. ${GENERIC_RESULT_HEADLINE}`);
  });

  it("falls back when the result has no age", () => {
    expect(firstResultHeadline("")).toBe(GENERIC_RESULT_HEADLINE);
    expect(firstResultHeadline("  ")).toBe(GENERIC_RESULT_HEADLINE);
    expect(firstResultHeadline("Your last deer")).toBe(GENERIC_RESULT_HEADLINE);
    expect(firstResultHeadline("Age class unavailable")).toBe(GENERIC_RESULT_HEADLINE);
  });

  it("counts free scans left after a free scan", () => {
    expect(freeScansLeftLine({ entitled: false, remaining: 2, scanCredits: 0 })).toBe("2 free scans left");
    expect(freeScansLeftLine({ entitled: false, remaining: 1, scanCredits: 0 })).toBe("1 free scan left");
    expect(freeScansLeftLine({ entitled: false, remaining: 0, scanCredits: 0 })).toBe("0 free scans left");
    expect(freeScansLeftLine({ entitled: true, remaining: 2, scanCredits: 0 })).toBeNull();
    expect(freeScansLeftLine({ entitled: false, remaining: null, scanCredits: 0 })).toBeNull();
    expect(freeScansLeftLine({ entitled: false, remaining: 0, scanCredits: 4 })).toBeNull();
  });
});

describe("placement and plain copy", () => {
  it("names the first-result and quota paywalls and ignores other reasons", () => {
    expect(paywallPlacement({ reason: "first_result" })).toBe("first_result");
    expect(paywallPlacement({ reason: "free_limit" })).toBe("quota");
    expect(paywallPlacement({ placement: "quota", reason: "records" })).toBe("quota");
    expect(paywallPlacement({ reason: "records" })).toBeNull();
    expect(paywallPlacement({})).toBeNull();
  });

  it("keeps the group line and the photo line free of prices and reviews", () => {
    expect(GROUP_LINE).toBe("Age every deer your buddies text you, too.");
    expect(BUDDY_PHOTO_LINE).toBe("Got a pic from a buddy? Pick it from your photos.");
    expect(GROUP_LINE).not.toMatch(/\$|review|rating|hunter/i);
    expect(BUDDY_PHOTO_LINE).not.toMatch(/\$/);
  });
});
