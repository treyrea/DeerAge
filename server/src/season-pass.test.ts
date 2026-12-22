import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, test } from "node:test";
import { accessFromSubscriber } from "./entitlement.js";
import {
  PREVIOUS_SEASON_PRODUCT_ID,
  SEASON_PASS_ENDS_AT,
  SEASON_PASS_PRODUCT_ID,
  canonicalSeasonProductId,
  seasonPassAccess,
  seasonPassEndsAtMs,
} from "./season-pass.js";

const BOUGHT = Date.parse("2026-11-28T18:00:00Z");
const END = seasonPassEndsAtMs();

function purchase(at: number | string = BOUGHT) {
  return [{ productId: SEASON_PASS_PRODUCT_ID, purchasedAtMs: typeof at === "number" ? at : Date.parse(at) }];
}

describe("season pass expiry", () => {
  test("the hard end is Jan 31, 2027, 23:59:59 Central (UTC-6)", () => {
    assert.equal(SEASON_PASS_ENDS_AT, "2027-01-31T23:59:59-06:00");
    assert.equal(END, Date.parse("2027-02-01T05:59:59Z"));
  });

  test("a November purchase is active on the purchase day and through the cutoff", () => {
    assert.equal(seasonPassAccess({ nowMs: BOUGHT, purchases: purchase() }).active, true);
    assert.equal(seasonPassAccess({ nowMs: Date.parse("2027-01-15T12:00:00-06:00"), purchases: purchase() }).reason, "active");
    assert.equal(seasonPassAccess({ nowMs: END, purchases: purchase() }).active, true);
  });

  test("one second after the Central cutoff is inactive", () => {
    const after = seasonPassAccess({ nowMs: END + 1000, purchases: purchase() });
    assert.equal(after.active, false);
    assert.equal(after.reason, "after_cutoff");
    assert.equal(seasonPassAccess({ nowMs: Date.parse("2027-02-01T00:00:00-06:00"), purchases: purchase() }).active, false);
  });

  test("timezone edge: 05:59:59Z is still Jan 31 Central, 06:00:00Z is Feb 1", () => {
    assert.equal(seasonPassAccess({ nowMs: Date.parse("2027-02-01T05:59:59Z"), purchases: purchase() }).active, true);
    assert.equal(seasonPassAccess({ nowMs: Date.parse("2027-02-01T06:00:00Z"), purchases: purchase() }).active, false);
    // 23:59:59 Eastern is still 22:59:59 Central, so the pass is active.
    assert.equal(seasonPassAccess({ nowMs: Date.parse("2027-01-31T23:59:59-05:00"), purchases: purchase() }).active, true);
  });

  test("a purchase after the cutoff does not grant access", () => {
    const later = seasonPassAccess({
      nowMs: END + 86_400_000,
      purchases: purchase(END + 1000),
    });
    assert.equal(later.active, false);
    assert.equal(later.reason, "purchase_after_cutoff");
  });

  test("no purchase is not a season pass", () => {
    assert.equal(seasonPassAccess({ nowMs: BOUGHT, purchases: [] }).reason, "no_purchase");
    assert.equal(seasonPassAccess({
      nowMs: BOUGHT,
      purchases: [{ productId: "deerage_monthly", purchasedAtMs: BOUGHT }],
    }).active, false);
  });

  test("the previous product id is read as the 2026 pass", () => {
    assert.equal(canonicalSeasonProductId("deerage_season"), SEASON_PASS_PRODUCT_ID);
    assert.equal(canonicalSeasonProductId(""), SEASON_PASS_PRODUCT_ID);
    assert.equal(canonicalSeasonProductId("custom_season"), "custom_season");
    assert.equal(PREVIOUS_SEASON_PRODUCT_ID, "deerage_season");
  });
});

describe("subscriber snapshot", () => {
  test("a lifetime RevenueCat expiry still ends at the cutoff", () => {
    const during = accessFromSubscriber(subscriber({ expires: null }), BOUGHT);
    assert.equal(during.entitled, true);
    assert.deepEqual(during.entitlementIds, ["deerage_pro"]);
    assert.equal(during.freeUsesRemaining, null);

    const after = accessFromSubscriber(subscriber({ expires: null }), END + 1000);
    assert.equal(after.entitled, false);
    assert.equal(after.freeUsesUsed, 2);
    assert.equal(after.freeUsesRemaining, 1);
  });

  test("a duration that expires before Jan 31 still grants access until the hard end", () => {
    const early = accessFromSubscriber(subscriber({
      expires: "2026-12-28T18:00:00Z",
      nonSubscription: true,
    }), Date.parse("2027-01-20T12:00:00-06:00"));
    assert.equal(early.entitled, true);
    assert.equal(early.freeUsesRemaining, null);
  });

  test("a duration that runs past Jan 31 is cut off", () => {
    const late = accessFromSubscriber(subscriber({
      expires: "2027-06-01T00:00:00Z",
    }), Date.parse("2027-02-02T00:00:00-06:00"));
    assert.equal(late.entitled, false);
  });

  test("the non-subscription purchase alone grants access when the entitlement is missing", () => {
    const access = accessFromSubscriber({
      entitlements: {},
      non_subscriptions: {
        [SEASON_PASS_PRODUCT_ID]: [{ purchase_date: "2026-11-28T18:00:00Z" }],
      },
      subscriber_attributes: {},
    }, Date.parse("2027-01-31T12:00:00-06:00"));
    assert.equal(access.entitled, true);
    assert.equal(access.freeUsesRemaining, null);
  });

  test("a Season Pass buyer stays entitled on Jan 15, 2027, after Annual Pass can go live", () => {
    const access = accessFromSubscriber(subscriber({ expires: null, nonSubscription: true }), Date.parse("2027-01-15T12:00:00-06:00"));
    assert.equal(access.entitled, true);
    assert.deepEqual(access.entitlementIds, ["deerage_pro"]);
    assert.equal(access.freeUsesRemaining, null);
  });

  test("an unexpired Annual Pass is an active deerage_pro subscriber", () => {
    const access = accessFromSubscriber({
      entitlements: {
        deerage_pro: {
          expires_date: "2028-01-01T00:00:00Z",
          product_identifier: "deerage_annual",
          purchase_date: "2027-01-01T00:00:00Z",
        },
      },
    }, Date.parse("2027-06-01T00:00:00Z"));
    assert.equal(access.entitled, true);
    assert.equal(access.freeUsesRemaining, null);
    assert.deepEqual(access.entitlementIds, ["deerage_pro"]);
  });

  test("an expired Annual Pass is not entitled", () => {
    const access = accessFromSubscriber({
      entitlements: {
        deerage_pro: {
          expires_date: "2027-01-01T00:00:00Z",
          product_identifier: "deerage_annual",
          purchase_date: "2026-01-01T00:00:00Z",
        },
      },
    }, Date.parse("2027-01-02T00:00:00Z"));
    assert.equal(access.entitled, false);
  });

  test("Monthly keeps its own expiry after the season cutoff", () => {
    const access = accessFromSubscriber({
      entitlements: {
        deerage_pro: {
          expires_date: "2027-03-01T00:00:00Z",
          product_identifier: "deerage_monthly",
          purchase_date: "2027-02-01T00:00:00Z",
        },
      },
    }, Date.parse("2027-02-15T00:00:00Z"));
    assert.equal(access.entitled, true);
    assert.equal(access.freeUsesRemaining, null);
  });

  test("a refunded season purchase does not grant access", () => {
    const access = accessFromSubscriber({
      entitlements: {},
      non_subscriptions: {
        [SEASON_PASS_PRODUCT_ID]: [{ purchase_date: "2026-11-28T18:00:00Z", refunded_at: "2026-12-01T00:00:00Z" }],
      },
    }, BOUGHT);
    assert.equal(access.entitled, false);
  });
});

function subscriber(input: { expires: string | null; nonSubscription?: boolean }) {
  return {
    entitlements: {
      deerage_pro: {
        expires_date: input.expires,
        product_identifier: SEASON_PASS_PRODUCT_ID,
        purchase_date: "2026-11-28T18:00:00Z",
      },
    },
    non_subscriptions: input.nonSubscription
      ? { [SEASON_PASS_PRODUCT_ID]: [{ purchase_date: "2026-11-28T18:00:00Z" }] }
      : undefined,
    subscriber_attributes: { deerage_free_uses: { value: "2" } },
  };
}

test("the server copy of season-pass matches shared/season-pass.ts", () => {
  const shared = readFileSync(new URL("../../shared/season-pass.ts", import.meta.url), "utf8");
  const copy = readFileSync(new URL("./season-pass.ts", import.meta.url), "utf8");
  assert.equal(copy.endsWith(shared), true);
});
