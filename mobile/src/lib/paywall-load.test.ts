import { MONTHLY_PRODUCT_ID, SEASON_PASS_PRODUCT_ID } from "./products";
import {
  classifyAppUserId,
  classifyOfferings,
  offeringsErrorFacts,
  packageHasPrice,
} from "../../../shared/paywall-load";

describe("paywall price-load outcomes", () => {
  it("names a local fallback and a RevenueCat id", () => {
    expect(classifyAppUserId("")).toBe("missing");
    expect(classifyAppUserId("local-1733000000000-abcd1234")).toBe("local_fallback");
    expect(classifyAppUserId("$RCAnonymousID:11111111-2222-3333-4444-555555555555")).toBe("revenuecat");
  });

  it("records a missing SDK key without a price or a key", () => {
    const outcome = classifyOfferings({ sdkKeyPresent: false, raw: null });
    expect(outcome.offerings).toBe("not_configured");
    expect(outcome.errorCode).toBe("not_configured");
    expect(outcome.packages).toEqual([]);
    expect(JSON.stringify(outcome)).not.toContain("appl_");
  });

  it("keeps an unfinished getOfferings as pending", () => {
    const outcome = classifyOfferings({ sdkKeyPresent: true, raw: null });
    expect(outcome.offerings).toBe("pending");
    expect(outcome.packages).toEqual([]);
    expect(outcome.errorCode).toBe("");
  });

  it("lists package ids that have a store product and a price, and hides the price", () => {
    const outcome = classifyOfferings({
      sdkKeyPresent: true,
      seasonProductId: SEASON_PASS_PRODUCT_ID,
      monthlyProductId: MONTHLY_PRODUCT_ID,
      raw: {
        ok: true,
        currentOfferingId: "default",
        presentedOfferingId: "default",
        packages: [
          { packageId: "season", productId: SEASON_PASS_PRODUCT_ID, priceString: "$19.99", price: 19.99 },
          { packageId: "$rc_monthly", productId: MONTHLY_PRODUCT_ID, priceString: "", price: 0 },
          { packageId: "scans", productId: "", priceString: "$2.99", price: 2.99 },
        ],
      },
    });
    expect(outcome.offerings).toBe("loaded");
    expect(outcome.currentOfferingId).toBe("default");
    expect(outcome.packages).toEqual([
      { id: "season", plan: "season", storeProduct: true, priced: true },
      { id: "$rc_monthly", plan: "monthly", storeProduct: true, priced: false },
      { id: "scans", plan: "other", storeProduct: false, priced: true },
    ]);
    expect(JSON.stringify(outcome)).not.toContain("19.99");
    expect(JSON.stringify(outcome)).not.toContain("$2.99");
    expect(JSON.stringify(outcome)).not.toContain(SEASON_PASS_PRODUCT_ID);
  });

  it("treats a success with no current offering as empty", () => {
    const outcome = classifyOfferings({
      sdkKeyPresent: true,
      raw: { ok: true, currentOfferingId: "", packages: [{ packageId: "season", productId: SEASON_PASS_PRODUCT_ID, priceString: "$19.99" }] },
    });
    expect(outcome.offerings).toBe("empty");
    expect(outcome.packages).toEqual([]);
  });

  it("keeps an error code and drops the message and any key", () => {
    const facts = offeringsErrorFacts({
      code: "NetworkError",
      name: "PurchasesError",
      message: "request failed sk_live_not_a_key appl_not_a_key",
      userInfo: { readableErrorCode: "NetworkError" },
    });
    expect(facts).toEqual({ errorCode: "NetworkError", errorName: "PurchasesError" });
    const outcome = classifyOfferings({
      sdkKeyPresent: true,
      raw: { ok: false, reason: "sdk_error", errorCode: facts.errorCode, errorName: facts.errorName },
    });
    expect(outcome.offerings).toBe("failed");
    expect(outcome.errorCode).toBe("NetworkError");
    expect(outcome.errorName).toBe("PurchasesError");
    expect(JSON.stringify(outcome)).not.toContain("sk_");
    expect(JSON.stringify(outcome)).not.toContain("appl_");

    const stripped = classifyOfferings({
      sdkKeyPresent: true,
      raw: { ok: false, reason: "sdk_error", errorCode: "sk_live_not_a_key", errorName: "Error" },
    });
    expect(stripped.offerings).toBe("failed");
    expect(stripped.errorCode).toBe("sdk_error");
    expect(JSON.stringify(stripped)).not.toContain("sk_live");
  });

  it("records not_configured from the SDK guard", () => {
    const outcome = classifyOfferings({
      sdkKeyPresent: true,
      raw: { ok: false, reason: "not_configured" },
    });
    expect(outcome.offerings).toBe("not_configured");
    expect(outcome.errorCode).toBe("not_configured");
  });

  it("treats a positive price or a price string as priced", () => {
    expect(packageHasPrice("", 0)).toBe(false);
    expect(packageHasPrice("  ", null)).toBe(false);
    expect(packageHasPrice("$4.99", 4.99)).toBe(true);
    expect(packageHasPrice("", 4.99)).toBe(true);
  });
});
