import assert from "node:assert/strict";
import test from "node:test";
import { setKvForTests, type Kv } from "./kv.js";
import { resetRateGatesForTests } from "./limits.js";
import { handleAdminMetrics, readScanMetrics, recordScanMetric } from "./metrics.js";
import type { Incoming } from "./wire.js";

function memoryKv(): Kv {
  const strings = new Map<string, string>();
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
      return null;
    },
    async pipeline(commands) {
      const results: unknown[] = [];
      for (const command of commands) results.push(await this.command(command));
      return results;
    },
  };
}

test("daily counts stay aggregate and an admin can read them", async () => {
  setKvForTests(memoryKv());
  resetRateGatesForTests();
  const previous = process.env.ADMIN_TOKEN;
  process.env.ADMIN_TOKEN = "admin-test-token";
  try {
    await recordScanMetric("started");
    await recordScanMetric("started");
    await recordScanMetric("completed");
    await recordScanMetric("quota");
    await recordScanMetric("rescore");
    await recordScanMetric("rejected", "no_antlers");
    await recordScanMetric("rejected", "not a live deer!!!");
    const days = await readScanMetrics(1);
    assert.equal(days.length, 1);
    assert.equal(days[0]?.scansStarted, 2);
    assert.equal(days[0]?.scansCompleted, 1);
    assert.equal(days[0]?.quotaExhausted, 1);
    assert.equal(days[0]?.rescoreUses, 1);
    assert.equal(days[0]?.rejected.no_antlers, 1);
    assert.equal(days[0]?.rejected.other, 1);
    assert.equal(JSON.stringify(days).includes("hunter"), false);

    const denied: Incoming = { method: "GET", url: "/api/admin/metrics", headers: {} };
    const closed = await handleAdminMetrics(denied);
    assert.equal(closed.status, 401);

    const allowed: Incoming = {
      method: "GET",
      url: "/api/admin/metrics?days=1",
      headers: { authorization: "Bearer admin-test-token" },
    };
    const open = await handleAdminMetrics(allowed);
    assert.equal(open.status, 200);
    const body = open.body as { ok?: boolean; days?: Array<{ scansStarted: number; paywall?: { users: number; failed: number } }> };
    assert.equal(body.ok, true);
    assert.equal(body.days?.[0]?.scansStarted, 2);
    assert.equal(body.days?.[0]?.paywall?.users, 0);
    assert.equal(body.days?.[0]?.paywall?.failed, 0);
    assert.equal(JSON.stringify(open.body).includes("appUserId"), false);
  } finally {
    setKvForTests(null);
    resetRateGatesForTests();
    if (previous == null) delete process.env.ADMIN_TOKEN;
    else process.env.ADMIN_TOKEN = previous;
  }
});
