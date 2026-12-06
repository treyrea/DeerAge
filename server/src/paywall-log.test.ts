import assert from "node:assert/strict";
import test from "node:test";
import { setKvForTests, type Kv } from "./kv.js";
import { dayStamp, resetRateGatesForTests } from "./limits.js";
import { handleAdminMetrics } from "./metrics.js";
import { handlePaywallLoad, setPaywallFreeUsesForTests } from "./paywall-log.js";
import type { Incoming } from "./wire.js";

function memoryKv(): Kv {
  const strings = new Map<string, string>();
  const sets = new Map<string, Set<string>>();
  return {
    async command(args) {
      const op = String(args[0] ?? "").toUpperCase();
      const key = String(args[1] ?? "");
      if (op === "GET") return strings.get(key) ?? null;
      if (op === "SET") {
        strings.set(key, String(args[2] ?? ""));
        return "OK";
      }
      if (op === "INCR") {
        const next = (Number(strings.get(key) ?? 0) || 0) + 1;
        strings.set(key, String(next));
        return next;
      }
      if (op === "EXPIRE" || op === "DEL") return 1;
      if (op === "SADD") {
        const set = sets.get(key) ?? new Set<string>();
        for (const member of args.slice(2)) set.add(String(member));
        sets.set(key, set);
        return set.size;
      }
      if (op === "SREM") {
        const set = sets.get(key);
        if (!set) return 0;
        let removed = 0;
        for (const member of args.slice(2)) {
          if (set.delete(String(member))) removed += 1;
        }
        return removed;
      }
      if (op === "SCARD") return sets.get(key)?.size ?? 0;
      if (op === "SMEMBERS") return [...(sets.get(key) ?? [])];
      return null;
    },
    async pipeline(commands) {
      const results: unknown[] = [];
      for (const command of commands) results.push(await this.command(command));
      return results;
    },
  };
}

const RC_ID = "$RCAnonymousID:11111111-2222-3333-4444-555555555555";
const LOCAL_ID = "local-1733000000000-abcd1234";

function post(body: Record<string, unknown>): Incoming {
  return { method: "POST", url: "/api/paywall-load", headers: {}, body };
}

function admin(query: string): Incoming {
  return {
    method: "GET",
    url: `/api/admin/metrics${query}`,
    headers: { authorization: "Bearer admin-test-token" },
  };
}

test("paywall load rows are queryable and the daily counts have no user id", async () => {
  setKvForTests(memoryKv());
  resetRateGatesForTests();
  const previous = process.env.ADMIN_TOKEN;
  process.env.ADMIN_TOKEN = "admin-test-token";
  setPaywallFreeUsesForTests(async (id) => {
    if (id === "unread-user-0001") throw new Error("revenuecat_500");
    if (id === RC_ID || id === LOCAL_ID) return 3;
    return 1;
  });
  try {
    const opened = await handlePaywallLoad(post({
      appUserId: RC_ID,
      phase: "opened",
      sdkKeyPresent: true,
      offerings: "pending",
      hung: false,
      appVersion: "1.0.11",
      nativeAppVersion: "1.0.11",
      nativeBuild: "22",
      updateId: "aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee",
      runtimeVersion: "1.0.11",
      channel: "production",
      embeddedLaunch: false,
      platform: "ios",
      email: "hunter@example.com",
      idfa: "AAAAAAAA-BBBB-CCCC-DDDD-EEEEEEEEEEEE",
    }));
    assert.equal(opened.status, 200);

    const failed = await handlePaywallLoad(post({
      appUserId: RC_ID,
      phase: "offerings",
      sdkKeyPresent: true,
      offerings: "failed",
      hung: false,
      errorCode: "NetworkError",
      errorName: "PurchasesError",
      message: "sk_live_not_a_key",
      appVersion: "1.0.11",
    }));
    assert.equal(failed.status, 200);

    const day = dayStamp();
    const failedQuery = await handleAdminMetrics(admin(`?paywallUsers=1&day=${day}&freeUsesMin=3&offerings=failed`));
    assert.equal(failedQuery.status, 200);
    const failedBody = failedQuery.body as {
      paywallUsers?: Array<Record<string, unknown>>;
      paywall?: { freeUses3OfferingsFailed?: number; opened?: number };
    };
    assert.equal(failedBody.paywallUsers?.length, 1);
    const row = failedBody.paywallUsers?.[0];
    assert.equal(row?.appUserId, RC_ID);
    assert.equal(row?.appUserIdKind, "revenuecat");
    assert.equal(row?.sdkKeyPresent, true);
    assert.equal(row?.offerings, "failed");
    assert.equal(row?.hung, false);
    assert.equal(row?.freeUses, 3);
    assert.equal(row?.errorCode, "NetworkError");
    assert.equal(row?.errorName, "PurchasesError");
    assert.equal(row?.appVersion, "1.0.11");
    assert.equal(row?.updateId, "aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee");
    assert.equal(row?.embeddedLaunch, false);
    assert.equal(row?.platform, "ios");
    assert.deepEqual(row?.seen, ["opened", "failed"]);
    assert.deepEqual(row?.placements, []);
    assert.equal(failedBody.paywall?.freeUses3OfferingsFailed, 1);
    const failedText = JSON.stringify(failedBody);
    assert.equal(failedText.includes("hunter@example.com"), false);
    assert.equal(failedText.includes("AAAAAAAA-BBBB"), false);
    assert.equal(failedText.includes("sk_live"), false);

    const loaded = await handlePaywallLoad(post({
      appUserId: RC_ID,
      phase: "offerings",
      sdkKeyPresent: true,
      offerings: "loaded",
      currentOfferingId: "default",
      presentedOfferingId: "default",
      packages: [
        { id: "season", plan: "season", storeProduct: true, priced: true, priceString: "$19.99", productId: "deerage_season_2026" },
        { id: "$rc_monthly", plan: "monthly", storeProduct: true, priced: false },
        { id: "pack", plan: "pack", storeProduct: true, priced: true, priceString: "$2.99", productId: "deerage_scans_10" },
        { id: "lifetime", plan: "lifetime", storeProduct: true, priced: true },
        { id: "appl_not_a_key", plan: "other", storeProduct: true, priced: true },
      ],
    }));
    assert.equal(loaded.status, 200);

    const stillFailed = await handleAdminMetrics(admin(`?paywallUsers=1&day=${day}&freeUsesMin=3&offerings=failed`));
    const stillBody = stillFailed.body as { paywallUsers?: unknown[] };
    assert.equal(stillBody.paywallUsers?.length, 0);

    const sawFailure = await handleAdminMetrics(admin(`?paywallUsers=1&day=${day}&freeUsesMin=3&seen=failed`));
    const sawBody = sawFailure.body as { paywallUsers?: Array<Record<string, unknown>>; paywall?: { freeUses3OfferingsLoaded?: number; freeUses3OfferingsFailed?: number } };
    assert.equal(sawBody.paywallUsers?.length, 1);
    assert.equal(sawBody.paywallUsers?.[0]?.offerings, "loaded");
    assert.deepEqual(sawBody.paywallUsers?.[0]?.packages, [
      { id: "season", plan: "season", storeProduct: true, priced: true },
      { id: "$rc_monthly", plan: "monthly", storeProduct: true, priced: false },
      { id: "pack", plan: "pack", storeProduct: true, priced: true },
      { id: "lifetime", plan: "other", storeProduct: true, priced: true },
    ]);
    assert.deepEqual(sawBody.paywallUsers?.[0]?.seen, ["opened", "failed", "loaded"]);
    assert.equal(sawBody.paywall?.freeUses3OfferingsLoaded, 1);
    assert.equal(sawBody.paywall?.freeUses3OfferingsFailed, 0);
    assert.equal(JSON.stringify(sawBody).includes("$19.99"), false);
    assert.equal(JSON.stringify(sawBody).includes("deerage_season_2026"), false);
    assert.equal(JSON.stringify(sawBody).includes("appl_"), false);

    const reopened = await handlePaywallLoad(post({
      appUserId: RC_ID,
      phase: "opened",
      sdkKeyPresent: true,
      offerings: "pending",
      hung: false,
    }));
    assert.equal(reopened.status, 200);
    const afterReopen = await handleAdminMetrics(admin(`?paywallUsers=1&day=${day}&offerings=loaded`));
    const reopenBody = afterReopen.body as { paywallUsers?: Array<{ offerings?: string; opens?: number }> };
    assert.equal(reopenBody.paywallUsers?.[0]?.offerings, "loaded");
    assert.equal(reopenBody.paywallUsers?.[0]?.opens, 2);

    const localOpen = await handlePaywallLoad(post({
      appUserId: LOCAL_ID,
      phase: "opened",
      sdkKeyPresent: false,
      offerings: "not_configured",
      appUserIdKind: "revenuecat",
      errorCode: "not_configured",
    }));
    assert.equal(localOpen.status, 200);
    const localQuery = await handleAdminMetrics(admin(`?paywallUsers=1&day=${day}&freeUsesMin=3&offerings=not_configured`));
    const localBody = localQuery.body as {
      paywallUsers?: Array<Record<string, unknown>>;
      paywall?: { localFallback?: number; sdkKeyMissing?: number; freeUses3NotConfigured?: number; freeUses3SdkKeyMissing?: number };
    };
    assert.equal(localBody.paywallUsers?.length, 1);
    assert.equal(localBody.paywallUsers?.[0]?.appUserId, LOCAL_ID);
    assert.equal(localBody.paywallUsers?.[0]?.appUserIdKind, "local_fallback");
    assert.equal(localBody.paywallUsers?.[0]?.sdkKeyPresent, false);
    assert.equal(localBody.paywallUsers?.[0]?.freeUses, 3);
    assert.equal(localBody.paywall?.localFallback, 1);
    assert.equal(localBody.paywall?.sdkKeyMissing, 1);
    assert.equal(localBody.paywall?.freeUses3NotConfigured, 1);
    assert.equal(localBody.paywall?.freeUses3SdkKeyMissing, 1);

    const hung = await handlePaywallLoad(post({
      appUserId: "hung-user-000001",
      phase: "opened",
      sdkKeyPresent: true,
      offerings: "pending",
    }));
    assert.equal(hung.status, 200);
    const hungLater = await handlePaywallLoad(post({
      appUserId: "hung-user-000001",
      phase: "offerings",
      sdkKeyPresent: true,
      offerings: "pending",
      hung: true,
      errorCode: "sk_live_not_a_key",
    }));
    assert.equal(hungLater.status, 200);
    const hungQuery = await handleAdminMetrics(admin(`?paywallUsers=1&day=${day}&offerings=pending`));
    const hungBody = hungQuery.body as { paywallUsers?: Array<Record<string, unknown>>; paywall?: { offeringsPending?: number } };
    assert.equal(hungBody.paywallUsers?.length, 1);
    assert.equal(hungBody.paywallUsers?.[0]?.hung, true);
    assert.equal(hungBody.paywallUsers?.[0]?.errorCode, "");
    assert.equal(hungBody.paywallUsers?.[0]?.freeUses, 1);
    assert.equal(hungBody.paywall?.offeringsPending, 1);

    const unread = await handlePaywallLoad(post({
      appUserId: "unread-user-0001",
      phase: "opened",
      sdkKeyPresent: true,
      offerings: "pending",
    }));
    assert.equal(unread.status, 200);
    const unreadQuery = await handleAdminMetrics(admin(`?paywallUsers=1&day=${day}&offerings=unreported`));
    const unreadBody = unreadQuery.body as { paywallUsers?: Array<Record<string, unknown>> };
    assert.equal(unreadBody.paywallUsers?.some((user) => user.appUserId === "unread-user-0001" && user.freeUses == null), true);

    const firstOpen = await handlePaywallLoad(post({
      appUserId: RC_ID,
      phase: "opened",
      sdkKeyPresent: true,
      offerings: "pending",
      placement: "first_result",
    }));
    assert.equal(firstOpen.status, 200);
    const quotaOpen = await handlePaywallLoad(post({
      appUserId: LOCAL_ID,
      phase: "opened",
      sdkKeyPresent: false,
      offerings: "not_configured",
      placement: "quota",
    }));
    assert.equal(quotaOpen.status, 200);
    const both = await handlePaywallLoad(post({
      appUserId: RC_ID,
      phase: "offerings",
      sdkKeyPresent: true,
      offerings: "loaded",
      placement: "quota",
      currentOfferingId: "default",
      presentedOfferingId: "default",
      packages: [{ id: "season", plan: "season", storeProduct: true, priced: true }],
    }));
    assert.equal(both.status, 200);
    const ignored = await handlePaywallLoad(post({
      appUserId: "unread-user-0001",
      phase: "opened",
      sdkKeyPresent: true,
      offerings: "pending",
      placement: "social",
    }));
    assert.equal(ignored.status, 200);

    const placed = await handleAdminMetrics(admin(`?paywallUsers=1&day=${day}&placement=first_result`));
    const placedBody = placed.body as { paywallUsers?: Array<Record<string, unknown>>; paywall?: { firstResult?: number; quota?: number; opened?: number } };
    assert.equal(placed.status, 200);
    assert.equal(placedBody.paywallUsers?.length, 1);
    assert.equal(placedBody.paywallUsers?.[0]?.appUserId, RC_ID);
    assert.deepEqual(placedBody.paywallUsers?.[0]?.placements, ["first_result", "quota"]);
    assert.equal(placedBody.paywall?.firstResult, 1);
    assert.equal(placedBody.paywall?.quota, 2);
    assert.equal(placedBody.paywall?.opened, 4);
    const quotaOnly = await handleAdminMetrics(admin(`?paywallUsers=1&day=${day}&placement=quota`));
    const quotaBody = quotaOnly.body as { paywallUsers?: Array<Record<string, unknown>> };
    assert.equal(quotaBody.paywallUsers?.length, 2);
    const unreadPlaced = await handleAdminMetrics(admin(`?paywallUsers=1&day=${day}&offerings=unreported`));
    const unreadPlacedBody = unreadPlaced.body as { paywallUsers?: Array<Record<string, unknown>> };
    const unreadRow = unreadPlacedBody.paywallUsers?.find((user) => user.appUserId === "unread-user-0001");
    assert.deepEqual(unreadRow?.placements, []);
    const badFilter = await handleAdminMetrics(admin(`?paywallUsers=1&day=${day}&placement=social`));
    assert.equal(badFilter.status, 400);

    const kept = await handlePaywallLoad(post({
      appUserId: RC_ID,
      phase: "keep_free",
      sdkKeyPresent: true,
      offerings: "pending",
      placement: "first_result",
    }));
    assert.equal(kept.status, 200);
    const keptQuery = await handleAdminMetrics(admin(`?paywallUsers=1&day=${day}&placement=first_result`));
    const keptBody = keptQuery.body as {
      paywallUsers?: Array<Record<string, unknown>>;
      paywall?: { keepFree?: number; opened?: number };
    };
    assert.equal(keptBody.paywallUsers?.[0]?.keepFree, true);
    assert.equal(keptBody.paywallUsers?.[0]?.offerings, "loaded");
    assert.equal(keptBody.paywallUsers?.[0]?.opens, 3);
    assert.equal(keptBody.paywall?.keepFree, 1);
    assert.equal(keptBody.paywall?.opened, 4);

    const totals = await handleAdminMetrics(admin("?days=1"));
    assert.equal(totals.status, 200);
    const totalsText = JSON.stringify(totals.body);
    assert.equal(totalsText.includes(RC_ID), false);
    assert.equal(totalsText.includes(LOCAL_ID), false);
    assert.equal(totalsText.includes("hunter@example.com"), false);
    const totalsBody = totals.body as { days?: Array<{ paywall?: { opened?: number; freeUses3OfferingsLoaded?: number } }> };
    assert.equal(totalsBody.days?.[0]?.paywall?.opened, 4);
    assert.equal(totalsBody.days?.[0]?.paywall?.freeUses3OfferingsLoaded, 1);

    const denied = await handleAdminMetrics({ method: "GET", url: "/api/admin/metrics?paywallUsers=1", headers: {} });
    assert.equal(denied.status, 401);
    const bad = await handlePaywallLoad(post({ appUserId: RC_ID, phase: "opened", sdkKeyPresent: true, offerings: "nope" }));
    assert.equal(bad.status, 400);
    const wrongMethod = await handlePaywallLoad({ method: "GET", url: "/api/paywall-load", headers: {} });
    assert.equal(wrongMethod.status, 405);
  } finally {
    setPaywallFreeUsesForTests(null);
    setKvForTests(null);
    resetRateGatesForTests();
    if (previous == null) delete process.env.ADMIN_TOKEN;
    else process.env.ADMIN_TOKEN = previous;
  }
});
