import { resolveCustomerAccess } from "./season-access";
import { SEASON_PASS_ENDS_AT, SEASON_PASS_PRODUCT_ID, seasonPassAccess } from "../../../shared/season-pass";

const BOUGHT = "2026-11-28T18:00:00Z";
const END = Date.parse(SEASON_PASS_ENDS_AT);

describe("season pass expiry", () => {
  const purchases = [{ productId: SEASON_PASS_PRODUCT_ID, purchasedAtMs: Date.parse(BOUGHT) }];

  it("is active at the Central cutoff and inactive one second later", () => {
    expect(seasonPassAccess({ nowMs: END, purchases }).active).toBe(true);
    expect(seasonPassAccess({ nowMs: END + 1000, purchases }).reason).toBe("after_cutoff");
  });

  it("treats 05:59:59Z as still Jan 31 Central and 06:00:00Z as Feb 1", () => {
    expect(seasonPassAccess({ nowMs: Date.parse("2027-02-01T05:59:59Z"), purchases }).active).toBe(true);
    expect(seasonPassAccess({ nowMs: Date.parse("2027-02-01T06:00:00Z"), purchases }).active).toBe(false);
    expect(seasonPassAccess({ nowMs: Date.parse("2027-01-31T23:59:59-05:00"), purchases }).active).toBe(true);
  });
});

describe("customer access", () => {
  it("treats a null entitlement expiry as subscribed only until the cutoff", () => {
    const info = {
      entitlements: {
        active: {
          deerage_pro: {
            productIdentifier: SEASON_PASS_PRODUCT_ID,
            expirationDate: null,
            latestPurchaseDate: BOUGHT,
          },
        },
      },
    };
    const during = resolveCustomerAccess(info, Date.parse("2027-01-31T12:00:00-06:00"));
    expect(during.entitled).toBe(true);
    expect(during.seasonPass).toBe(true);
    expect(during.planProductId).toBe(SEASON_PASS_PRODUCT_ID);
    expect(during.entitlementIds).toContain("deerage_pro");

    const after = resolveCustomerAccess(info, END + 1000);
    expect(after.entitled).toBe(false);
    expect(after.seasonPass).toBe(false);
  });

  it("grants access from the product purchase date when the transaction list is empty", () => {
    const access = resolveCustomerAccess({
      entitlements: { active: {} },
      allPurchaseDates: { [SEASON_PASS_PRODUCT_ID]: BOUGHT },
    }, Date.parse("2026-12-15T00:00:00-06:00"));
    expect(access.seasonPass).toBe(true);
    expect(access.entitled).toBe(true);
  });

  it("grants access from the non-subscription transaction when RevenueCat did not activate the entitlement", () => {
    const access = resolveCustomerAccess({
      entitlements: { active: {} },
      nonSubscriptionTransactions: [{ productIdentifier: SEASON_PASS_PRODUCT_ID, purchaseDate: BOUGHT }],
    }, Date.parse("2026-12-01T00:00:00-06:00"));
    expect(access.entitled).toBe(true);
    expect(access.entitlementIds).toEqual(["deerage_pro"]);
  });

  it("keeps Monthly after the season cutoff", () => {
    const access = resolveCustomerAccess({
      entitlements: {
        active: {
          deerage_pro: {
            productIdentifier: "deerage_monthly",
            expirationDate: "2027-03-01T00:00:00Z",
          },
        },
      },
      activeSubscriptions: ["deerage_monthly"],
    }, Date.parse("2027-02-15T00:00:00Z"));
    expect(access.entitled).toBe(true);
    expect(access.seasonPass).toBe(false);
    expect(access.planProductId).toBe("deerage_monthly");
  });

  it("keeps a Season Pass buyer entitled after the paywall would switch to Annual Pass", () => {
    const access = resolveCustomerAccess({
      entitlements: {
        active: {
          deerage_pro: {
            productIdentifier: SEASON_PASS_PRODUCT_ID,
            expirationDate: null,
            latestPurchaseDate: BOUGHT,
          },
        },
      },
      nonSubscriptionTransactions: [{ productIdentifier: SEASON_PASS_PRODUCT_ID, purchaseDate: BOUGHT }],
    }, Date.parse("2027-01-15T12:00:00-06:00"));
    expect(access.entitled).toBe(true);
    expect(access.seasonPass).toBe(true);
    expect(access.planProductId).toBe(SEASON_PASS_PRODUCT_ID);
    expect(access.entitlementIds).toContain("deerage_pro");
  });

  it("treats an unexpired Annual Pass as an active deerage_pro subscriber", () => {
    const access = resolveCustomerAccess({
      entitlements: {
        active: {
          deerage_pro: {
            productIdentifier: "deerage_annual",
            expirationDate: "2028-01-01T00:00:00Z",
            latestPurchaseDate: "2027-01-01T00:00:00Z",
          },
        },
      },
      activeSubscriptions: ["deerage_annual"],
    }, Date.parse("2027-06-01T00:00:00Z"));
    expect(access.entitled).toBe(true);
    expect(access.seasonPass).toBe(false);
    expect(access.planProductId).toBe("deerage_annual");
    expect(access.entitlementIds).toContain("deerage_pro");
    expect(access.productIds).toContain("deerage_annual");
  });

  it("does not treat an expired Annual Pass as entitled", () => {
    const access = resolveCustomerAccess({
      entitlements: {
        active: {
          deerage_pro: {
            productIdentifier: "deerage_annual",
            expirationDate: "2027-01-01T00:00:00Z",
          },
        },
      },
      activeSubscriptions: ["deerage_annual"],
    }, Date.parse("2027-01-02T00:00:00Z"));
    expect(access.entitled).toBe(false);
  });

  it("does not let a lifetime season entitlement outlive the cutoff beside an expired monthly", () => {
    const access = resolveCustomerAccess({
      entitlements: {
        active: {
          deerage_pro: {
            productIdentifier: SEASON_PASS_PRODUCT_ID,
            expirationDate: null,
            latestPurchaseDate: BOUGHT,
          },
        },
      },
    }, Date.parse("2027-02-01T06:00:00Z"));
    expect(access.entitled).toBe(false);
  });
});
