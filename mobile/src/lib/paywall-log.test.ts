import {
  PAYWALL_OFFERINGS_TIMEOUT_MS,
  classifyAppUserId,
  classifyPaywallSnapshot,
  offeringsErrorFacts,
  offeringsFactsFromResult,
  paywallToken,
} from "./paywall-log";

const SEASON = "deerage_season_2026";
const MONTHLY = "deerage_monthly";

function resolved(offerings: Parameters<typeof classifyPaywallSnapshot>[0]["offerings"]) {
  return classifyPaywallSnapshot({
    phase: "resolved",
    appUserId: "$RCAnonymousID:hunter",
    revenueCatKeyPresent: true,
    revenueCatConfigured: true,
    offerings,
    seasonProductId: SEASON,
    monthlyProductId: MONTHLY,
  });
}

describe("paywall price outcome", () => {
  it("keeps the offerings wait at 12 seconds", () => {
    expect(PAYWALL_OFFERINGS_TIMEOUT_MS).toBe(12_000);
  });

  it("tells a RevenueCat id from the local fallback and from no id", () => {
    expect(classifyAppUserId("$RCAnonymousID:hunter")).toBe("revenuecat");
    expect(classifyAppUserId("local-1733340000000-ab12cd34")).toBe("local_fallback");
    expect(classifyAppUserId("  ")).toBe("missing");
  });

  it("records that the screen opened before offerings return", () => {
    const opened = classifyPaywallSnapshot({
      phase: "opened",
      appUserId: "local-1733340000000-ab12cd34",
      revenueCatKeyPresent: false,
      revenueCatConfigured: false,
    });
    expect(opened.outcome).toBe("opened");
    expect(opened.appUserIdKind).toBe("local_fallback");
    expect(opened.revenueCatKeyPresent).toBe(false);
    expect(opened.revenueCatConfigured).toBe(false);
    expect(opened.packagesWithPrice).toEqual([]);
  });

  it("records a missing key as not configured, including when the wait expires", () => {
    const resolvedMissing = classifyPaywallSnapshot({
      phase: "resolved",
      appUserId: "local-1733340000000-ab12cd34",
      revenueCatKeyPresent: false,
      revenueCatConfigured: false,
      offerings: {
        ok: false,
        reason: "not_configured",
        errorCode: null,
        errorName: null,
        currentOfferingId: null,
        offeringId: null,
        packages: [],
      },
    });
    const timedOut = classifyPaywallSnapshot({
      phase: "timeout",
      appUserId: "local-1733340000000-ab12cd34",
      revenueCatKeyPresent: false,
      revenueCatConfigured: false,
    });
    expect(resolvedMissing.outcome).toBe("not_configured");
    expect(timedOut.outcome).toBe("not_configured");
    expect(timedOut.appUserIdKind).toBe("local_fallback");
  });

  it("records a hung getOfferings separately from a thrown error", () => {
    const hung = classifyPaywallSnapshot({
      phase: "timeout",
      appUserId: "$RCAnonymousID:hunter",
      revenueCatKeyPresent: true,
      revenueCatConfigured: true,
    });
    const failed = resolved({
      ok: false,
      reason: "sdk_error",
      errorCode: "ConfigurationError",
      errorName: "PurchasesError",
      currentOfferingId: null,
      offeringId: null,
      packages: [],
    });
    expect(hung.outcome).toBe("timeout");
    expect(failed.outcome).toBe("failed");
    expect(failed.errorCode).toBe("ConfigurationError");
    expect(failed.errorName).toBe("PurchasesError");
  });

  it("keeps an error code and drops the message, the key, and an email", () => {
    const facts = offeringsErrorFacts({
      name: "PurchasesError",
      code: 10,
      message: "invalid api key sk_live_SECRET appl_PUBLIC hunter@example.com",
      userInfo: { readableErrorCode: "ConfigurationError", message: "sk_live_SECRET" },
    });
    expect(facts).toEqual({ errorCode: "ConfigurationError", errorName: "PurchasesError" });
    expect(JSON.stringify(facts)).not.toContain("SECRET");
    expect(JSON.stringify(facts)).not.toContain("appl_");
    expect(JSON.stringify(facts)).not.toContain("example.com");
    expect(paywallToken("sk_live_SECRET")).toBeNull();
    expect(paywallToken("appl_PUBLIC")).toBeNull();
    expect(paywallToken("goog_PUBLIC")).toBeNull();
  });

  it("records a successful offering with no current offering as empty", () => {
    const facts = offeringsFactsFromResult({ ok: true, data: { current: null, all: {} } }, "default");
    const classified = resolved(facts);
    expect(classified.outcome).toBe("empty");
    expect(classified.currentOfferingId).toBeNull();
    expect(classified.packagesWithPrice).toEqual([]);
  });

  it("records which packages had a store price and which plan ids those were", () => {
    const facts = offeringsFactsFromResult({
      ok: true,
      data: {
        current: { identifier: "default" },
        all: {
          default: {
            identifier: "default",
            availablePackages: [
              { identifier: "$rc_season", product: { identifier: SEASON, priceString: "  ", price: 0 } },
              { identifier: "$rc_monthly", product: { identifier: MONTHLY, priceString: "$12.99", price: 12.99 } },
            ],
          },
        },
      },
    }, "default");
    const classified = resolved(facts);
    expect(classified.outcome).toBe("loaded");
    expect(classified.offeringId).toBe("default");
    expect(classified.currentOfferingId).toBe("default");
    expect(classified.packagesWithPrice).toEqual(["$rc_monthly"]);
    expect(classified.packagesMissingPrice).toEqual(["$rc_season"]);
    expect(classified.pricedPlans).toEqual(["monthly"]);
    const encoded = JSON.stringify(classified);
    expect(encoded).not.toContain("$12.99");
    expect(encoded).not.toContain("12.99");
    expect(encoded).not.toContain(SEASON);
    expect(encoded).not.toContain(MONTHLY);
  });

  it("records season and monthly when both store products have a price", () => {
    const classified = resolved({
      ok: true,
      reason: null,
      errorCode: null,
      errorName: null,
      currentOfferingId: "default",
      offeringId: "default",
      packages: [
        { packageId: "monthly", productId: MONTHLY, priceString: "$12.99", price: 12.99 },
        { packageId: "season", productId: SEASON, priceString: "$24.99", price: 24.99 },
      ],
    });
    expect(classified.outcome).toBe("loaded");
    expect(classified.pricedPlans).toEqual(["season", "monthly"]);
    expect(classified.packagesWithPrice).toEqual(["monthly", "season"]);
  });

  it("records an offering whose packages have no store price as empty", () => {
    const classified = resolved({
      ok: true,
      reason: null,
      errorCode: null,
      errorName: null,
      currentOfferingId: "default",
      offeringId: "default",
      packages: [
        { packageId: "season", productId: SEASON, priceString: " ", price: 0 },
        { packageId: "monthly", productId: MONTHLY, priceString: "", price: null },
      ],
    });
    expect(classified.outcome).toBe("empty");
    expect(classified.packagesMissingPrice).toEqual(["season", "monthly"]);
    expect(classified.pricedPlans).toEqual([]);
    expect(classified.packagesWithPrice).toEqual([]);
  });

  it("does not treat a web or unconfigured SDK result as a failed load", () => {
    const web = resolved({
      ok: false,
      reason: "web_not_supported",
      errorCode: null,
      errorName: null,
      currentOfferingId: null,
      offeringId: null,
      packages: [],
    });
    const missing = resolved({
      ok: false,
      reason: "not_configured",
      errorCode: null,
      errorName: null,
      currentOfferingId: null,
      offeringId: null,
      packages: [],
    });
    expect(web.outcome).toBe("not_configured");
    expect(missing.outcome).toBe("not_configured");
  });
});
