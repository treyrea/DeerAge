/**
 * Read-only monthly fair-use counts for paying users, plus remaining scan-pack credits.
 * Fair-use keys are written by reserveFairUse: deerage:fair:${user}:m:${YYYY-MM}.
 * Pack credits live at deerage:scancredit:${user}. Transaction markers are deerage:scancredit:tx:*.
 * This reader never writes, decrements, or expires those keys.
 */

import { allowBucket, ensureRedis, kv } from "./kv.js";
import { monthStamp } from "./limits.js";
import { callerKey, catchApi, fail, limitFromEnv, ok, queryParam, requireAdmin, type Incoming, type Outgoing } from "./wire.js";

const SCAN_COUNT = 500;
const KEY_CAP = 5000;
const MGET_BATCH = 500;
const MONTH_CAP = 12;
const MONTH_RE = /^\d{4}-(0[1-9]|1[0-2])$/;
const CREDIT_PREFIX = "deerage:scancredit:";
const CREDIT_TX_PREFIX = "deerage:scancredit:tx:";

export interface FairUseUserCount {
  appUserId: string;
  scans: number;
}

export interface FairUseMonthReport {
  month: string;
  users: FairUseUserCount[];
  totalScans: number;
  userCount: number;
}

export interface PackCreditRow {
  appUserId: string;
  remaining: number;
}

function asCount(value: unknown): number {
  const parsed = typeof value === "number" ? value : typeof value === "string" ? Number(value) : 0;
  if (!Number.isFinite(parsed) || parsed <= 0) return 0;
  return Math.floor(parsed);
}

function parseScan(result: unknown): { cursor: string; keys: string[] } {
  if (!Array.isArray(result) || result.length < 2) return { cursor: "0", keys: [] };
  const cursor = String(result[0] ?? "0");
  const raw = result[1];
  const keys = Array.isArray(raw) ? raw.map((item) => String(item)) : [];
  return { cursor, keys };
}

function decodeUser(encoded: string): string {
  try {
    return decodeURIComponent(encoded);
  } catch {
    return encoded;
  }
}

function appUserIdFromMonthKey(key: string, month: string): string | null {
  const prefix = "deerage:fair:";
  const suffix = `:m:${month}`;
  if (!key.startsWith(prefix) || !key.endsWith(suffix)) return null;
  const encoded = key.slice(prefix.length, key.length - suffix.length);
  if (!encoded) return null;
  return decodeUser(encoded);
}

function appUserIdFromCreditKey(key: string): string | null {
  if (!key.startsWith(CREDIT_PREFIX) || key.startsWith(CREDIT_TX_PREFIX)) return null;
  const encoded = key.slice(CREDIT_PREFIX.length);
  if (!encoded) return null;
  return decodeUser(encoded);
}

async function scanKeys(match: string, keep: (key: string) => boolean = () => true): Promise<string[]> {
  const seen = new Set<string>();
  let cursor = "0";
  do {
    const parsed = parseScan(await kv().command(["SCAN", cursor, "MATCH", match, "COUNT", SCAN_COUNT]));
    for (const key of parsed.keys) {
      if (!keep(key)) continue;
      if (seen.size >= KEY_CAP) break;
      seen.add(key);
    }
    cursor = parsed.cursor;
    if (seen.size >= KEY_CAP) break;
  } while (cursor !== "0");
  return [...seen];
}

async function readCounts(keys: string[]): Promise<unknown[]> {
  const values: unknown[] = [];
  for (let i = 0; i < keys.length; i += MGET_BATCH) {
    const batch = keys.slice(i, i + MGET_BATCH);
    if (batch.length === 0) continue;
    const raw = await kv().command(["MGET", ...batch]);
    if (Array.isArray(raw)) values.push(...raw);
    else values.push(...batch.map(() => null));
  }
  return values;
}

export async function readFairUseMonth(month: string): Promise<FairUseMonthReport> {
  const keys = await scanKeys(`deerage:fair:*:m:${month}`);
  const values = await readCounts(keys);
  const users: FairUseUserCount[] = [];
  keys.forEach((key, index) => {
    const appUserId = appUserIdFromMonthKey(key, month);
    if (!appUserId) return;
    users.push({ appUserId, scans: asCount(values[index]) });
  });
  users.sort((a, b) => b.scans - a.scans || a.appUserId.localeCompare(b.appUserId));
  const totalScans = users.reduce((sum, row) => sum + row.scans, 0);
  return { month, users, totalScans, userCount: users.length };
}

export async function readPackCredits(): Promise<PackCreditRow[]> {
  const keys = await scanKeys("deerage:scancredit:*", (key) => !key.startsWith(CREDIT_TX_PREFIX));
  const values = await readCounts(keys);
  const rows: PackCreditRow[] = [];
  keys.forEach((key, index) => {
    const appUserId = appUserIdFromCreditKey(key);
    if (!appUserId) return;
    rows.push({ appUserId, remaining: asCount(values[index]) });
  });
  rows.sort((a, b) => b.remaining - a.remaining || a.appUserId.localeCompare(b.appUserId));
  return rows;
}

export function parseFairUseMonths(monthRaw: string, monthsRaw: string): string[] | null {
  const combined = [monthRaw, monthsRaw].map((value) => value.trim()).filter(Boolean).join(",");
  if (!combined) return [monthStamp()];
  const unique: string[] = [];
  for (const part of combined.split(",")) {
    const month = part.trim();
    if (!month) continue;
    if (!MONTH_RE.test(month)) return null;
    if (!unique.includes(month)) unique.push(month);
  }
  if (unique.length === 0 || unique.length > MONTH_CAP) return null;
  return unique;
}

export async function handleAdminFairUse(req: Incoming): Promise<Outgoing> {
  if (req.method !== "GET") return fail(405, "invalid_request", "Use GET.");
  try {
    ensureRedis();
    await allowBucket("admin", `admin:${callerKey(req)}`, limitFromEnv("ADMIN_RATE_LIMIT_PER_MINUTE", 30));
    requireAdmin(req);
    const months = parseFairUseMonths(queryParam(req, "month"), queryParam(req, "months"));
    if (!months) return fail(400, "invalid_request", "Month must be YYYY-MM, or a comma list of those months.");
    const packCredits = await readPackCredits();
    if (months.length === 1) {
      const report = await readFairUseMonth(months[0] ?? monthStamp());
      return ok({ ...report, packCredits });
    }
    const reports = [];
    for (const month of months) reports.push(await readFairUseMonth(month));
    return ok({ month: months.join(","), months: reports, packCredits });
  } catch (error) {
    return catchApi(error, "Could not read fair-use counts.");
  }
}
