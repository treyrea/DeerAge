import assert from "node:assert/strict";
import test from "node:test";
import { setKvForTests, type Kv } from "./kv.js";
import { dayStamp, resetRateGatesForTests } from "./limits.js";
import { route } from "./http.js";
import { handleAdminMetrics } from "./metrics.js";
import { bucketDay, handleOfflineLog } from "./offline-log.js";
import type { Incoming } from "./wire.js";

function memoryKv(log: (string | number)[][]): Kv {
  const strings = new Map<string, string>();
  const sets = new Map<string, Set<string>>();
  return {
    async command(args) {
      log.push(args);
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

const HUNTER = "$RCAnonymousID:11111111-2222-3333-4444-555555555555";
const OTHER = "local-1733000000000-abcd1234";

function post(body: Record<string, unknown>): Incoming {
  return { method: "POST", url: "/api/offline-log", headers: {}, body };
}

function admin(query: string): Incoming {
  return {
    method: "GET",
    url: `/api/admin/metrics${query}`,
    headers: { authorization: "Bearer admin-test-token" },
  };
}

function miss(id: string, kind: string, extra: Record<string, unknown> = {}) {
  return {
    id,
    at: new Date().toISOString(),
    kind,
    reason: kind === "guide_open" ? "open" : kind === "guide_session" ? "session" : "network",
    access: "free",
    appVersion: "1.0.13",
    updateId: "aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee",
    runtimeVersion: "1.0.13",
    platform: "ios",
    ...extra,
  };
}

test("bucketDay keeps a recent client time and ignores a stale one", () => {
  const now = new Date("2026-12-12T18:00:00.000Z");
  assert.equal(bucketDay("2026-12-12T15:00:00.000Z", now), dayStamp(new Date("2026-12-12T15:00:00.000Z")));
  assert.equal(bucketDay("not-a-date", now), dayStamp(now));
  assert.equal(bucketDay(new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000).toISOString(), now), dayStamp(now));
  assert.equal(bucketDay(new Date(now.getTime() + 10 * 24 * 60 * 60 * 1000).toISOString(), now), dayStamp(now));
});

test("offline log counts misses and guide use, and drops secrets", async () => {
  const commands: (string | number)[][] = [];
  setKvForTests(memoryKv(commands));
  resetRateGatesForTests();
  const previous = process.env.ADMIN_TOKEN;
  process.env.ADMIN_TOKEN = "admin-test-token";
  try {
    const stale = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();
    const first = await route(post({
      appUserId: HUNTER,
      email: "hunter@example.com",
      events: [
        miss("scan0001", "scan", { access: "entitled", appVersion: "sk_live_secret", message: "Network request failed" }),
        miss("scan0001", "scan", { access: "entitled" }),
        miss("scan0002", "scan", { reason: "timeout", access: "exhausted", at: stale }),
        miss("score001", "score", { reason: "timeout", access: "free" }),
        { id: "badkind1", kind: "social", reason: "network" },
        { id: "short", kind: "scan", reason: "network" },
        miss("guide001", "guide_open"),
        miss("guide002", "guide_session", { traits: 4, ageClass: "3.5–4.5", note: "LET WALK" }),
      ],
    }));
    assert.equal(first.status, 200);
    const firstBody = first.body as { accepted?: string[]; dropped?: string[] };
    assert.deepEqual(firstBody.accepted?.slice().sort(), ["guide001", "guide002", "scan0001", "scan0002", "score001"]);
    assert.deepEqual(firstBody.dropped, ["badkind1"]);
    assert.equal(commands.some((command) => command[0] === "EXPIRE" && command[2] === 100 * 24 * 60 * 60), true);

    await route(post({
      appUserId: OTHER,
      events: [miss("guide101", "guide_open"), miss("pay00001", "paywall", { reason: "timeout", access: "free" })],
    }));
    await route(post({
      appUserId: HUNTER,
      events: [miss("buy00001", "purchase", { reason: "network", access: "exhausted" })],
    }));

    const totals = await handleAdminMetrics(admin("?days=1"));
    assert.equal(totals.status, 200);
    const totalsText = JSON.stringify(totals.body);
    assert.equal(totalsText.includes(HUNTER), false);
    assert.equal(totalsText.includes("hunter@example.com"), false);
    assert.equal(totalsText.includes("sk_live"), false);
    const day = (totals.body as { days?: Array<{ offline?: Record<string, number> }> }).days?.[0]?.offline;
    assert.equal(day?.scan, 2);
    assert.equal(day?.scanUsers, 1);
    assert.equal(day?.score, 1);
    assert.equal(day?.scoreUsers, 1);
    assert.equal(day?.paywall, 1);
    assert.equal(day?.paywallUsers, 1);
    assert.equal(day?.purchase, 1);
    assert.equal(day?.purchaseUsers, 1);
    assert.equal(day?.guideOpens, 2);
    assert.equal(day?.guideUsers, 2);
    assert.equal(day?.guideSessions, 1);
    assert.equal(day?.guideTraitUsers, 1);
    assert.equal(day?.guideAgeUsers, 1);

    const rows = await handleAdminMetrics(admin("?offlineUsers=1"));
    const body = rows.body as { offlineUsers?: Array<Record<string, unknown>>; offline?: { scan?: number } };
    assert.equal(body.offline?.scan, 2);
    assert.equal(body.offlineUsers?.length, 2);
    const hunter = body.offlineUsers?.find((row) => row.appUserId === HUNTER);
    assert.equal(hunter?.scan, 2);
    assert.equal(hunter?.score, 1);
    assert.equal(hunter?.purchase, 1);
    assert.equal(hunter?.guideOpens, 1);
    assert.equal(hunter?.guideTraits, 4);
    assert.equal(hunter?.guideAges, 1);
    assert.equal(hunter?.ageClass, "3.5-4.5");
    assert.deepEqual(hunter?.access, { scan: "exhausted", score: "free", paywall: "", purchase: "exhausted" });
    assert.equal(hunter?.appVersion, "1.0.13");
    assert.equal(hunter?.updateId, "aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee");
    assert.equal("seen" in (hunter ?? {}), false);
    assert.equal(JSON.stringify(hunter).includes("hunter@example.com"), false);
    assert.equal(JSON.stringify(hunter).includes("LET WALK"), false);
    assert.equal(JSON.stringify(hunter).includes("sk_live"), false);

    const scans = await handleAdminMetrics(admin("?offlineUsers=1&kind=scan"));
    const scanBody = scans.body as { offlineUsers?: Array<{ appUserId?: string }> };
    assert.deepEqual(scanBody.offlineUsers?.map((row) => row.appUserId), [HUNTER]);

    const guides = await handleAdminMetrics(admin("?offlineUsers=1&kind=guide"));
    const guideBody = guides.body as { offlineUsers?: Array<{ appUserId?: string }> };
    assert.equal(guideBody.offlineUsers?.length, 2);

    const again = await route(post({ appUserId: HUNTER, events: [miss("scan0002", "scan")] }));
    assert.equal((again.body as { accepted?: string[] }).accepted?.[0], "scan0002");
    const after = await handleAdminMetrics(admin("?days=1"));
    const afterDay = (after.body as { days?: Array<{ offline?: { scan?: number; scanUsers?: number } }> }).days?.[0]?.offline;
    assert.equal(afterDay?.scan, 2);
    assert.equal(afterDay?.scanUsers, 1);
  } finally {
    setKvForTests(null);
    resetRateGatesForTests();
    if (previous == null) delete process.env.ADMIN_TOKEN;
    else process.env.ADMIN_TOKEN = previous;
  }
});

test("a missed write and a bad body return an error and do not throw", async () => {
  let pipelines = 0;
  setKvForTests({
    async command() {
      throw new Error("down");
    },
    async pipeline() {
      pipelines += 1;
      if (pipelines === 1) return [1, 1];
      throw new Error("down");
    },
  });
  resetRateGatesForTests();
  try {
    const down = await handleOfflineLog(post({ appUserId: HUNTER, events: [miss("scan0009", "scan")] }));
    assert.equal(down.status, 502);
    const wrong = await handleOfflineLog({ method: "GET", url: "/api/offline-log", headers: {} });
    assert.equal(wrong.status, 405);
    const badUser = await handleOfflineLog(post({ appUserId: "nope", events: [] }));
    assert.equal(badUser.status, 400);
    const badEvents = await handleOfflineLog(post({ appUserId: HUNTER, events: "nope" }));
    assert.equal(badEvents.status, 400);
  } finally {
    setKvForTests(null);
    resetRateGatesForTests();
  }
});

test("the offline log rate limit keeps the queue retryable", async () => {
  setKvForTests(memoryKv([]));
  resetRateGatesForTests();
  const previous = process.env.OFFLINE_LOG_RATE_LIMIT_PER_MINUTE;
  process.env.OFFLINE_LOG_RATE_LIMIT_PER_MINUTE = "1";
  const adminToken = process.env.ADMIN_TOKEN;
  process.env.ADMIN_TOKEN = "admin-test-token";
  try {
    const first = await handleOfflineLog(post({ appUserId: HUNTER, events: [miss("scan0011", "scan")] }));
    assert.equal(first.status, 200);
    const second = await handleOfflineLog(post({ appUserId: HUNTER, events: [miss("scan0012", "scan")] }));
    assert.equal(second.status, 429);
    const totals = await handleAdminMetrics(admin("?days=1"));
    const day = (totals.body as { days?: Array<{ offline?: { scan?: number } }> }).days?.[0]?.offline;
    assert.equal(day?.scan, 1);
    const badKind = await handleAdminMetrics(admin("?offlineUsers=1&kind=social"));
    assert.equal(badKind.status, 400);
    const denied = await handleAdminMetrics({ method: "GET", url: "/api/admin/metrics?offlineUsers=1", headers: {} });
    assert.equal(denied.status, 401);
  } finally {
    setKvForTests(null);
    resetRateGatesForTests();
    if (previous == null) delete process.env.OFFLINE_LOG_RATE_LIMIT_PER_MINUTE;
    else process.env.OFFLINE_LOG_RATE_LIMIT_PER_MINUTE = previous;
    if (adminToken == null) delete process.env.ADMIN_TOKEN;
    else process.env.ADMIN_TOKEN = adminToken;
  }
});
