import assert from "node:assert/strict";
import { beforeEach, describe, test } from "node:test";
import { setSegmentLookupForTests } from "./content.js";
import { setEmailSenderForTests, type OutboundEmail } from "./email-send.js";
import { buildReportEmail } from "./email-report.js";
import { route, type Incoming } from "./http.js";
import { setKvForTests, type Kv } from "./kv.js";
import { resetRateGatesForTests } from "./limits.js";
import { dayStamp } from "./limits.js";
import type { Outgoing } from "./wire.js";

class MemoryKv implements Kv {
  strings = new Map<string, string>();
  private sets = new Map<string, Set<string>>();

  async command(args: (string | number)[]): Promise<unknown> {
    const [opRaw, ...rest] = args;
    const op = String(opRaw).toUpperCase();
    const key = rest[0] == null ? "" : String(rest[0]);
    if (op === "GET") return this.strings.get(key) ?? null;
    if (op === "SET") {
      this.strings.set(key, String(rest[1] ?? ""));
      return "OK";
    }
    if (op === "DEL") {
      this.strings.delete(key);
      this.sets.delete(key);
      return 1;
    }
    if (op === "INCR") {
      const next = (Number(this.strings.get(key) ?? 0) || 0) + 1;
      this.strings.set(key, String(next));
      return next;
    }
    if (op === "EXPIRE") return 1;
    if (op === "SADD") {
      const set = this.sets.get(key) ?? new Set<string>();
      set.add(String(rest[1] ?? ""));
      this.sets.set(key, set);
      return 1;
    }
    if (op === "SMEMBERS") return [...(this.sets.get(key) ?? new Set<string>())];
    throw new Error(`unsupported ${op}`);
  }

  async pipeline(commands: (string | number)[][]): Promise<unknown[]> {
    const results: unknown[] = [];
    for (const command of commands) results.push(await this.command(command));
    return results;
  }
}

const ADMIN = { authorization: "Bearer admin-test-token" };
const JPEG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xd9]), Buffer.alloc(32, 1)]).toString("base64");

function request(method: string, url: string, body?: unknown, headers?: Record<string, string>): Incoming {
  return { method, url, headers: headers ?? {}, body };
}

function payload(result: Outgoing): Record<string, unknown> {
  return (result.body ?? {}) as Record<string, unknown>;
}

describe("email report", { concurrency: 1 }, () => {
  const sent: OutboundEmail[] = [];
  let store: MemoryKv;

  beforeEach(() => {
    sent.length = 0;
    store = new MemoryKv();
    resetRateGatesForTests();
    setKvForTests(store);
    setSegmentLookupForTests(async () => "free");
    setEmailSenderForTests(async (message) => {
      sent.push(message);
    });
    process.env.ADMIN_TOKEN = "admin-test-token";
    process.env.EMAIL_RATE_LIMIT_PER_MINUTE = "1000";
    process.env.EMAIL_REPORT_DAILY_LIMIT = "10";
    process.env.ADMIN_RATE_LIMIT_PER_MINUTE = "1000";
    delete process.env.EMAIL_REPORT_DRY_RUN;
  });

  test("rejects a bad email and a single rack number", async () => {
    const badEmail = await route(request("POST", "/api/email-report", {
      appUserId: "report_user_1",
      email: "not-an-email",
      ageRange: "3.5–4.5",
    }));
    assert.equal(badEmail.status, 400);

    const single = await route(request("POST", "/api/email-report", {
      appUserId: "report_user_1",
      email: "hunter@example.com",
      ageRange: "3.5–4.5",
      scoreRange: "142",
    }));
    assert.equal(single.status, 400);
    assert.equal(sent.length, 0);
  });

  test("records opt-in, sends the range report, and rate-limits per day", async () => {
    process.env.EMAIL_REPORT_DAILY_LIMIT = "1";
    const first = await route(request("POST", "/api/email-report", {
      appUserId: "report_user_2",
      email: "Hunter@Example.com",
      ageRange: "3.5-4.5",
      scoreRange: "128-146",
      traits: ["Belly line dropped"],
      dateLabel: "Dec 29, 2026",
      region: "TX",
      photoJpegBase64: JPEG,
    }));
    assert.equal(first.status, 200);
    assert.equal(payload(first).sent, true);
    assert.equal(payload(first).email, "hunter@example.com");
    assert.equal(sent.length, 1);
    assert.match(sent[0]?.html ?? "", /3\.5–4\.5/);
    assert.match(sent[0]?.html ?? "", /128–146/);
    assert.match(sent[0]?.html ?? "", /Get DeerAge/);
    assert.match(sent[0]?.html ?? "", /\/api\/email-unsubscribe\?token=/);
    assert.equal((sent[0]?.html ?? "").includes("DeerAge.com"), false);
    assert.equal((sent[0]?.html ?? "").includes("142 inches"), false);

    const csv = await route(request("GET", "/api/admin/emails", undefined, ADMIN));
    assert.equal(csv.status, 200);
    assert.match(csv.text ?? "", /hunter@example.com/);
    const fields = (csv.text ?? "").trim().split("\n")[1]?.split(",") ?? [];
    assert.equal(fields.length, 6);

    const stored = [...store.strings.values()].find((value) => value.includes("hunter@example.com"));
    assert.ok(stored);
    assert.match(stored, /"source":"report"/);

    const second = await route(request("POST", "/api/email-report", {
      appUserId: "report_user_2",
      email: "hunter@example.com",
      ageRange: "3.5–4.5",
    }));
    assert.equal(second.status, 429);
    assert.equal(sent.length, 1);

    assert.equal(store.strings.get(`deerage:metrics:${dayStamp()}:report_sent`), "1");
  });

  test("offer shown is counted and a missing sender fails closed", async () => {
    const shown = await route(request("POST", "/api/email-report", {
      appUserId: "report_user_3",
      event: "offer_shown",
    }));
    assert.equal(shown.status, 200);
    assert.equal(store.strings.get(`deerage:metrics:${dayStamp()}:report_offer_shown`), "1");

    setEmailSenderForTests(null);
    const blocked = await route(request("POST", "/api/email-report", {
      appUserId: "report_user_3",
      email: "hunter@example.com",
      ageRange: "4.5–5.5+",
    }));
    assert.equal(blocked.status, 503);
    assert.equal(store.strings.get(`deerage:metrics:${dayStamp()}:report_failed`), "1");
  });

  test("GET unsubscribe link marks the address unsubscribed", async () => {
    const saved = await route(request("POST", "/api/email-optin", {
      appUserId: "report_user_4",
      email: "keep@example.com",
    }));
    const token = payload(saved).unsubscribeToken as string;
    const page = await route(request("GET", `/api/email-unsubscribe?token=${token}`));
    assert.equal(page.status, 200);
    assert.match(page.text ?? "", /Unsubscribed/);
    const csv = await route(request("GET", "/api/admin/emails", undefined, ADMIN));
    const fields = (csv.text ?? "").trim().split("\n")[1]?.split(",") ?? [];
    assert.match(fields[3] ?? "", /^20/);
  });

  test("report html keeps score as a range", () => {
    const built = buildReportEmail({
      ageRange: "2.5–3.5",
      scoreRange: "110–128",
      traits: ["Longer face"],
      dateLabel: "Dec 29, 2026",
      region: "Hill Country",
      hasPhoto: false,
      unsubscribeUrl: "https://deerage-api.vercel.app/api/email-unsubscribe?token=abc",
    });
    assert.match(built.html, /110–128/);
    assert.equal(built.html.includes("DeerAge.com"), false);
  });
});
