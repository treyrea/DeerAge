import assert from "node:assert/strict";
import test from "node:test";
import { handleAdminFairUse } from "./fair-use-admin.js";
import { setKvForTests, type Kv } from "./kv.js";
import { monthStamp, resetRateGatesForTests } from "./limits.js";
import type { Incoming } from "./wire.js";

function globMatch(pattern: string, value: string): boolean {
  const escaped = pattern.replace(/[.+^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*").replace(/\?/g, ".");
  return new RegExp(`^${escaped}$`).test(value);
}

function memoryKv(strings: Map<string, string>, ops: string[]): Kv {
  return {
    async command(args) {
      const op = String(args[0] ?? "").toUpperCase();
      ops.push(op);
      if (op === "GET") return strings.get(String(args[1] ?? "")) ?? null;
      if (op === "SET") {
        strings.set(String(args[1] ?? ""), String(args[2] ?? ""));
        return "OK";
      }
      if (op === "INCR") {
        const key = String(args[1] ?? "");
        const next = (Number(strings.get(key) ?? 0) || 0) + 1;
        strings.set(key, String(next));
        return next;
      }
      if (op === "EXPIRE") return 1;
      if (op === "MGET") return args.slice(1).map((key) => strings.get(String(key)) ?? null);
      if (op === "SCAN") {
        const cursor = Number(args[1] ?? 0) || 0;
        let match = "*";
        let count = 10;
        for (let i = 2; i < args.length; i += 2) {
          const flag = String(args[i] ?? "").toUpperCase();
          if (flag === "MATCH") match = String(args[i + 1] ?? "*");
          if (flag === "COUNT") count = Number(args[i + 1] ?? 10) || 10;
        }
        const keys = [...strings.keys()].filter((key) => globMatch(match, key)).sort();
        const slice = keys.slice(cursor, cursor + count);
        const next = cursor + count >= keys.length ? "0" : String(cursor + count);
        return [next, slice];
      }
      return null;
    },
    async pipeline(commands) {
      const results: unknown[] = [];
      for (const command of commands) results.push(await this.command(command));
      return results;
    },
  };
}

test("fair-use admin rejects a missing token and returns monthly counts sorted by scans", async () => {
  const month = "2026-11";
  const strings = new Map<string, string>([
    [`deerage:fair:${encodeURIComponent("hunter-low")}:m:${month}`, "3"],
    [`deerage:fair:${encodeURIComponent("$RCAnonymousID:paid")}:m:${month}`, "12"],
    [`deerage:fair:${encodeURIComponent("hunter-mid")}:m:${month}`, "7"],
    [`deerage:fair:${encodeURIComponent("hunter-low")}:d:2026-11-02`, "2"],
    [`deerage:fair:${encodeURIComponent("other-month")}:m:2026-10`, "40"],
    [`deerage:fair:${encodeURIComponent("hunter-mid")}:m:2026-12`, "4"],
    [`deerage:scancredit:${encodeURIComponent("pack-buyer")}`, "6"],
    [`deerage:scancredit:${encodeURIComponent("$RCAnonymousID:pack")}`, "2"],
    ["deerage:scancredit:tx:txn_123", "pack-buyer"],
    ["deerage:metrics:2026-11-02:started", "9"],
  ]);
  const ops: string[] = [];
  setKvForTests(memoryKv(strings, ops));
  resetRateGatesForTests();
  const previous = process.env.ADMIN_TOKEN;
  process.env.ADMIN_TOKEN = "admin-test-token";
  try {
    const denied: Incoming = { method: "GET", url: `/api/admin/fair-use?month=${month}`, headers: {} };
    const closed = await handleAdminFairUse(denied);
    assert.equal(closed.status, 401);

    const allowed: Incoming = {
      method: "GET",
      url: `/api/admin/fair-use?month=${month}`,
      headers: { authorization: "Bearer admin-test-token" },
    };
    const open = await handleAdminFairUse(allowed);
    assert.equal(open.status, 200);
    const body = open.body as {
      ok?: boolean;
      month?: string;
      users?: Array<{ appUserId: string; scans: number }>;
      totalScans?: number;
      userCount?: number;
      packCredits?: Array<{ appUserId: string; remaining: number }>;
    };
    assert.equal(body.ok, true);
    assert.equal(body.month, month);
    assert.deepEqual(body.users, [
      { appUserId: "$RCAnonymousID:paid", scans: 12 },
      { appUserId: "hunter-mid", scans: 7 },
      { appUserId: "hunter-low", scans: 3 },
    ]);
    assert.equal(body.totalScans, 22);
    assert.equal(body.userCount, 3);
    assert.deepEqual(body.packCredits, [
      { appUserId: "pack-buyer", remaining: 6 },
      { appUserId: "$RCAnonymousID:pack", remaining: 2 },
    ]);
    assert.equal(ops.includes("SCAN"), true);
    assert.equal(ops.includes("MGET"), true);
    assert.equal(ops.includes("KEYS"), false);
    assert.equal(ops.includes("DECR"), false);

    const multi: Incoming = {
      method: "GET",
      url: "/api/admin/fair-use?month=2026-11,2026-12",
      headers: { authorization: "Bearer admin-test-token" },
    };
    const both = await handleAdminFairUse(multi);
    assert.equal(both.status, 200);
    const multiBody = both.body as {
      month?: string;
      months?: Array<{ month: string; users: Array<{ appUserId: string; scans: number }>; totalScans: number }>;
      packCredits?: Array<{ appUserId: string; remaining: number }>;
    };
    assert.equal(multiBody.month, "2026-11,2026-12");
    assert.equal(multiBody.months?.length, 2);
    assert.equal(multiBody.months?.[0]?.month, "2026-11");
    assert.equal(multiBody.months?.[0]?.totalScans, 22);
    assert.deepEqual(multiBody.months?.[1]?.users, [{ appUserId: "hunter-mid", scans: 4 }]);
    assert.equal(multiBody.packCredits?.length, 2);

    const monthsParam: Incoming = {
      method: "GET",
      url: "/api/admin/fair-use?months=2026-12,2026-11",
      headers: { authorization: "Bearer admin-test-token" },
    };
    const named = await handleAdminFairUse(monthsParam);
    assert.equal(named.status, 200);
    assert.equal((named.body as { month?: string }).month, "2026-12,2026-11");

    const current: Incoming = {
      method: "GET",
      url: "/api/admin/fair-use",
      headers: { authorization: "Bearer admin-test-token" },
    };
    const fallback = await handleAdminFairUse(current);
    assert.equal(fallback.status, 200);
    assert.equal((fallback.body as { month?: string }).month, monthStamp());
  } finally {
    setKvForTests(null);
    resetRateGatesForTests();
    if (previous == null) delete process.env.ADMIN_TOKEN;
    else process.env.ADMIN_TOKEN = previous;
  }
});
