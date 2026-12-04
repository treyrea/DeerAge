import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { setKvForTests, type Kv } from "./kv.js";
import { resetRateGatesForTests } from "./limits.js";
import { route } from "./http.js";
import { handleAdminMetrics } from "./metrics.js";
import { mergePaywallLog, setPaywallFreeUsesForTests, type PaywallLogRecord, type PaywallReport } from "./paywall-log.js";
import type { Incoming } from "./wire.js";

function memoryKv(): Kv {
  const strings = new Map<string, string>();
  const sets = new Map<string, Set<string>>();
  return {
    async command(args) {
      const [opRaw, keyRaw, value] = args;
      const op = String(opRaw).toUpperCase();
      const key = String(keyRaw ?? "");
      if (op === "GET") return strings.get(key) ?? null;
      if (op === "SET") {
        strings.set(key, String(value ?? ""));
        return "OK";
      }
      if (op === "INCR") {
        const next = (Number(strings.get(key) ?? 0) || 0) + 1;
        strings.set(key, String(next));
        return next;
      }
      if (op === "EXPIRE") return 1;
      if (op === "SADD") {
        const set = sets.get(key) ?? new Set<string>();
        set.add(String(value ?? ""));
        sets.set(key, set);
        return 1;
      }
      if (op === "SMEMBERS") return [...(sets.get(key) ?? new Set<string>())];
      return null;
    },
    async pipeline(commands) {
      const results: unknown[] = [];
      for (const command of commands) results.push(await this.command(command));
      return results;
    },
  };
}

function report(overrides: Partial<PaywallReport> & Pick<PaywallReport, "appUserId" | "outcome" | "reportedAt">): PaywallReport {
  return {
    revenueCatConfigured: true,
    revenueCatKeyPresent: true,
    offeringId: null,
    currentOfferingId: null,
    packagesWithPrice: [],
    packagesMissingPrice: [],
    pricedPlans: [],
    errorCode: null,
    errorName: null,
    appVersion: "1.0.11",
    nativeAppVersion: "1.0.11",
    updateId: null,
    runtimeVersion: "1.0.11",
    channel: "production",
    embeddedLaunch: false,
    platform: "ios",
    reason: "free_limit",
    ...overrides,
  };
}

test("a later offerings result replaces a timeout, and an older timeout does not", () => {
  const opened = report({ appUserId: "$RCAnonymousID:hunterslow", outcome: "opened", reportedAt: 1 });
  const timeout = report({ appUserId: opened.appUserId, outcome: "timeout", reportedAt: 2 });
  const loaded = report({
    appUserId: opened.appUserId,
    outcome: "loaded",
    reportedAt: 3,
    offeringId: "default",
    currentOfferingId: "default",
    packagesWithPrice: ["$rc_monthly", "season"],
    pricedPlans: ["season", "monthly"],
  });
  const first = mergePaywallLog(null, opened, "2026-12-05T00:00:00.000Z", 3);
  const hung = mergePaywallLog(first, timeout, "2026-12-05T00:00:01.000Z", 3);
  const prices = mergePaywallLog(hung, loaded, "2026-12-05T00:00:02.000Z", 3);
  assert.equal(prices.outcome, "loaded");
  assert.deepEqual(prices.outcomesSeen, ["opened", "timeout", "loaded"]);
  assert.deepEqual(prices.pricedPlans, ["season", "monthly"]);
  assert.equal(prices.freeUses, 3);
  const lateTimeout = mergePaywallLog(prices, timeout, "2026-12-05T00:00:03.000Z", null);
  assert.equal(lateTimeout.outcome, "loaded");
  assert.equal(lateTimeout.freeUses, 3);
  assert.equal(lateTimeout.outcomesSeen.includes("timeout"), true);
});

test("paywall logs are queryable by free uses and outcome, and the daily counts omit user ids", async () => {
  setKvForTests(memoryKv());
  resetRateGatesForTests();
  const previous = process.env.ADMIN_TOKEN;
  process.env.ADMIN_TOKEN = "admin-test-token";
  const uses = new Map<string, number>([
    ["local-1733340000000-ab12cd34", 3],
    ["$RCAnonymousID:hunterfail", 3],
    ["$RCAnonymousID:hunterload", 1],
    ["$RCAnonymousID:hunterslow", 3],
  ]);
  setPaywallFreeUsesForTests(async (id) => uses.get(id) ?? null);
  const admin: Incoming["headers"] = { authorization: "Bearer admin-test-token" };
  try {
    const local = await route({
      method: "POST",
      url: "/api/paywall-log",
      headers: {},
      body: {
        appUserId: "local-1733340000000-ab12cd34",
        appUserIdKind: "revenuecat",
        reportedAt: 10,
        outcome: "not_configured",
        revenueCatConfigured: false,
        revenueCatKeyPresent: false,
        platform: "ios",
        reason: "free_limit",
        email: "hunter@example.com",
        idfa: "AAAAAAAA-BBBB-CCCC-DDDD-EEEEEEEEEEEE",
        ip: "203.0.113.8",
      },
    });
    assert.equal(local.status, 200);

    const failed = await route({
      method: "POST",
      url: "/api/paywall-log",
      headers: {},
      body: {
        appUserId: "$RCAnonymousID:hunterfail",
        reportedAt: 20,
        outcome: "failed",
        revenueCatConfigured: true,
        revenueCatKeyPresent: true,
        errorCode: "ConfigurationError",
        errorName: "PurchasesError",
        errorMessage: "invalid key sk_live_SECRET appl_SECRET",
        email: "hunter@example.com",
        offeringId: "default",
        packagesWithPrice: [],
        pricedPlans: [],
        appVersion: "1.0.11",
        nativeAppVersion: "1.0.11",
        updateId: "8b1c0c3e-1111-2222-3333-444444444444",
        runtimeVersion: "1.0.11",
        channel: "production",
        embeddedLaunch: false,
        platform: "ios",
        reason: "free_limit",
      },
    });
    assert.equal(failed.status, 200);

    assert.equal((await route({
      method: "POST",
      url: "/api/paywall-log",
      headers: {},
      body: {
        appUserId: "$RCAnonymousID:hunterload",
        reportedAt: 30,
        outcome: "loaded",
        revenueCatConfigured: true,
        revenueCatKeyPresent: true,
        offeringId: "default",
        currentOfferingId: "default",
        packagesWithPrice: ["$rc_monthly"],
        pricedPlans: ["monthly"],
        appVersion: "1.0.11",
        platform: "ios",
      },
    })).status, 200);

    const slowId = "$RCAnonymousID:hunterslow";
    for (const event of [
      { reportedAt: 1, outcome: "opened" },
      { reportedAt: 2, outcome: "timeout" },
      { reportedAt: 3, outcome: "loaded", packagesWithPrice: ["season", "$rc_monthly"], pricedPlans: ["season", "monthly"], offeringId: "default", currentOfferingId: "default" },
    ]) {
      assert.equal((await route({
        method: "POST",
        url: "/api/paywall-log",
        headers: {},
        body: {
          appUserId: slowId,
          revenueCatConfigured: true,
          revenueCatKeyPresent: true,
          platform: "ios",
          appVersion: "1.0.11",
          updateId: null,
          runtimeVersion: "1.0.11",
          embeddedLaunch: true,
          ...event,
        },
      })).status, 200);
    }
    assert.equal((await route({
      method: "POST",
      url: "/api/paywall-log",
      headers: {},
      body: {
        appUserId: slowId,
        reportedAt: 2,
        outcome: "timeout",
        revenueCatConfigured: true,
        revenueCatKeyPresent: true,
      },
    })).status, 200);

    const denied = await handleAdminMetrics({ method: "GET", url: "/api/admin/metrics?paywall=users", headers: {} });
    assert.equal(denied.status, 401);

    const failedThird = await handleAdminMetrics({
      method: "GET",
      url: "/api/admin/metrics?paywall=users&freeUses=3&outcome=failed",
      headers: admin,
    });
    assert.equal(failedThird.status, 200);
    const failedBody = failedThird.body as {
      users: Array<{ appUserId: string; outcome: string; freeUses: number; errorCode: string | null; appVersion: string | null }>;
      matched: number;
    };
    assert.equal(failedBody.matched, 1);
    assert.equal(failedBody.users[0]?.appUserId, "$RCAnonymousID:hunterfail");
    assert.equal(failedBody.users[0]?.outcome, "failed");
    assert.equal(failedBody.users[0]?.freeUses, 3);
    assert.equal(failedBody.users[0]?.errorCode, "ConfigurationError");
    assert.equal(failedBody.users[0]?.appVersion, "1.0.11");
    const failedJson = JSON.stringify(failedBody);
    assert.equal(failedJson.includes("SECRET"), false);
    assert.equal(failedJson.includes("example.com"), false);
    assert.equal(failedJson.includes("203.0.113.8"), false);
    assert.equal(failedJson.includes("AAAAAAAA"), false);
    assert.equal(failedJson.includes("errorMessage"), false);

    const locals = await handleAdminMetrics({
      method: "GET",
      url: "/api/admin/metrics?paywall=users&kind=local_fallback&revenueCatKey=missing",
      headers: admin,
    });
    const localBody = locals.body as { users: Array<{ appUserId: string; appUserIdKind: string; revenueCatKeyPresent: boolean; outcome: string; outcomesSeen: string[]; freeUses: number }> };
    assert.equal(localBody.users.length, 1);
    assert.equal(localBody.users[0]?.appUserId, "local-1733340000000-ab12cd34");
    assert.equal(localBody.users[0]?.appUserIdKind, "local_fallback");
    assert.equal(localBody.users[0]?.revenueCatKeyPresent, false);
    assert.equal(localBody.users[0]?.outcome, "not_configured");
    assert.equal(localBody.users[0]?.outcomesSeen.includes("opened"), true);
    assert.equal(localBody.users[0]?.freeUses, 3);

    const slow = await handleAdminMetrics({
      method: "GET",
      url: "/api/admin/metrics?paywall=users&freeUses=3&outcome=loaded&saw=timeout",
      headers: admin,
    });
    const slowBody = slow.body as { users: PaywallLogRecord[] };
    assert.equal(slowBody.users.length, 1);
    assert.equal(slowBody.users[0]?.appUserId, slowId);
    assert.equal(slowBody.users[0]?.outcome, "loaded");
    assert.deepEqual(slowBody.users[0]?.pricedPlans, ["season", "monthly"]);
    assert.equal(slowBody.users[0]?.embeddedLaunch, true);
    assert.equal(slowBody.users[0]?.outcomesSeen.includes("timeout"), true);
    assert.equal(slowBody.users[0]?.outcomesSeen.includes("opened"), true);

    const counts = await handleAdminMetrics({
      method: "GET",
      url: "/api/admin/metrics?days=1",
      headers: admin,
    });
    const countBody = counts.body as {
      days: Array<{
        paywall: {
          users: number;
          failed: number;
          loaded: number;
          notConfigured: number;
          localFallback: number;
          keyMissing: number;
          freeUses3: number;
          freeUses3Failed: number;
          freeUses3Loaded: number;
          freeUses3NotConfigured: number;
        };
      }>;
    };
    const paywall = countBody.days[0]?.paywall;
    assert.equal(paywall?.users, 4);
    assert.equal(paywall?.failed, 1);
    assert.equal(paywall?.loaded, 2);
    assert.equal(paywall?.notConfigured, 1);
    assert.equal(paywall?.localFallback, 1);
    assert.equal(paywall?.keyMissing, 1);
    assert.equal(paywall?.freeUses3, 3);
    assert.equal(paywall?.freeUses3Failed, 1);
    assert.equal(paywall?.freeUses3Loaded, 1);
    assert.equal(paywall?.freeUses3NotConfigured, 1);
    const countJson = JSON.stringify(countBody);
    assert.equal(countJson.includes("appUserId"), false);
    assert.equal(countJson.includes("hunterfail"), false);
    assert.equal(countJson.includes("local-1733"), false);
    assert.equal(countJson.includes("example.com"), false);

    const badOutcome = await route({
      method: "POST",
      url: "/api/paywall-log",
      headers: {},
      body: { appUserId: "$RCAnonymousID:hunterfail", outcome: "bought", revenueCatConfigured: true, revenueCatKeyPresent: true },
    });
    assert.equal(badOutcome.status, 400);
    const missingId = await route({ method: "POST", url: "/api/paywall-log", headers: {}, body: { outcome: "opened" } });
    assert.equal(missingId.status, 400);
    const getLog = await route({ method: "GET", url: "/api/paywall-log", headers: {} });
    assert.equal(getLog.status, 405);
  } finally {
    setPaywallFreeUsesForTests(null);
    setKvForTests(null);
    resetRateGatesForTests();
    if (previous == null) delete process.env.ADMIN_TOKEN;
    else process.env.ADMIN_TOKEN = previous;
  }
});

test("the paywall log does not write free-use quota", () => {
  const source = readFileSync(new URL("./paywall-log.ts", import.meta.url), "utf8");
  assert.equal(source.includes("writeFreeUses"), false);
});
