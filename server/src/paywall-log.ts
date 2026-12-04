/**
 * Paywall price log in the existing Redis.
 * One record per app user id per Central day. The id is the one the app used.
 * Reads deerage_free_uses and does not write it. Quota and entitlement stay as they are.
 * Keys: deerage:paywall:YYYY-MM-DD (set of user keys) and
 * deerage:paywall:YYYY-MM-DD:<userKey> (JSON). Kept 100 days, same as scan counts.
 */

import { readAccess } from "./entitlement.js";
import { allowBucket, ensureRedis, kv, membersOf } from "./kv.js";
import { dayStamp } from "./limits.js";
import {
  ApiError,
  asRecord,
  catchApi,
  fail,
  limitFromEnv,
  ok,
  queryParam,
  requireAppUserId,
  userKey,
  type Incoming,
  type Outgoing,
} from "./wire.js";

const RETENTION_SECONDS = 100 * 24 * 60 * 60;
const USER_LIST_CAP = 1000;

export const PAYWALL_OUTCOMES = ["opened", "loaded", "empty", "failed", "timeout", "not_configured"] as const;
export type PaywallOutcome = (typeof PAYWALL_OUTCOMES)[number];

const TOKEN = /^[A-Za-z0-9_$.:+-]{1,80}$/;
const DAY = /^\d{4}-\d{2}-\d{2}$/;

export interface PaywallReport {
  appUserId: string;
  reportedAt: number;
  outcome: PaywallOutcome;
  revenueCatConfigured: boolean;
  revenueCatKeyPresent: boolean;
  offeringId: string | null;
  currentOfferingId: string | null;
  packagesWithPrice: string[];
  packagesMissingPrice: string[];
  pricedPlans: Array<"season" | "monthly">;
  errorCode: string | null;
  errorName: string | null;
  appVersion: string | null;
  nativeAppVersion: string | null;
  updateId: string | null;
  runtimeVersion: string | null;
  channel: string | null;
  embeddedLaunch: boolean | null;
  platform: "ios" | "android" | "web" | "unknown" | null;
  reason: string | null;
}

export interface PaywallLogRecord extends PaywallReport {
  appUserIdKind: "revenuecat" | "local_fallback";
  openedAt: string;
  updatedAt: string;
  outcomesSeen: PaywallOutcome[];
  freeUses: number | null;
}

export interface PaywallDayCounts {
  users: number;
  opened: number;
  loaded: number;
  empty: number;
  failed: number;
  timeout: number;
  notConfigured: number;
  localFallback: number;
  keyMissing: number;
  freeUsesUnknown: number;
  freeUses3: number;
  freeUses3Loaded: number;
  freeUses3Empty: number;
  freeUses3Failed: number;
  freeUses3Timeout: number;
  freeUses3NotConfigured: number;
  freeUses3Opened: number;
}

const RANK: Record<PaywallOutcome, number> = {
  opened: 0,
  timeout: 1,
  not_configured: 2,
  failed: 2,
  empty: 2,
  loaded: 2,
};

let freeUsesReader: (appUserId: string) => Promise<number | null> = readFreeUsesFromRevenueCat;

export function setPaywallFreeUsesForTests(reader: ((appUserId: string) => Promise<number | null>) | null): void {
  freeUsesReader = reader ?? readFreeUsesFromRevenueCat;
}

async function readFreeUsesFromRevenueCat(appUserId: string): Promise<number | null> {
  try {
    const access = await readAccess(appUserId);
    return access.freeUsesUsed;
  } catch {
    return null;
  }
}

export function paywallToken(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!TOKEN.test(trimmed)) return null;
  const lower = trimmed.toLowerCase();
  if (
    lower.startsWith("sk_")
    || lower.startsWith("appl_")
    || lower.startsWith("goog_")
    || lower.includes("secret")
    || lower.includes("bearer")
  ) {
    return null;
  }
  return trimmed;
}

function isOutcome(value: unknown): value is PaywallOutcome {
  return typeof value === "string" && (PAYWALL_OUTCOMES as readonly string[]).includes(value);
}

function flag(value: unknown): boolean | null {
  if (value === true || value === false) return value;
  return null;
}

function tokenList(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const out: string[] = [];
  for (const item of value) {
    const clean = paywallToken(item);
    if (!clean || out.includes(clean)) continue;
    out.push(clean);
    if (out.length >= 20) break;
  }
  return out;
}

function plansOf(value: unknown): Array<"season" | "monthly"> {
  if (!Array.isArray(value)) return [];
  const out: Array<"season" | "monthly"> = [];
  for (const item of value) {
    if ((item === "season" || item === "monthly") && !out.includes(item)) out.push(item);
  }
  return out;
}

function reasonOf(value: unknown): string | null {
  if (typeof value !== "string" || !/^[a-z0-9_]{1,32}$/.test(value)) return null;
  return value;
}

function platformOf(value: unknown): PaywallReport["platform"] {
  if (value === "ios" || value === "android" || value === "web" || value === "unknown") return value;
  return null;
}

function embeddedOf(value: unknown): boolean | null {
  if (value === true || value === false) return value;
  return null;
}

export function appUserIdKind(appUserId: string): "revenuecat" | "local_fallback" {
  return appUserId.startsWith("local-") ? "local_fallback" : "revenuecat";
}

export function parsePaywallReport(body: Record<string, unknown>, appUserId: string, now = Date.now()): PaywallReport {
  if (!isOutcome(body.outcome)) {
    throw new ApiError(400, "invalid_request", "Paywall outcome is invalid.");
  }
  const configured = flag(body.revenueCatConfigured);
  const keyPresent = flag(body.revenueCatKeyPresent);
  if (configured == null || keyPresent == null) {
    throw new ApiError(400, "invalid_request", "Paywall log is invalid.");
  }
  const reportedAt = typeof body.reportedAt === "number" && Number.isFinite(body.reportedAt) ? body.reportedAt : now;
  return {
    appUserId,
    reportedAt,
    outcome: body.outcome,
    revenueCatConfigured: configured,
    revenueCatKeyPresent: keyPresent,
    offeringId: paywallToken(body.offeringId),
    currentOfferingId: paywallToken(body.currentOfferingId),
    packagesWithPrice: tokenList(body.packagesWithPrice),
    packagesMissingPrice: tokenList(body.packagesMissingPrice),
    pricedPlans: plansOf(body.pricedPlans),
    errorCode: paywallToken(body.errorCode),
    errorName: paywallToken(body.errorName),
    appVersion: paywallToken(body.appVersion),
    nativeAppVersion: paywallToken(body.nativeAppVersion),
    updateId: paywallToken(body.updateId),
    runtimeVersion: paywallToken(body.runtimeVersion),
    channel: paywallToken(body.channel),
    embeddedLaunch: embeddedOf(body.embeddedLaunch),
    platform: platformOf(body.platform),
    reason: reasonOf(body.reason),
  };
}

function unionOutcomes(existing: PaywallOutcome[] | undefined, incoming: PaywallOutcome): PaywallOutcome[] {
  const seen: PaywallOutcome[] = [];
  const add = (value: PaywallOutcome) => {
    if (!seen.includes(value)) seen.push(value);
  };
  add("opened");
  for (const value of existing ?? []) add(value);
  add(incoming);
  return seen;
}

function preferIncoming(existing: PaywallLogRecord, incoming: PaywallReport): boolean {
  if (incoming.reportedAt > existing.reportedAt) return true;
  if (incoming.reportedAt < existing.reportedAt) return false;
  return RANK[incoming.outcome] >= RANK[existing.outcome];
}

export function mergePaywallLog(
  existing: PaywallLogRecord | null,
  incoming: PaywallReport,
  nowIso: string,
  freeUses: number | null,
): PaywallLogRecord {
  const openedAt = existing
    ? (Date.parse(existing.openedAt) <= incoming.reportedAt ? existing.openedAt : new Date(incoming.reportedAt).toISOString())
    : new Date(incoming.reportedAt).toISOString();
  const keptFreeUses = freeUses == null ? existing?.freeUses ?? null : freeUses;
  const outcomesSeen = unionOutcomes(existing?.outcomesSeen, incoming.outcome);
  const latest = !existing || preferIncoming(existing, incoming);
  const source = latest ? incoming : existing;
  return {
    appUserId: incoming.appUserId,
    appUserIdKind: appUserIdKind(incoming.appUserId),
    reportedAt: source.reportedAt,
    outcome: source.outcome,
    outcomesSeen,
    revenueCatConfigured: source.revenueCatConfigured,
    revenueCatKeyPresent: source.revenueCatKeyPresent,
    offeringId: source.offeringId,
    currentOfferingId: source.currentOfferingId,
    packagesWithPrice: source.packagesWithPrice,
    packagesMissingPrice: source.packagesMissingPrice,
    pricedPlans: source.pricedPlans,
    errorCode: source.errorCode,
    errorName: source.errorName,
    appVersion: source.appVersion,
    nativeAppVersion: source.nativeAppVersion,
    updateId: source.updateId,
    runtimeVersion: source.runtimeVersion,
    channel: source.channel,
    embeddedLaunch: source.embeddedLaunch,
    platform: source.platform,
    reason: source.reason ?? existing?.reason ?? null,
    openedAt: Number.isFinite(Date.parse(openedAt)) ? openedAt : nowIso,
    updatedAt: nowIso,
    freeUses: keptFreeUses,
  };
}

function indexKey(day: string): string {
  return `deerage:paywall:${day}`;
}

function recordKey(day: string, idKey: string): string {
  return `deerage:paywall:${day}:${idKey}`;
}

function isRecord(value: unknown): value is PaywallLogRecord {
  if (!value || typeof value !== "object") return false;
  const record = value as Partial<PaywallLogRecord>;
  return typeof record.appUserId === "string" && isOutcome(record.outcome) && Array.isArray(record.outcomesSeen);
}

function parseStored(value: unknown): PaywallLogRecord | null {
  if (typeof value !== "string" || !value) return null;
  try {
    const parsed = JSON.parse(value) as unknown;
    if (!isRecord(parsed)) return null;
    return parsed;
  } catch {
    return null;
  }
}

async function readDay(day: string): Promise<PaywallLogRecord[]> {
  const members = await membersOf(indexKey(day));
  if (members.length === 0) return [];
  const raw = await kv().pipeline(members.map((member) => ["GET", recordKey(day, member)]));
  const records: PaywallLogRecord[] = [];
  for (const value of raw) {
    const parsed = parseStored(value);
    if (parsed) records.push(parsed);
  }
  records.sort((left, right) => left.openedAt.localeCompare(right.openedAt) || left.appUserId.localeCompare(right.appUserId));
  return records;
}

export function emptyPaywallCounts(): PaywallDayCounts {
  return {
    users: 0,
    opened: 0,
    loaded: 0,
    empty: 0,
    failed: 0,
    timeout: 0,
    notConfigured: 0,
    localFallback: 0,
    keyMissing: 0,
    freeUsesUnknown: 0,
    freeUses3: 0,
    freeUses3Loaded: 0,
    freeUses3Empty: 0,
    freeUses3Failed: 0,
    freeUses3Timeout: 0,
    freeUses3NotConfigured: 0,
    freeUses3Opened: 0,
  };
}

export function paywallCounts(records: PaywallLogRecord[]): PaywallDayCounts {
  const counts = emptyPaywallCounts();
  for (const record of records) {
    counts.users += 1;
    if (record.outcomesSeen.includes("opened")) counts.opened += 1;
    if (record.outcome === "loaded") counts.loaded += 1;
    if (record.outcome === "empty") counts.empty += 1;
    if (record.outcome === "failed") counts.failed += 1;
    if (record.outcome === "timeout") counts.timeout += 1;
    if (record.outcome === "not_configured") counts.notConfigured += 1;
    if (record.appUserIdKind === "local_fallback") counts.localFallback += 1;
    if (!record.revenueCatKeyPresent) counts.keyMissing += 1;
    if (record.freeUses == null) {
      counts.freeUsesUnknown += 1;
      continue;
    }
    if (record.freeUses < 3) continue;
    counts.freeUses3 += 1;
    if (record.outcome === "loaded") counts.freeUses3Loaded += 1;
    if (record.outcome === "empty") counts.freeUses3Empty += 1;
    if (record.outcome === "failed") counts.freeUses3Failed += 1;
    if (record.outcome === "timeout") counts.freeUses3Timeout += 1;
    if (record.outcome === "not_configured") counts.freeUses3NotConfigured += 1;
    if (record.outcome === "opened") counts.freeUses3Opened += 1;
  }
  return counts;
}

export async function paywallCountsForDays(days: string[]): Promise<Map<string, PaywallDayCounts>> {
  const map = new Map<string, PaywallDayCounts>();
  await Promise.all(days.map(async (day) => {
    map.set(day, paywallCounts(await readDay(day)));
  }));
  return map;
}

export async function recordPaywallLog(report: PaywallReport, now = new Date()): Promise<void> {
  const day = dayStamp(now);
  const idKey = userKey(report.appUserId);
  const key = recordKey(day, idKey);
  const existingRaw = await kv().command(["GET", key]);
  const existing = parseStored(existingRaw);
  const read = await freeUsesReader(report.appUserId);
  const merged = mergePaywallLog(existing, report, now.toISOString(), read);
  await kv().pipeline([
    ["SET", key, JSON.stringify(merged)],
    ["EXPIRE", key, RETENTION_SECONDS],
    ["SADD", indexKey(day), idKey],
    ["EXPIRE", indexKey(day), RETENTION_SECONDS],
  ]);
}

function isCalendarDay(value: string): boolean {
  if (!DAY.test(value)) return false;
  const [year, month, date] = value.split("-").map((part) => Number(part));
  const utc = new Date(Date.UTC(year, (month || 1) - 1, date || 1));
  return utc.getUTCFullYear() === year && utc.getUTCMonth() === month - 1 && utc.getUTCDate() === date;
}

function outcomeQuery(value: string, label: string): PaywallOutcome | null {
  if (!value) return null;
  if (!isOutcome(value)) throw new ApiError(400, "invalid_request", `Unknown paywall ${label}.`);
  return value;
}

export async function paywallUsersPayload(query: {
  day: string;
  outcome: string;
  saw: string;
  freeUses: string;
  kind: string;
  revenueCatKey: string;
}, timezone: string, today = dayStamp()): Promise<Record<string, unknown>> {
  const day = query.day || today;
  if (!isCalendarDay(day)) throw new ApiError(400, "invalid_request", "Paywall day must be YYYY-MM-DD.");
  const outcome = outcomeQuery(query.outcome, "outcome");
  const saw = outcomeQuery(query.saw, "saw");
  let freeUsesMin: number | null = null;
  if (query.freeUses) {
    const parsed = Number(query.freeUses);
    if (!Number.isInteger(parsed) || parsed < 0) {
      throw new ApiError(400, "invalid_request", "freeUses must be a whole number.");
    }
    freeUsesMin = parsed;
  }
  if (query.kind && query.kind !== "local_fallback" && query.kind !== "revenuecat") {
    throw new ApiError(400, "invalid_request", "Unknown paywall kind.");
  }
  if (query.revenueCatKey && query.revenueCatKey !== "missing" && query.revenueCatKey !== "present") {
    throw new ApiError(400, "invalid_request", "Unknown paywall key filter.");
  }
  const records = await readDay(day);
  const filtered = records.filter((record) => {
    if (outcome && record.outcome !== outcome) return false;
    if (saw && !record.outcomesSeen.includes(saw)) return false;
    if (query.kind && record.appUserIdKind !== query.kind) return false;
    if (query.revenueCatKey === "missing" && record.revenueCatKeyPresent) return false;
    if (query.revenueCatKey === "present" && !record.revenueCatKeyPresent) return false;
    if (freeUsesMin != null && (record.freeUses == null || record.freeUses < freeUsesMin)) return false;
    return true;
  });
  return {
    timezone,
    day,
    paywall: paywallCounts(records),
    matched: filtered.length,
    truncated: filtered.length > USER_LIST_CAP,
    users: filtered.slice(0, USER_LIST_CAP),
  };
}

export async function handlePaywallLog(req: Incoming): Promise<Outgoing> {
  if (req.method !== "POST") return fail(405, "invalid_request", "Use POST.");
  try {
    ensureRedis();
    const body = asRecord(req.body);
    const appUserId = requireAppUserId(body.appUserId);
    await allowBucket("paywall-log", appUserId, limitFromEnv("PAYWALL_LOG_RATE_LIMIT_PER_MINUTE", 30));
    const report = parsePaywallReport(body, appUserId);
    await recordPaywallLog(report);
    return ok({});
  } catch (error) {
    return catchApi(error, "Could not save the paywall log.");
  }
}

export function paywallUsersQuery(req: Incoming): {
  day: string;
  outcome: string;
  saw: string;
  freeUses: string;
  kind: string;
  revenueCatKey: string;
} {
  return {
    day: queryParam(req, "day"),
    outcome: queryParam(req, "outcome"),
    saw: queryParam(req, "saw"),
    freeUses: queryParam(req, "freeUses"),
    kind: queryParam(req, "kind"),
    revenueCatKey: queryParam(req, "revenueCatKey"),
  };
}
