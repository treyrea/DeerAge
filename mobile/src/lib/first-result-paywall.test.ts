import {
  BUDDY_PHOTO_LINE,
  GENERIC_RESULT_HEADLINE,
  NO_SURPRISES,
  GROUP_LINE,
  ageCallBadge,
  firstResultHeadline,
  freeScanFacts,
  freeScansLeftLine,
  keepScanningLabel,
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
  it("is three icon steps before any scan, and the price stays off the labels", () => {
    const timeline = scanTimeline({ remainingFree: 3, lowestPrice: "€2,99" });
    expect(timeline.steps).toHaveLength(3);
    expect(timeline.steps.map((step) => step.label)).toEqual([
      "3 free scans",
      "Scan 3: pick a plan",
      "No charge unless you pick",
    ]);
    expect(timeline.steps.map((step) => step.icon)).toEqual(["now", "lock", "safe"]);
    expect(timeline.steps.every((step) => step.detail === "")).toBe(true);
    expect(JSON.stringify(timeline)).not.toMatch(/€|\$|remind|renews|charge date/i);
    expect(NO_SURPRISES).toBe("No charge unless you pick");
    expect(NO_SURPRISES.toLowerCase()).not.toMatch(/auto-charged|never charged/);
  });

  it("leads with the buck and uses one free-scan count for the row and the exit", () => {
    const remaining = 2;
    const facts = freeScanFacts(remaining);
    const timeline = scanTimeline({ remainingFree: remaining, known: "3.5 yrs · SHOOTER" });
    const keep = keepScanningLabel(remaining);
    expect(facts).toEqual({ used: 1, remaining: 2, total: 3 });
    expect(timeline.steps.map((step) => step.label)).toEqual([
      "3.5 yrs · SHOOTER",
      "2 free left",
      "Plan after 3 free",
      "No charge unless you pick",
    ]);
    expect(keep).toBe("Keep scanning free (2 left)");
    expect(timeline.steps[1]?.label).toContain(String(facts.remaining));
    expect(keep).toContain(`${facts.remaining} left`);
    expect(timeline.steps[2]?.label).toContain(String(facts.total));
    expect(timeline.steps.map((step) => step.label).join(" ")).not.toMatch(/Scan 3/);
    expect(timeline.steps[0]?.current).toBe(true);
    expect(timeline.steps[1]?.small).toBe(true);
    expect(timeline.steps[1]?.label.split(/\s+/).length).toBeLessThanOrEqual(5);
  });

  it("checks off the scan that is done", () => {
    const timeline = scanTimeline({ remainingFree: 2, lowestPrice: "€2,99" });
    expect(timeline.steps[0]).toEqual({
      id: "used",
      icon: "check",
      label: "Scan 1 done",
      detail: "",
    });
    expect(timeline.steps[1]?.label).toBe("Scan 3: pick a plan");
    expect(timeline.steps).toHaveLength(3);
  });

  it("makes picking a plan the current step once the free scans are used", () => {
    const timeline = scanTimeline({ remainingFree: 0, lowestPrice: "€2,99" });
    expect(timeline.steps[0]).toEqual({
      id: "used",
      icon: "check",
      label: "Scans used",
      detail: "",
    });
    expect(timeline.steps[1]).toEqual({
      id: "plan",
      icon: "lock",
      label: "Pick a plan",
      detail: "",
      current: true,
    });
    expect(timeline.steps[2]).toMatchObject({ icon: "safe", label: "No charge unless you pick" });
    expect(timeline.steps[1]?.detail).not.toMatch(/€|\$|from/);
    expect(timeline.steps.some((step) => /left|after your 3rd/i.test(`${step.label} ${step.detail}`))).toBe(false);
  });

  it("counts a middle scan and clamps out-of-range remaining", () => {
    expect(scanTimeline({ remainingFree: 1 }).steps[0]).toMatchObject({
      icon: "check",
      label: "Scan 2 done",
      detail: "",
    });
    expect(scanTimeline({ remainingFree: 9 }).steps[0]?.icon).toBe("now");
    expect(scanTimeline({ remainingFree: -4 }).steps[0]).toMatchObject({ icon: "check", label: "Scans used" });
  });

  it("leaves the price off when the store did not return one", () => {
    expect(scanTimeline({ remainingFree: 3, lowestPrice: "  " }).steps[1]?.label).toBe("Scan 3: pick a plan");
    expect(scanTimeline({ remainingFree: 3 }).steps[1]?.label).not.toMatch(/\$/);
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
  it("keeps the headline to a glance and puts the age on the badge", () => {
    expect(firstResultHeadline("3.5")).toBe(GENERIC_RESULT_HEADLINE);
    expect(GENERIC_RESULT_HEADLINE).toBe("You know this buck");
    expect(GENERIC_RESULT_HEADLINE).not.toMatch(/scan/i);
    expect(firstResultHeadline("3.5").split(/\s+/).length).toBeLessThanOrEqual(6);
    expect(ageCallBadge("3.5", "SHOOTER")).toBe("3.5 yrs · SHOOTER");
    expect(ageCallBadge("3.5–4.5", "LET WALK")).toBe("3.5–4.5 yrs · LET WALK");
    expect(ageCallBadge("2.5-3.5 years", "SHOOTER")).toBe("2.5-3.5 yrs · SHOOTER");
  });

  it("falls back when the result has no age", () => {
    expect(firstResultHeadline("")).toBe(GENERIC_RESULT_HEADLINE);
    expect(firstResultHeadline("  ")).toBe(GENERIC_RESULT_HEADLINE);
    expect(firstResultHeadline("Your last deer")).toBe(GENERIC_RESULT_HEADLINE);
    expect(ageCallBadge("", "SHOOTER")).toBe("SHOOTER");
    expect(ageCallBadge("Age class unavailable", "SHOOTER")).toBe("SHOOTER");
  });

  it("names the free-scan exit from the scans still left", () => {
    expect(keepScanningLabel(2)).toBe("Keep scanning free (2 left)");
    expect(keepScanningLabel(1)).toBe("Keep scanning free (1 left)");
    expect(keepScanningLabel(0)).toBeNull();
    expect(keepScanningLabel(null)).toBeNull();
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
