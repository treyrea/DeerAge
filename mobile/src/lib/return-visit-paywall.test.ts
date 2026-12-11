import fs from "fs";
import path from "path";
import { MONTHLY_PRODUCT_ID } from "./products";
import { paywallOffer } from "./paywall-offer";
import { SEASON_PASS_PRODUCT_ID } from "../../../shared/season-pass";
import {
  RETURN_VISIT_GAP_MS,
  RETURN_VISIT_MAX_SHOWS,
  RETURN_VISIT_WAIT_MS,
  lastLocalDeer,
  returnVisitPresentation,
  shouldShowReturnVisitPaywall,
  type ReturnVisitInput,
} from "./return-visit-paywall";

const ready: ReturnVisitInput = {
  entitled: false,
  remainingFree: 0,
  scanCredits: 0,
  limitAt: 0,
  lastShownAt: null,
  shownCount: 0,
  now: RETURN_VISIT_WAIT_MS,
};

describe("return-visit paywall eligibility", () => {
  it("stays quiet while free scans remain", () => {
    expect(shouldShowReturnVisitPaywall({ ...ready, remainingFree: 1 })).toBe(false);
    expect(shouldShowReturnVisitPaywall({ ...ready, remainingFree: 3 })).toBe(false);
    expect(shouldShowReturnVisitPaywall({ ...ready, remainingFree: null })).toBe(false);
  });

  it("stays quiet for an active entitlement, subscription, or Season Pass", () => {
    expect(shouldShowReturnVisitPaywall({ ...ready, entitled: true })).toBe(false);
  });

  it("stays quiet while Weekend Pack scans remain", () => {
    expect(shouldShowReturnVisitPaywall({ ...ready, scanCredits: 4 })).toBe(false);
  });

  it("stays quiet less than 24 hours after the limit", () => {
    expect(shouldShowReturnVisitPaywall({ ...ready, now: RETURN_VISIT_WAIT_MS - 1 })).toBe(false);
    expect(shouldShowReturnVisitPaywall({ ...ready, limitAt: null })).toBe(false);
  });

  it("opens at 24 hours, with Season Pass preselected", () => {
    expect(shouldShowReturnVisitPaywall(ready)).toBe(true);
    expect(shouldShowReturnVisitPaywall({ ...ready, now: RETURN_VISIT_WAIT_MS + 60_000 })).toBe(true);
    const offer = paywallOffer({
      packages: [
        { productId: SEASON_PASS_PRODUCT_ID, priceString: "$19.99" },
        { productId: MONTHLY_PRODUCT_ID, priceString: "$9.99" },
      ],
      monthlyProductId: MONTHLY_PRODUCT_ID,
      seasonProductId: SEASON_PASS_PRODUCT_ID,
    });
    expect(offer.selected).toBe("season");
    const shown = returnVisitPresentation({
      imageUri: "file:///buck.jpg",
      headline: "3.5 yrs",
      call: "SHOOTER",
    });
    expect(shown.selected).toBe("season");
    expect(shown.summary?.imageUri).toBe("file:///buck.jpg");
    expect(shown.summary?.headline).toBe("3.5 yrs");
  });

  it("stays quiet when it was shown less than 48 hours ago", () => {
    const now = RETURN_VISIT_WAIT_MS + RETURN_VISIT_GAP_MS;
    expect(shouldShowReturnVisitPaywall({
      ...ready,
      now,
      lastShownAt: now - RETURN_VISIT_GAP_MS + 1,
      shownCount: 1,
    })).toBe(false);
  });

  it("opens again at 48 hours while the hunter has seen it fewer than 3 times", () => {
    const now = RETURN_VISIT_WAIT_MS + RETURN_VISIT_GAP_MS;
    expect(shouldShowReturnVisitPaywall({
      ...ready,
      now,
      lastShownAt: now - RETURN_VISIT_GAP_MS,
      shownCount: 1,
    })).toBe(true);
    expect(shouldShowReturnVisitPaywall({
      ...ready,
      now,
      lastShownAt: now - RETURN_VISIT_GAP_MS,
      shownCount: RETURN_VISIT_MAX_SHOWS - 1,
    })).toBe(true);
  });

  it("stops after 3 shows", () => {
    expect(shouldShowReturnVisitPaywall({
      ...ready,
      lastShownAt: 0,
      shownCount: RETURN_VISIT_MAX_SHOWS,
      now: RETURN_VISIT_GAP_MS,
    })).toBe(false);
    expect(shouldShowReturnVisitPaywall({
      ...ready,
      shownCount: RETURN_VISIT_MAX_SHOWS + 1,
    })).toBe(false);
  });

  it("still opens with Season Pass selected when no last deer is stored", () => {
    expect(lastLocalDeer({ moment: null, fallback: null })).toBeNull();
    const missing = returnVisitPresentation(null);
    expect(missing.selected).toBe("season");
    expect(missing.summary).toBeNull();
    const fromHistory = lastLocalDeer({
      moment: null,
      fallback: { imageUri: "file:///older.jpg", ageLabel: "4.5 years", call: "SHOOTER" },
    });
    expect(fromHistory?.imageUri).toBe("file:///older.jpg");
    expect(returnVisitPresentation(fromHistory).selected).toBe("season");
  });

  it("keeps Not now one tap away on the return-visit paywall", () => {
    const screen = fs.readFileSync(path.join(__dirname, "../screens/TierPaywallScreen.tsx"), "utf8");
    const offer = fs.readFileSync(path.join(__dirname, "../components/PaywallOffer.tsx"), "utf8");
    expect(screen).toContain("RETURN_VISIT_DISMISS");
    expect(screen).toContain("RETURN_VISIT_REASON");
    expect(offer).toContain("testID=\"paywall-not-now\"");
    expect(offer).toContain("dismissLabel");
  });
});
