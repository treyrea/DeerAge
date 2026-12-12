/**
 * Connectivity misses and Offline Aging Guide use.
 * One row per app user id per Chicago day. Daily counts have no user ids.
 * offlineUsers=1 returns the rows. A missed write must not affect a scan or entitlement.
 */

import { allowBucket, ensureRedis, kv, readJson } from "./kv.js";
import { dayStamp } from "./limits.js";
import { ApiError, asRecord, catchApi, fail, limitFromEnv, ok, requireAppUserId, userKey, type Incoming, type Outgoing } from "./wire.js";

const RETENTION_SECONDS = 100 * 24 * 60 * 60;
const BATCH = 20;
const SEEN_CAP = 80;
const COUNT_CAP = 10000;
const USER_CAP = 500;

const FAILURE_KINDS = ["scan", "score", "paywall", "purchase"] as const;
type FailureKind = (typeof FAILURE_KINDS)[number];

const EVENT_KINDS = [...FAILURE_KINDS, "guide_open", "guide_session"] as const;
type EventKind = (typeof EVENT_KINDS)[number];

const ACCESS_BANDS = ["entitled", "free", "exhausted", "unknown"] as const;
type AccessBand = (typeof ACCESS_BANDS)[number];

const USER_SETS = ["scan", "score", "paywall", "purchase", "guide_open", "guide_trait", "guide_age"] as const;
const EVENT_COUNTERS = ["scan", "score", "paywall", "purchase", "guide_open", "guide_session"] as const;

const TOKEN = /^[A-Za-z0-9_.:$+-]+$/;
const ID_RE = /^[A-Za-z0-9]{8,40}$/;

export interface OfflineAccess {
  scan: string;
  score: string;
  paywall: string;
  purchase: string;
}

export interface OfflineDayCounts {
  scan: number;
  score: number;
  paywall: number;
  purchase: number;
  scanUsers: number;
  scoreUsers: number;
  paywallUsers: number;
  purchaseUsers: number;
  guideOpens: number;
  guideUsers: number;
  guideSessions: number;
  guideTraitUsers: number;
  guideAgeUsers: number;
}

export interface OfflineUserRow {
  appUserId: string;
  scan: number;
  score: number;
  paywall: number;
  purchase: number;
  guideOpens: number;
  guideTraits: number;
  guideAges: number;
  ageClass: string;
  access: OfflineAccess;
  appVersion: string;
  updateId: string;
  runtimeVersion: string;
  platform: string;
  firstAt: string;
  lastAt: string;
}

interface StoredRow extends OfflineUserRow {
  seen: string[];
}

interface SanitizedEvent {
  id: string;
  at: string;
  day: string;
  kind: EventKind;
  access: AccessBand;
  traits: number;
  ageClass: string;
  appVersion: string;
  updateId: string;
  runtimeVersion: string;
  platform: string;
}

export function emptyOfflineCounts(): OfflineDayCounts {
  return {
    scan: 0,
    score: 0,
    paywall: 0,
    purchase: 0,
    scanUsers: 0,
    scoreUsers: 0,
    paywallUsers: 0,
    purchaseUsers: 0,
    guideOpens: 0,
    guideUsers: 0,
    guideSessions: 0,
    guideTraitUsers: 0,
    guideAgeUsers: 0,
  };
}

function asCount(value: unknown): number {
  const parsed = typeof value === "number" ? value : typeof value === "string" ? Number(value) : 0;
  if (!Number.isFinite(parsed) || parsed <= 0) return 0;
  return Math.min(COUNT_CAP, Math.floor(parsed));
}

function cap(value: number): number {
  if (!Number.isFinite(value) || value <= 0) return 0;
  return Math.min(COUNT_CAP, Math.floor(value));
}

function token(value: unknown, max: number): string {
  const text = typeof value === "string" ? value.trim().slice(0, max) : "";
  if (!text || !TOKEN.test(text)) return "";
  const lower = text.toLowerCase();
  if (
    lower.startsWith("sk_")
    || lower.startsWith("appl_")
    || lower.startsWith("goog_")
    || lower.startsWith("amzn_")
    || lower.includes("secret")
    || lower.includes("api_key")
    || lower.includes("apikey")
  ) {
    return "";
  }
  return text;
}

function ageToken(value: unknown): string {
  if (typeof value !== "string") return "";
  const text = value.replace(/[–—]/g, "-").replace(/\s+/g, "").trim();
  if (!/^[0-9][0-9.+-]{0,15}$/.test(text)) return "";
  return text;
}

function traitCount(value: unknown): number {
  return Math.min(6, asCount(value));
}

function accessOf(value: unknown): AccessBand | "" {
  if (value === "entitled" || value === "free" || value === "exhausted" || value === "unknown") return value;
  return "";
}

function emptyAccess(): OfflineAccess {
  return { scan: "", score: "", paywall: "", purchase: "" };
}

function eventKey(day: string, name: string): string {
  return `deerage:offline:${day}:n:${name}`;
}

function setKey(day: string, name: string): string {
  return `deerage:offline:${day}:${name}`;
}

function rowKey(day: string, idKey: string): string {
  return `deerage:offline:${day}:row:${idKey}`;
}

/** Client time when it is recent. Otherwise the day the event arrives. */
export function bucketDay(at: string, now = new Date()): string {
  const today = dayStamp(now);
  const parsed = Date.parse(at);
  if (!Number.isFinite(parsed)) return today;
  const when = new Date(parsed);
  if (when.getTime() - now.getTime() > 36 * 60 * 60 * 1000) return today;
  if (now.getTime() - when.getTime() > 7 * 24 * 60 * 60 * 1000) return today;
  return dayStamp(when);
}

function stamp(value: string, fallback: string): string {
  return /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/.test(value) ? value.slice(0, 40) : fallback;
}

function isKind(value: unknown): value is EventKind {
  return typeof value === "string" && (EVENT_KINDS as readonly string[]).includes(value);
}

function reasonFits(kind: EventKind, reason: unknown): boolean {
  if (kind === "guide_open") return reason === "open";
  if (kind === "guide_session") return reason === "session";
  return reason === "network" || reason === "timeout";
}

function sanitize(value: unknown, now: Date): { event: SanitizedEvent | null; id: string } {
  if (!value || typeof value !== "object") return { event: null, id: "" };
  const row = value as Record<string, unknown>;
  const id = typeof row.id === "string" ? row.id.trim() : "";
  if (!ID_RE.test(id)) return { event: null, id: "" };
  if (!isKind(row.kind) || !reasonFits(row.kind, row.reason)) return { event: null, id };
  const traits = traitCount(row.traits);
  const ageClass = ageToken(row.ageClass);
  if (row.kind === "guide_session" && traits <= 0 && !ageClass) return { event: null, id };
  const at = typeof row.at === "string" ? row.at.trim().slice(0, 40) : "";
  const platform = row.platform === "ios" || row.platform === "android" || row.platform === "other" ? row.platform : "";
  return {
    id,
    event: {
      id,
      at: stamp(at, now.toISOString()),
      day: bucketDay(at, now),
      kind: row.kind,
      access: accessOf(row.access) || "unknown",
      traits,
      ageClass,
      appVersion: token(row.appVersion, 32),
      updateId: token(row.updateId, 80),
      runtimeVersion: token(row.runtimeVersion, 64),
      platform,
    },
  };
}

function emptyRow(appUserId: string): StoredRow {
  return {
    appUserId,
    scan: 0,
    score: 0,
    paywall: 0,
    purchase: 0,
    guideOpens: 0,
    guideTraits: 0,
    guideAges: 0,
    ageClass: "",
    access: emptyAccess(),
    seen: [],
    appVersion: "",
    updateId: "",
    runtimeVersion: "",
    platform: "",
    firstAt: "",
    lastAt: "",
  };
}

function isRow(value: unknown): value is StoredRow {
  if (!value || typeof value !== "object") return false;
  const row = value as StoredRow;
  return typeof row.appUserId === "string";
}

function keepText(next: string, previous: string): string {
  return next || previous;
}

function earlier(current: string, next: string): string {
  if (!current) return next;
  if (!next) return current;
  return current < next ? current : next;
}

function later(current: string, next: string): string {
  if (!next) return current;
  if (!current) return next;
  return current > next ? current : next;
}

function applyEvents(row: StoredRow, events: SanitizedEvent[], now: string): { row: StoredRow; increments: string[]; acceptedIds: string[] } {
  const next = { ...row, access: { ...row.access }, seen: Array.isArray(row.seen) ? row.seen.slice() : [] };
  const increments: string[] = [];
  const acceptedIds: string[] = [];
  for (const event of events) {
    acceptedIds.push(event.id);
    if (next.seen.includes(event.id)) continue;
    next.seen = [...next.seen, event.id].slice(-SEEN_CAP);
    const at = event.at || now;
    next.firstAt = earlier(next.firstAt, at);
    next.lastAt = later(next.lastAt, at);
    next.appVersion = keepText(event.appVersion, next.appVersion);
    next.updateId = keepText(event.updateId, next.updateId);
    next.runtimeVersion = keepText(event.runtimeVersion, next.runtimeVersion);
    next.platform = keepText(event.platform, next.platform);
    if (event.kind === "scan" || event.kind === "score" || event.kind === "paywall" || event.kind === "purchase") {
      next[event.kind] = cap(next[event.kind] + 1);
      if (event.access !== "unknown") next.access[event.kind] = event.access;
      increments.push(event.kind);
      continue;
    }
    if (event.kind === "guide_open") {
      next.guideOpens = cap(next.guideOpens + 1);
      increments.push("guide_open");
      continue;
    }
    if (event.traits > 0) next.guideTraits = Math.max(next.guideTraits, event.traits);
    if (event.ageClass) {
      next.guideAges = cap(next.guideAges + 1);
      next.ageClass = event.ageClass;
    }
    increments.push("guide_session");
  }
  return { row: next, increments, acceptedIds };
}

function membership(row: StoredRow): Set<string> {
  const keys = new Set<string>();
  if (row.scan > 0) keys.add("scan");
  if (row.score > 0) keys.add("score");
  if (row.paywall > 0) keys.add("paywall");
  if (row.purchase > 0) keys.add("purchase");
  if (row.guideOpens > 0) keys.add("guide_open");
  if (row.guideTraits > 0) keys.add("guide_trait");
  if (row.guideAges > 0) keys.add("guide_age");
  return keys;
}

async function align(day: string, idKey: string, row: StoredRow, increments: string[]): Promise<void> {
  const member = membership(row);
  const commands: (string | number)[][] = [
    ["SADD", setKey(day, "ids"), idKey],
    ["EXPIRE", setKey(day, "ids"), RETENTION_SECONDS],
    ["SET", rowKey(day, idKey), JSON.stringify(row)],
    ["EXPIRE", rowKey(day, idKey), RETENTION_SECONDS],
  ];
  for (const name of USER_SETS) {
    if (member.has(name)) {
      commands.push(["SADD", setKey(day, name), idKey]);
      commands.push(["EXPIRE", setKey(day, name), RETENTION_SECONDS]);
    } else {
      commands.push(["SREM", setKey(day, name), idKey]);
    }
  }
  for (const name of increments) {
    if (!(EVENT_COUNTERS as readonly string[]).includes(name)) continue;
    commands.push(["INCR", eventKey(day, name)]);
    commands.push(["EXPIRE", eventKey(day, name), RETENTION_SECONDS]);
  }
  await kv().pipeline(commands);
}

export async function handleOfflineLog(req: Incoming): Promise<Outgoing> {
  if (req.method !== "POST") return fail(405, "invalid_request", "Use POST.");
  try {
    ensureRedis();
    const body = asRecord(req.body);
    const appUserId = requireAppUserId(body.appUserId);
    if (!Array.isArray(body.events)) {
      throw new ApiError(400, "invalid_request", "events is required.");
    }
    await allowBucket("offline", appUserId, limitFromEnv("OFFLINE_LOG_RATE_LIMIT_PER_MINUTE", 30));
    const now = new Date();
    const dropped: string[] = [];
    const valid: SanitizedEvent[] = [];
    for (const item of body.events.slice(0, BATCH)) {
      const result = sanitize(item, now);
      if (result.event) valid.push(result.event);
      else if (result.id) dropped.push(result.id);
    }
    const byDay = new Map<string, SanitizedEvent[]>();
    for (const event of valid) {
      const list = byDay.get(event.day) ?? [];
      list.push(event);
      byDay.set(event.day, list);
    }
    const idKey = userKey(appUserId);
    const accepted: string[] = [];
    for (const [day, events] of byDay) {
      const existing = await readJson<StoredRow | null>(rowKey(day, idKey), null);
      const applied = applyEvents(isRow(existing) ? normalize(existing) : emptyRow(appUserId), events, now.toISOString());
      await align(day, idKey, applied.row, applied.increments);
      accepted.push(...applied.acceptedIds);
    }
    return ok({ accepted: uniqueIds(accepted), dropped: uniqueIds(dropped) });
  } catch (error) {
    return catchApi(error, "Could not store the offline log.");
  }
}

function uniqueIds(ids: string[]): string[] {
  const out: string[] = [];
  for (const id of ids) {
    if (!out.includes(id)) out.push(id);
  }
  return out;
}

function normalize(row: StoredRow): StoredRow {
  const access = row.access && typeof row.access === "object" ? row.access : emptyAccess();
  return {
    ...emptyRow(row.appUserId),
    ...row,
    scan: asCount(row.scan),
    score: asCount(row.score),
    paywall: asCount(row.paywall),
    purchase: asCount(row.purchase),
    guideOpens: asCount(row.guideOpens),
    guideTraits: Math.min(6, asCount(row.guideTraits)),
    guideAges: asCount(row.guideAges),
    ageClass: ageToken(row.ageClass),
    access: {
      scan: accessOf(access.scan),
      score: accessOf(access.score),
      paywall: accessOf(access.paywall),
      purchase: accessOf(access.purchase),
    },
    seen: Array.isArray(row.seen) ? row.seen.filter((id) => typeof id === "string").slice(-SEEN_CAP) : [],
    appVersion: token(row.appVersion, 32),
    updateId: token(row.updateId, 80),
    runtimeVersion: token(row.runtimeVersion, 64),
    platform: row.platform === "ios" || row.platform === "android" || row.platform === "other" ? row.platform : "",
  };
}

function publicRow(row: StoredRow): OfflineUserRow {
  const clean = normalize(row);
  return {
    appUserId: clean.appUserId,
    scan: clean.scan,
    score: clean.score,
    paywall: clean.paywall,
    purchase: clean.purchase,
    guideOpens: clean.guideOpens,
    guideTraits: clean.guideTraits,
    guideAges: clean.guideAges,
    ageClass: clean.ageClass,
    access: clean.access,
    appVersion: clean.appVersion,
    updateId: clean.updateId,
    runtimeVersion: clean.runtimeVersion,
    platform: clean.platform,
    firstAt: clean.firstAt,
    lastAt: clean.lastAt,
  };
}

export async function readOfflineCountsByDay(days: string[]): Promise<OfflineDayCounts[]> {
  if (days.length === 0) return [];
  const commands: (string | number)[][] = [];
  for (const day of days) {
    for (const name of EVENT_COUNTERS) commands.push(["GET", eventKey(day, name)]);
    for (const name of USER_SETS) commands.push(["SCARD", setKey(day, name)]);
  }
  const values = await kv().pipeline(commands);
  const perDay = EVENT_COUNTERS.length + USER_SETS.length;
  return days.map((_, index) => {
    const slice = values.slice(index * perDay, (index + 1) * perDay);
    const count = (offset: number) => asCount(slice[offset]);
    return {
      scan: count(0),
      score: count(1),
      paywall: count(2),
      purchase: count(3),
      guideOpens: count(4),
      guideSessions: count(5),
      scanUsers: count(6),
      scoreUsers: count(7),
      paywallUsers: count(8),
      purchaseUsers: count(9),
      guideUsers: count(10),
      guideTraitUsers: count(11),
      guideAgeUsers: count(12),
    };
  });
}

const USER_KINDS = ["scan", "score", "paywall", "purchase", "guide"] as const;
export type OfflineUserKind = "" | (typeof USER_KINDS)[number];

export function offlineUserKind(value: string): OfflineUserKind {
  const text = value.trim();
  if (!text) return "";
  if ((USER_KINDS as readonly string[]).includes(text)) return text as OfflineUserKind;
  throw new ApiError(400, "invalid_request", "kind filter is not a known offline event.");
}

function matches(row: OfflineUserRow, kind: OfflineUserKind): boolean {
  if (!kind) return true;
  if (kind === "guide") return row.guideOpens > 0 || row.guideTraits > 0 || row.guideAges > 0;
  return row[kind] > 0;
}

export async function readOfflineUsers(day: string, kind: OfflineUserKind): Promise<{ users: OfflineUserRow[]; truncated: boolean }> {
  const members = await kv().command(["SMEMBERS", setKey(day, "ids")]);
  const ids = Array.isArray(members) ? members.map((item) => String(item)).slice(0, 2000) : [];
  if (ids.length === 0) return { users: [], truncated: false };
  const values = await kv().pipeline(ids.map((id) => ["GET", rowKey(day, id)]));
  const users: OfflineUserRow[] = [];
  for (const value of values) {
    if (typeof value !== "string") continue;
    try {
      const parsed = JSON.parse(value) as unknown;
      if (!isRow(parsed)) continue;
      const row = publicRow(parsed);
      if (!matches(row, kind)) continue;
      users.push(row);
    } catch {
      // Skip a corrupt row.
    }
  }
  users.sort((a, b) => (a.lastAt < b.lastAt ? 1 : a.lastAt > b.lastAt ? -1 : 0));
  return { users: users.slice(0, USER_CAP), truncated: users.length > USER_CAP };
}
