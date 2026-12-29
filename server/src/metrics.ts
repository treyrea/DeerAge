/**
 * Daily aggregate scan counts in the existing Redis. No user id is in the key.
 * A missed write must not fail a scan.
 */

import { allowBucket, ensureRedis, kv } from "./kv.js";
import { dayStamp } from "./limits.js";
import { emptyOfflineCounts, offlineUserKind, readOfflineCountsByDay, readOfflineUsers, type OfflineDayCounts } from "./offline-log.js";
import { emptyOnboardingCounts, readOnboardingCountsByDay, type OnboardingFunnel } from "./onboarding-log.js";
import { emptyPaywallCounts, paywallUserFilter, readPaywallCountsByDay, readPaywallUsers, type PaywallDayCounts } from "./paywall-log.js";
import { callerKey, catchApi, fail, limitFromEnv, ok, queryParam, requireAdmin, type Incoming, type Outgoing } from "./wire.js";

const RETENTION_SECONDS = 100 * 24 * 60 * 60;

const COUNTERS = ["started", "completed", "quota", "rescore"] as const;
type Counter = (typeof COUNTERS)[number];

const REJECT_REASONS = new Set([
  "not_deer",
  "no_deer",
  "no_antlers",
  "no_body",
  "not_live",
  "harvested",
  "poor_quality",
  "unreadable",
  "retake",
  "timeout",
  "upstream",
]);

function reasonKey(reason: string | undefined): string {
  const clean = (reason ?? "").toLowerCase().replace(/[^a-z0-9_]/g, "").slice(0, 32);
  if (REJECT_REASONS.has(clean)) return clean;
  return "other";
}

function counterKey(day: string, name: Counter): string {
  return `deerage:metrics:${day}:${name}`;
}

const REPORT_COUNTERS = ["offer_shown", "sent", "failed"] as const;
type ReportCounter = (typeof REPORT_COUNTERS)[number];

function reportKey(day: string, name: ReportCounter): string {
  return `deerage:metrics:${day}:report_${name}`;
}

export async function recordReportMetric(kind: ReportCounter): Promise<void> {
  try {
    await bump(reportKey(dayStamp(), kind));
  } catch {
    // A missed count must not fail the report.
  }
}

function rejectedKey(day: string, reason?: string): string {
  return `deerage:metrics:${day}:rejected:${reasonKey(reason)}`;
}

async function bump(key: string): Promise<void> {
  await kv().pipeline([
    ["INCR", key],
    ["EXPIRE", key, RETENTION_SECONDS],
  ]);
}

export async function recordScanMetric(kind: Counter | "rejected", reason?: string): Promise<void> {
  try {
    const day = dayStamp();
    await bump(kind === "rejected" ? rejectedKey(day, reason) : counterKey(day, kind));
  } catch {
    // A missed count must not fail the scan.
  }
}

export interface DayMetrics {
  date: string;
  scansStarted: number;
  scansCompleted: number;
  quotaExhausted: number;
  rescoreUses: number;
  rejected: Record<string, number>;
  paywall: PaywallDayCounts;
  onboarding: OnboardingFunnel;
  offline: OfflineDayCounts;
  reportOfferShown: number;
  reportSent: number;
  reportFailed: number;
}

function asCount(value: unknown): number {
  const parsed = typeof value === "number" ? value : typeof value === "string" ? Number(value) : 0;
  if (!Number.isFinite(parsed) || parsed <= 0) return 0;
  return Math.floor(parsed);
}

function shiftDay(day: string, offset: number): string {
  const [year, month, date] = day.split("-").map((part) => Number(part));
  const utc = Date.UTC(year || 1970, (month || 1) - 1, date || 1);
  const next = new Date(utc + offset * 24 * 60 * 60 * 1000);
  const y = next.getUTCFullYear();
  const m = String(next.getUTCMonth() + 1).padStart(2, "0");
  const d = String(next.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export async function readScanMetrics(days: number, today = dayStamp()): Promise<DayMetrics[]> {
  const span = Math.max(1, Math.min(30, Math.floor(days) || 14));
  const dates: string[] = [];
  for (let ago = span - 1; ago >= 0; ago -= 1) dates.push(shiftDay(today, -ago));
  const keys: string[] = [];
  for (const date of dates) {
    keys.push(counterKey(date, "started"), counterKey(date, "completed"), counterKey(date, "quota"), counterKey(date, "rescore"));
    for (const reason of REJECT_REASONS) keys.push(rejectedKey(date, reason));
    keys.push(rejectedKey(date, "other"));
    keys.push(reportKey(date, "offer_shown"), reportKey(date, "sent"), reportKey(date, "failed"));
  }
  const values = await kv().pipeline(keys.map((key) => ["GET", key]));
  const reasons = [...REJECT_REASONS, "other"];
  const perDay = 4 + reasons.length + 3;
  const [paywall, onboarding, offline] = await Promise.all([
    readPaywallCountsByDay(dates),
    readOnboardingCountsByDay(dates),
    readOfflineCountsByDay(dates),
  ]);
  return dates.map((date, index) => {
    const slice = values.slice(index * perDay, (index + 1) * perDay);
    const rejected: Record<string, number> = {};
    reasons.forEach((reason, reasonIndex) => {
      const count = asCount(slice[4 + reasonIndex]);
      if (count > 0) rejected[reason] = count;
    });
    return {
      date,
      scansStarted: asCount(slice[0]),
      scansCompleted: asCount(slice[1]),
      quotaExhausted: asCount(slice[2]),
      rescoreUses: asCount(slice[3]),
      rejected,
      paywall: paywall[index] ?? emptyPaywallCounts(),
      onboarding: onboarding[index] ?? emptyOnboardingCounts(),
      offline: offline[index] ?? emptyOfflineCounts(),
      reportOfferShown: asCount(slice[4 + reasons.length]),
      reportSent: asCount(slice[5 + reasons.length]),
      reportFailed: asCount(slice[6 + reasons.length]),
    };
  });
}

export async function handleAdminMetrics(req: Incoming): Promise<Outgoing> {
  if (req.method !== "GET") return fail(405, "invalid_request", "Use GET.");
  try {
    ensureRedis();
    await allowBucket("admin", `admin:${callerKey(req)}`, limitFromEnv("ADMIN_RATE_LIMIT_PER_MINUTE", 30));
    requireAdmin(req);
    const timezone = process.env.FAIR_USE_TIMEZONE?.trim() || "America/Chicago";
    const usersFlag = queryParam(req, "paywallUsers");
    if (usersFlag === "1" || usersFlag === "true") {
      const day = queryParam(req, "day").trim() || dayStamp();
      if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return fail(400, "invalid_request", "Day must be YYYY-MM-DD.");
      const filter = paywallUserFilter({
        offerings: queryParam(req, "offerings"),
        seen: queryParam(req, "seen"),
        freeUsesMin: queryParam(req, "freeUsesMin"),
        placement: queryParam(req, "placement"),
      });
      const [paywall, users] = await Promise.all([
        readPaywallCountsByDay([day]),
        readPaywallUsers(day, filter),
      ]);
      return ok({
        timezone,
        date: day,
        paywall: paywall[0] ?? emptyPaywallCounts(),
        paywallUsers: users.users,
        truncated: users.truncated,
      });
    }
    const offlineFlag = queryParam(req, "offlineUsers");
    if (offlineFlag === "1" || offlineFlag === "true") {
      const day = queryParam(req, "day").trim() || dayStamp();
      if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return fail(400, "invalid_request", "Day must be YYYY-MM-DD.");
      const kind = offlineUserKind(queryParam(req, "kind"));
      const [offline, users] = await Promise.all([
        readOfflineCountsByDay([day]),
        readOfflineUsers(day, kind),
      ]);
      return ok({
        timezone,
        date: day,
        offline: offline[0] ?? emptyOfflineCounts(),
        offlineUsers: users.users,
        truncated: users.truncated,
      });
    }
    const requested = Number(queryParam(req, "days"));
    const days = await readScanMetrics(Number.isFinite(requested) && requested > 0 ? requested : 14);
    return ok({ timezone, days });
  } catch (error) {
    return catchApi(error, "Could not read scan counts.");
  }
}
