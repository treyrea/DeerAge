/**
 * One row per app user id per day for the paywall price load.
 * Daily counts on /api/admin/metrics have no user ids.
 * paywallUsers=1 returns the rows. A missed write must not affect entitlement.
 */

import { readAccess, revenueCatConfigured } from "./entitlement.js";
import { allowBucket, ensureRedis, kv, readJson } from "./kv.js";
import { dayStamp } from "./limits.js";
import { ApiError, asRecord, catchApi, fail, limitFromEnv, ok, requireAppUserId, userKey, type Incoming, type Outgoing } from "./wire.js";

const RETENTION_SECONDS = 100 * 24 * 60 * 60;
const USER_CAP = 500;

const OFFERINGS_OUTCOMES = ["pending", "loaded", "empty", "failed", "not_configured"] as const;
type OfferingsOutcome = (typeof OFFERINGS_OUTCOMES)[number];

const LATEST_BUCKETS = ["loaded", "empty", "failed", "not_configured", "pending", "unreported"] as const;
type LatestBucket = (typeof LATEST_BUCKETS)[number];

const SEEN_TOKENS = ["opened", "pending", "loaded", "empty", "failed", "not_configured"] as const;
type SeenToken = (typeof SEEN_TOKENS)[number];

const APP_USER_ID_KINDS = ["revenuecat", "local_fallback", "missing"] as const;
type AppUserIdKind = (typeof APP_USER_ID_KINDS)[number];

const PAYWALL_PHASES = ["opened", "offerings", "keep_free"] as const;
type PaywallPhase = (typeof PAYWALL_PHASES)[number];

const PAYWALL_PLACEMENTS = ["first_result", "quota"] as const;
type PaywallPlacement = (typeof PAYWALL_PLACEMENTS)[number];

type PaywallPlan = "season" | "monthly" | "pack" | "other";

interface PaywallPackageFact {
  id: string;
  plan: PaywallPlan;
  storeProduct: boolean;
  priced: boolean;
}

const TOKEN = /^[A-Za-z0-9_.:$+-]+$/;
const TERMINAL = new Set<OfferingsOutcome>(["loaded", "empty", "failed", "not_configured"]);

/** Same token rule as shared/paywall-load.ts. Blank when the text looks like a key. */
function paywallToken(value: unknown, max: number): string {
  let text = "";
  if (typeof value === "number" && Number.isFinite(value)) text = String(Math.trunc(value));
  else if (typeof value === "string") text = value.trim();
  else return "";
  text = text.slice(0, max);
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

function classifyAppUserId(appUserId: string): AppUserIdKind {
  const id = appUserId.trim();
  if (!id) return "missing";
  if (id.startsWith("local-")) return "local_fallback";
  return "revenuecat";
}

export interface PaywallDayCounts {
  opened: number;
  offeringsLoaded: number;
  offeringsEmpty: number;
  offeringsFailed: number;
  offeringsPending: number;
  offeringsUnreported: number;
  offeringsNotConfigured: number;
  localFallback: number;
  sdkKeyMissing: number;
  freeUses3: number;
  freeUses3OfferingsLoaded: number;
  freeUses3OfferingsEmpty: number;
  freeUses3OfferingsFailed: number;
  freeUses3OfferingsPending: number;
  freeUses3OfferingsUnreported: number;
  freeUses3NotConfigured: number;
  freeUses3LocalFallback: number;
  freeUses3SdkKeyMissing: number;
  firstResult: number;
  quota: number;
  keepFree: number;
}

export interface PaywallUserRow {
  appUserId: string;
  appUserIdKind: AppUserIdKind;
  sdkKeyPresent: boolean;
  firstOpenedAt: string;
  lastAt: string;
  opens: number;
  offerings: OfferingsOutcome;
  hung: boolean;
  seen: SeenToken[];
  currentOfferingId: string;
  presentedOfferingId: string;
  packages: PaywallPackageFact[];
  errorCode: string;
  errorName: string;
  appVersion: string;
  nativeAppVersion: string;
  nativeBuild: string;
  updateId: string;
  runtimeVersion: string;
  channel: string;
  embeddedLaunch: boolean | null;
  platform: string;
  freeUses: number | null;
  /** Placements seen that day. Empty when the client did not send one. */
  placements: PaywallPlacement[];
  /** Tapped Keep scanning free. Absent on rows written before that event. */
  keepFree?: boolean;
}

interface StoredRow extends PaywallUserRow {}

const COUNT_KEYS = [
  "opened",
  "loaded",
  "empty",
  "failed",
  "pending",
  "unreported",
  "not_configured",
  "local_fallback",
  "sdk_key_missing",
  "free3",
  "free3_loaded",
  "free3_empty",
  "free3_failed",
  "free3_pending",
  "free3_unreported",
  "free3_not_configured",
  "free3_local_fallback",
  "free3_sdk_key_missing",
  "first_result",
  "quota",
  "keep_free",
] as const;

type CountKey = (typeof COUNT_KEYS)[number];

const COUNT_FIELD: Record<CountKey, keyof PaywallDayCounts> = {
  opened: "opened",
  loaded: "offeringsLoaded",
  empty: "offeringsEmpty",
  failed: "offeringsFailed",
  pending: "offeringsPending",
  unreported: "offeringsUnreported",
  not_configured: "offeringsNotConfigured",
  local_fallback: "localFallback",
  sdk_key_missing: "sdkKeyMissing",
  free3: "freeUses3",
  free3_loaded: "freeUses3OfferingsLoaded",
  free3_empty: "freeUses3OfferingsEmpty",
  free3_failed: "freeUses3OfferingsFailed",
  free3_pending: "freeUses3OfferingsPending",
  free3_unreported: "freeUses3OfferingsUnreported",
  free3_not_configured: "freeUses3NotConfigured",
  free3_local_fallback: "freeUses3LocalFallback",
  free3_sdk_key_missing: "freeUses3SdkKeyMissing",
  first_result: "firstResult",
  quota: "quota",
  keep_free: "keepFree",
};

const LATEST_COUNT: Record<LatestBucket, CountKey> = {
  loaded: "loaded",
  empty: "empty",
  failed: "failed",
  not_configured: "not_configured",
  pending: "pending",
  unreported: "unreported",
};

const FREE3_COUNT: Record<LatestBucket, CountKey> = {
  loaded: "free3_loaded",
  empty: "free3_empty",
  failed: "free3_failed",
  not_configured: "free3_not_configured",
  pending: "free3_pending",
  unreported: "free3_unreported",
};

type FreeUsesReader = (appUserId: string) => Promise<number | null>;

async function readFreeUses(appUserId: string): Promise<number | null> {
  if (!revenueCatConfigured()) return null;
  const access = await readAccess(appUserId);
  return access.freeUsesUsed;
}

let freeUsesReader: FreeUsesReader = readFreeUses;

export function setPaywallFreeUsesForTests(next: FreeUsesReader | null): void {
  freeUsesReader = next ?? readFreeUses;
}

export function emptyPaywallCounts(): PaywallDayCounts {
  return {
    opened: 0,
    offeringsLoaded: 0,
    offeringsEmpty: 0,
    offeringsFailed: 0,
    offeringsPending: 0,
    offeringsUnreported: 0,
    offeringsNotConfigured: 0,
    localFallback: 0,
    sdkKeyMissing: 0,
    freeUses3: 0,
    freeUses3OfferingsLoaded: 0,
    freeUses3OfferingsEmpty: 0,
    freeUses3OfferingsFailed: 0,
    freeUses3OfferingsPending: 0,
    freeUses3OfferingsUnreported: 0,
    freeUses3NotConfigured: 0,
    freeUses3LocalFallback: 0,
    freeUses3SdkKeyMissing: 0,
    firstResult: 0,
    quota: 0,
    keepFree: 0,
  };
}

function asCount(value: unknown): number {
  const parsed = typeof value === "number" ? value : typeof value === "string" ? Number(value) : 0;
  if (!Number.isFinite(parsed) || parsed <= 0) return 0;
  return Math.floor(parsed);
}

function setKey(day: string, name: string): string {
  return `deerage:paywall:${day}:${name}`;
}

function rowKey(day: string, idKey: string): string {
  return `deerage:paywall:${day}:row:${idKey}`;
}

function textField(value: unknown, max: number): string {
  return paywallToken(value, max);
}

function placementsFrom(value: unknown): PaywallPlacement[] {
  if (!Array.isArray(value)) return [];
  const found: PaywallPlacement[] = [];
  for (const item of value) {
    if ((item === "first_result" || item === "quota") && !found.includes(item)) found.push(item);
  }
  return found;
}

function eventPlacement(value: unknown): PaywallPlacement | "" {
  const text = paywallToken(value, 32);
  if (text === "first_result" || text === "quota") return text;
  return "";
}

function boolOrNull(value: unknown): boolean | null {
  if (value === true) return true;
  if (value === false) return false;
  return null;
}

function packagesFrom(value: unknown): PaywallPackageFact[] {
  if (!Array.isArray(value)) return [];
  const facts: PaywallPackageFact[] = [];
  for (const item of value) {
    if (!item || typeof item !== "object") continue;
    const row = item as Record<string, unknown>;
    const id = paywallToken(row.id, 64);
    if (!id) continue;
    const plan: PaywallPlan = row.plan === "season" || row.plan === "monthly" || row.plan === "pack" || row.plan === "other"
      ? row.plan
      : "other";
    facts.push({
      id,
      plan,
      storeProduct: row.storeProduct === true,
      priced: row.priced === true,
    });
    if (facts.length >= 12) break;
  }
  return facts;
}

interface SanitizedEvent {
  appUserId: string;
  phase: PaywallPhase;
  sdkKeyPresent: boolean;
  offerings: OfferingsOutcome;
  hung: boolean;
  currentOfferingId: string;
  presentedOfferingId: string;
  packages: PaywallPackageFact[];
  errorCode: string;
  errorName: string;
  appVersion: string;
  nativeAppVersion: string;
  nativeBuild: string;
  updateId: string;
  runtimeVersion: string;
  channel: string;
  embeddedLaunch: boolean | null;
  platform: string;
  placement: PaywallPlacement | "";
}

function eventFrom(body: Record<string, unknown>): SanitizedEvent {
  const appUserId = requireAppUserId(body.appUserId);
  if (typeof body.sdkKeyPresent !== "boolean") {
    throw new ApiError(400, "invalid_request", "sdkKeyPresent is required.");
  }
  if (typeof body.phase !== "string" || !PAYWALL_PHASES.includes(body.phase as PaywallPhase)) {
    throw new ApiError(400, "invalid_request", "phase is required.");
  }
  if (typeof body.offerings !== "string" || !OFFERINGS_OUTCOMES.includes(body.offerings as OfferingsOutcome)) {
    throw new ApiError(400, "invalid_request", "offerings is required.");
  }
  const platform = textField(body.platform, 16);
  return {
    appUserId,
    phase: body.phase as PaywallPhase,
    sdkKeyPresent: body.sdkKeyPresent,
    offerings: body.offerings as OfferingsOutcome,
    hung: body.hung === true,
    currentOfferingId: textField(body.currentOfferingId, 64),
    presentedOfferingId: textField(body.presentedOfferingId, 64),
    packages: packagesFrom(body.packages),
    errorCode: textField(body.errorCode, 64),
    errorName: textField(body.errorName, 64),
    appVersion: textField(body.appVersion, 32),
    nativeAppVersion: textField(body.nativeAppVersion, 32),
    nativeBuild: textField(body.nativeBuild, 16),
    updateId: textField(body.updateId, 80),
    runtimeVersion: textField(body.runtimeVersion, 64),
    channel: textField(body.channel, 32),
    embeddedLaunch: boolOrNull(body.embeddedLaunch),
    platform: platform === "ios" || platform === "android" || platform === "other" ? platform : "",
    placement: eventPlacement(body.placement),
  };
}

function keepText(next: string, previous: string): string {
  return next || previous;
}

function mergeRow(existing: StoredRow | null, event: SanitizedEvent, freeUses: number | null, now: string): StoredRow {
  const seen: SeenToken[] = [];
  const push = (token: SeenToken) => {
    if (!seen.includes(token)) seen.push(token);
  };
  for (const token of existing?.seen ?? []) {
    if (SEEN_TOKENS.includes(token)) push(token);
  }
  push("opened");
  if (event.hung) push("pending");
  if (TERMINAL.has(event.offerings)) push(event.offerings);

  const incomingTerminal = TERMINAL.has(event.offerings);
  const keepOutcome = !incomingTerminal && existing != null && TERMINAL.has(existing.offerings);
  const offerings = keepOutcome && existing ? existing.offerings : event.offerings;

  let packages = existing?.packages ?? [];
  let currentOfferingId = existing?.currentOfferingId ?? "";
  let presentedOfferingId = existing?.presentedOfferingId ?? "";
  let errorCode = existing?.errorCode ?? "";
  let errorName = existing?.errorName ?? "";
  if (event.offerings === "loaded") {
    packages = event.packages;
    currentOfferingId = event.currentOfferingId;
    presentedOfferingId = event.presentedOfferingId;
  } else if (event.offerings === "empty" || event.offerings === "not_configured") {
    packages = [];
    currentOfferingId = event.currentOfferingId;
    presentedOfferingId = event.presentedOfferingId;
  }
  if (event.offerings === "failed" || event.offerings === "not_configured") {
    errorCode = event.errorCode;
    errorName = event.errorName;
  }

  const knownFree = freeUses != null && Number.isFinite(freeUses) && freeUses >= 0 ? Math.floor(freeUses) : null;
  const placements = placementsFrom(existing?.placements);
  if (event.placement && !placements.includes(event.placement)) placements.push(event.placement);

  return {
    appUserId: event.appUserId,
    appUserIdKind: classifyAppUserId(event.appUserId),
    sdkKeyPresent: existing ? existing.sdkKeyPresent && event.sdkKeyPresent : event.sdkKeyPresent,
    firstOpenedAt: existing?.firstOpenedAt || now,
    lastAt: now,
    opens: (existing?.opens ?? 0) + (event.phase === "opened" ? 1 : 0),
    offerings,
    hung: Boolean(existing?.hung) || event.hung,
    seen,
    currentOfferingId,
    presentedOfferingId,
    packages,
    errorCode,
    errorName,
    appVersion: keepText(event.appVersion, existing?.appVersion ?? ""),
    nativeAppVersion: keepText(event.nativeAppVersion, existing?.nativeAppVersion ?? ""),
    nativeBuild: keepText(event.nativeBuild, existing?.nativeBuild ?? ""),
    updateId: keepText(event.updateId, existing?.updateId ?? ""),
    runtimeVersion: keepText(event.runtimeVersion, existing?.runtimeVersion ?? ""),
    channel: keepText(event.channel, existing?.channel ?? ""),
    embeddedLaunch: event.embeddedLaunch != null ? event.embeddedLaunch : (existing?.embeddedLaunch ?? null),
    platform: keepText(event.platform, existing?.platform ?? ""),
    freeUses: knownFree != null ? knownFree : (existing?.freeUses ?? null),
    placements,
    keepFree: Boolean(existing?.keepFree) || event.phase === "keep_free",
  };
}

export function latestBucket(row: Pick<PaywallUserRow, "offerings" | "hung">): LatestBucket {
  if (row.offerings === "pending") return row.hung ? "pending" : "unreported";
  return row.offerings;
}

function membership(row: StoredRow): Set<CountKey> {
  const keys = new Set<CountKey>(["opened", LATEST_COUNT[latestBucket(row)]]);
  if (row.appUserIdKind === "local_fallback") keys.add("local_fallback");
  if (!row.sdkKeyPresent) keys.add("sdk_key_missing");
  if (row.freeUses != null && row.freeUses >= 3) {
    keys.add("free3");
    keys.add(FREE3_COUNT[latestBucket(row)]);
    if (row.appUserIdKind === "local_fallback") keys.add("free3_local_fallback");
    if (!row.sdkKeyPresent) keys.add("free3_sdk_key_missing");
  }
  for (const placement of placementsFrom(row.placements)) keys.add(placement);
  if (row.keepFree) keys.add("keep_free");
  return keys;
}

async function alignSets(day: string, idKey: string, row: StoredRow): Promise<void> {
  const member = membership(row);
  const commands: (string | number)[][] = [
    ["SADD", setKey(day, "ids"), idKey],
    ["EXPIRE", setKey(day, "ids"), RETENTION_SECONDS],
    ["SET", rowKey(day, idKey), JSON.stringify(row)],
    ["EXPIRE", rowKey(day, idKey), RETENTION_SECONDS],
  ];
  for (const name of COUNT_KEYS) {
    if (member.has(name)) {
      commands.push(["SADD", setKey(day, name), idKey]);
      commands.push(["EXPIRE", setKey(day, name), RETENTION_SECONDS]);
    } else {
      commands.push(["SREM", setKey(day, name), idKey]);
    }
  }
  await kv().pipeline(commands);
}

function isRow(value: unknown): value is StoredRow {
  if (!value || typeof value !== "object") return false;
  const row = value as StoredRow;
  return typeof row.appUserId === "string"
    && APP_USER_ID_KINDS.includes(row.appUserIdKind)
    && OFFERINGS_OUTCOMES.includes(row.offerings);
}

async function freeUsesFor(appUserId: string): Promise<number | null> {
  try {
    const value = await freeUsesReader(appUserId);
    if (value == null || !Number.isFinite(value) || value < 0) return null;
    return Math.floor(value);
  } catch {
    return null;
  }
}

export async function handlePaywallLoad(req: Incoming): Promise<Outgoing> {
  if (req.method !== "POST") return fail(405, "invalid_request", "Use POST.");
  try {
    ensureRedis();
    const event = eventFrom(asRecord(req.body));
    await allowBucket("paywall", event.appUserId, limitFromEnv("PAYWALL_LOG_RATE_LIMIT_PER_MINUTE", 30));
    const day = dayStamp();
    const idKey = userKey(event.appUserId);
    const [existing, freeUses] = await Promise.all([
      readJson<StoredRow | null>(rowKey(day, idKey), null),
      freeUsesFor(event.appUserId),
    ]);
    const row = mergeRow(isRow(existing) ? existing : null, event, freeUses, new Date().toISOString());
    await alignSets(day, idKey, row);
    return ok({ stored: true });
  } catch (error) {
    return catchApi(error, "Could not store the paywall log.");
  }
}

export async function readPaywallCountsByDay(days: string[]): Promise<PaywallDayCounts[]> {
  if (days.length === 0) return [];
  const keys: string[] = [];
  for (const day of days) {
    for (const name of COUNT_KEYS) keys.push(setKey(day, name));
  }
  const values = await kv().pipeline(keys.map((key) => ["SCARD", key]));
  return days.map((_, index) => {
    const counts = emptyPaywallCounts();
    COUNT_KEYS.forEach((name, nameIndex) => {
      counts[COUNT_FIELD[name]] = asCount(values[index * COUNT_KEYS.length + nameIndex]);
    });
    return counts;
  });
}

export interface PaywallUserFilter {
  offerings: LatestBucket | "";
  seen: SeenToken | "";
  freeUsesMin: number | null;
  placement: PaywallPlacement | "";
}

export function paywallUserFilter(input: { offerings: string; seen: string; freeUsesMin: string; placement?: string }): PaywallUserFilter {
  const offerings = input.offerings.trim();
  if (offerings && !LATEST_BUCKETS.includes(offerings as LatestBucket)) {
    throw new ApiError(400, "invalid_request", "offerings filter is not a known outcome.");
  }
  const seen = input.seen.trim();
  if (seen && !SEEN_TOKENS.includes(seen as SeenToken)) {
    throw new ApiError(400, "invalid_request", "seen filter is not a known outcome.");
  }
  const rawMin = input.freeUsesMin.trim();
  if (rawMin && !/^\d{1,4}$/.test(rawMin)) {
    throw new ApiError(400, "invalid_request", "freeUsesMin must be a number.");
  }
  const placement = (input.placement ?? "").trim();
  if (placement && !PAYWALL_PLACEMENTS.includes(placement as PaywallPlacement)) {
    throw new ApiError(400, "invalid_request", "placement filter is not a known placement.");
  }
  return {
    offerings: offerings as LatestBucket | "",
    seen: seen as SeenToken | "",
    freeUsesMin: rawMin ? Number(rawMin) : null,
    placement: placement as PaywallPlacement | "",
  };
}

function matches(row: PaywallUserRow, filter: PaywallUserFilter): boolean {
  if (filter.offerings && latestBucket(row) !== filter.offerings) return false;
  if (filter.seen && !row.seen.includes(filter.seen)) return false;
  if (filter.freeUsesMin != null && (row.freeUses == null || row.freeUses < filter.freeUsesMin)) return false;
  if (filter.placement && !placementsFrom(row.placements).includes(filter.placement)) return false;
  return true;
}

export async function readPaywallUsers(day: string, filter: PaywallUserFilter): Promise<{ users: PaywallUserRow[]; truncated: boolean }> {
  const members = await kv().command(["SMEMBERS", setKey(day, "ids")]);
  const ids = Array.isArray(members) ? members.map((item) => String(item)).slice(0, 2000) : [];
  if (ids.length === 0) return { users: [], truncated: false };
  const values = await kv().pipeline(ids.map((id) => ["GET", rowKey(day, id)]));
  const users: PaywallUserRow[] = [];
  for (const value of values) {
    if (typeof value !== "string") continue;
    try {
      const parsed = JSON.parse(value) as unknown;
      if (!isRow(parsed)) continue;
      if (!matches(parsed, filter)) continue;
      users.push({ ...parsed, placements: placementsFrom(parsed.placements), keepFree: parsed.keepFree === true });
    } catch {
      // Skip a corrupt row.
    }
  }
  users.sort((a, b) => (a.lastAt < b.lastAt ? 1 : a.lastAt > b.lastAt ? -1 : 0));
  return { users: users.slice(0, USER_CAP), truncated: users.length > USER_CAP };
}
