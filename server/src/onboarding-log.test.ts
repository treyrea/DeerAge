import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { setKvForTests, type Kv } from "./kv.js";
import { resetRateGatesForTests } from "./limits.js";
import { route } from "./http.js";
import { handleAdminMetrics } from "./metrics.js";
import { readOnboardingUsers } from "./onboarding-log.js";
import { dayStamp } from "./limits.js";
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

const HUNTER = "$RCAnonymousID:11111111-2222-3333-4444-555555555555";
const OTHER = "local-1733000000000-abcd1234";

function post(body: Record<string, unknown>): Incoming {
  return { method: "POST", url: "/api/onboarding", headers: {}, body };
}

function admin(query: string): Incoming {
  return {
    method: "GET",
    url: `/api/admin/metrics${query}`,
    headers: { authorization: "Bearer admin-test-token" },
  };
}

test("the server copy of the onboarding tokens matches shared/onboarding-log.ts", () => {
  const shared = readFileSync(new URL("../../shared/onboarding-log.ts", import.meta.url), "utf8");
  const copy = readFileSync(new URL("./onboarding-log-shared.ts", import.meta.url), "utf8");
  assert.equal(copy.endsWith(shared), true);
  assert.match(shared, /export const GOAL_TOKENS/);
  assert.equal(copy.includes("from \"../../shared/"), false);
});

test("onboarding funnel counts steps and default changes, without personal text", async () => {
  setKvForTests(memoryKv());
  resetRateGatesForTests();
  const previous = process.env.ADMIN_TOKEN;
  process.env.ADMIN_TOKEN = "admin-test-token";
  try {
    const viewed = await route(post({
      appUserId: HUNTER,
      action: "viewed",
      step: "home",
      email: "hunter@example.com",
      name: "Trey",
    }));
    assert.equal(viewed.status, 200);
    await route(post({ appUserId: HUNTER, action: "viewed", step: "home" }));

    const home = await route(post({
      appUserId: HUNTER,
      action: "continued",
      step: "home",
      state: "TX",
      region: "hill_country",
      stateDefault: "kept",
      regionDefault: "kept",
      email: "hunter@example.com",
    }));
    assert.equal(home.status, 200);

    await route(post({ appUserId: HUNTER, action: "viewed", step: "goal" }));
    await route(post({
      appUserId: HUNTER,
      action: "continued",
      step: "goal",
      goal: "trophy",
      goalDefault: "changed",
    }));
    await route(post({ appUserId: HUNTER, action: "viewed", step: "sample" }));
    await route(post({
      appUserId: HUNTER,
      action: "continued",
      step: "sample",
      state: "TX",
      region: "hill_country",
      goal: "trophy",
      stateDefault: "kept",
      regionDefault: "kept",
      goalDefault: "changed",
    }));
    const done = await route(post({
      appUserId: HUNTER,
      action: "completed",
      state: "Texas",
      region: "Hill Country/Edwards Plateau",
      goal: "trophy",
      stateDefault: "kept",
      regionDefault: "kept",
      goalDefault: "changed",
      idfa: "AAAAAAAA-BBBB-CCCC-DDDD-EEEEEEEEEEEE",
    }));
    assert.equal(done.status, 200);

    await route(post({ appUserId: OTHER, action: "viewed", step: "home" }));
    await route(post({
      appUserId: OTHER,
      action: "continued",
      step: "home",
      state: "IA",
      region: "midwest",
      stateDefault: "changed",
      regionDefault: "changed",
    }));

    const flipped = await route(post({
      appUserId: OTHER,
      action: "continued",
      step: "home",
      state: "TX",
      region: "hill_country",
      stateDefault: "kept",
      regionDefault: "kept",
    }));
    assert.equal(flipped.status, 200);

    const totals = await handleAdminMetrics(admin("?days=1"));
    assert.equal(totals.status, 200);
    const body = totals.body as {
      ok?: boolean;
      days?: Array<{
        onboarding: {
          steps: {
            home: { viewed: number; continued: number };
            goal: { viewed: number; continued: number };
            sample: { viewed: number; continued: number };
          };
          completed: number;
          defaults: {
            state: { kept: number; changed: number };
            region: { kept: number; changed: number };
            goal: { kept: number; changed: number };
          };
        };
      }>;
    };
    const funnel = body.days?.[0]?.onboarding;
    assert.equal(body.ok, true);
    assert.equal(funnel?.steps.home.viewed, 2);
    assert.equal(funnel?.steps.home.continued, 2);
    assert.equal(funnel?.steps.goal.viewed, 1);
    assert.equal(funnel?.steps.goal.continued, 1);
    assert.equal(funnel?.steps.sample.viewed, 1);
    assert.equal(funnel?.steps.sample.continued, 1);
    assert.equal(funnel?.completed, 1);
    assert.equal(funnel?.defaults.state.kept, 2);
    assert.equal(funnel?.defaults.state.changed, 0);
    assert.equal(funnel?.defaults.region.kept, 2);
    assert.equal(funnel?.defaults.goal.kept, 0);
    assert.equal(funnel?.defaults.goal.changed, 1);
    const encoded = JSON.stringify(body);
    assert.equal(encoded.includes(HUNTER), false);
    assert.equal(encoded.includes("hunter@example.com"), false);
    assert.equal(encoded.includes("idfa"), false);

    const rows = await readOnboardingUsers(dayStamp());
    const row = rows.find((item) => item.appUserId === HUNTER);
    assert.equal(row?.state, "TX");
    assert.equal(row?.region, "hill_country");
    assert.equal(row?.goal, "trophy");
    assert.equal(row?.completed, true);
    const stored = JSON.stringify(rows);
    assert.equal(stored.includes("hunter@example.com"), false);
    assert.equal(stored.includes("Texas"), false);
    assert.equal(stored.includes("Hill Country"), false);

    const rejected = await route(post({ appUserId: HUNTER, action: "opened", step: "home" }));
    assert.equal(rejected.status, 400);
    const missingStep = await route(post({ appUserId: HUNTER, action: "viewed" }));
    assert.equal(missingStep.status, 400);
    const wrongMethod = await route({ method: "GET", url: "/api/onboarding", headers: {} });
    assert.equal(wrongMethod.status, 405);

    const afterReject = await handleAdminMetrics(admin("?days=1"));
    const still = (afterReject.body as { days?: Array<{ onboarding: { steps: { home: { viewed: number } } } }> }).days?.[0];
    assert.equal(still?.onboarding.steps.home.viewed, 2);
  } finally {
    setKvForTests(null);
    resetRateGatesForTests();
    if (previous == null) delete process.env.ADMIN_TOKEN;
    else process.env.ADMIN_TOKEN = previous;
  }
});
