/**
 * Bounded offline telemetry queue.
 * Pure logic: no storage, no network, no native modules.
 * A failure here must not change a scan, a purchase, or the aging guide.
 */

export const QUEUE_LIMIT = 40;
export const FLUSH_BATCH = 20;

export const FAILURE_KINDS = ["scan", "score", "paywall", "purchase"] as const;
export type FailureKind = (typeof FAILURE_KINDS)[number];

export const EVENT_KINDS = [...FAILURE_KINDS, "guide_open", "guide_session"] as const;
export type EventKind = (typeof EVENT_KINDS)[number];

export const ACCESS_BANDS = ["entitled", "free", "exhausted", "unknown"] as const;
export type AccessBand = (typeof ACCESS_BANDS)[number];

export type TransportReason = "network" | "timeout";

export interface OfflineEvent {
  id: string;
  at: string;
  kind: EventKind;
  reason: TransportReason | "open" | "session";
  access: AccessBand;
  traits: number;
  ageClass: string;
  appVersion: string;
  updateId: string;
  runtimeVersion: string;
  platform: string;
}

export interface QueueState {
  events: OfflineEvent[];
  /** Id of the guide session event still waiting in this queue. */
  guideSessionId: string;
}

export function emptyQueue(): QueueState {
  return { events: [], guideSessionId: "" };
}

const ID_RE = /^[A-Za-z0-9]{8,40}$/;
const TOKEN_RE = /^[A-Za-z0-9_.:$+-]+$/;

export function newEventId(now = Date.now(), rand = Math.random()): string {
  const time = Math.max(0, Math.floor(now)).toString(36);
  const noise = Math.floor(Math.abs(rand) * 36 ** 6).toString(36).padStart(6, "0");
  return `e${time}${noise}`.slice(0, 40);
}

export function clipToken(value: unknown, max: number): string {
  const text = typeof value === "string" ? value.trim().slice(0, max) : "";
  if (!text || !TOKEN_RE.test(text)) return "";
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

/** Age labels from the guide, such as 3.5, 3.5-4.5, or 5.5+. Anything else is blank. */
export function guideAgeToken(value: unknown): string {
  if (typeof value !== "string") return "";
  const text = value.replace(/[–—]/g, "-").replace(/\s+/g, "").trim();
  if (!/^[0-9][0-9.+-]{0,15}$/.test(text)) return "";
  return text;
}

export function traitCount(value: unknown): number {
  const parsed = typeof value === "number" ? value : typeof value === "string" ? Number(value) : 0;
  if (!Number.isFinite(parsed) || parsed <= 0) return 0;
  return Math.min(6, Math.floor(parsed));
}

export function accessBand(input: { entitled?: boolean; canStart?: boolean } | null | undefined): AccessBand {
  if (!input) return "unknown";
  if (input.entitled === true) return "entitled";
  if (input.canStart === true) return "free";
  if (input.entitled === false && input.canStart === false) return "exhausted";
  return "unknown";
}

function textOf(value: unknown): string {
  if (typeof value === "string") return value.trim();
  if (typeof value === "number" && Number.isFinite(value)) return String(Math.trunc(value));
  return "";
}

function classifyCode(value: string): "network" | "timeout" | "cancel" | null {
  const compact = value.toLowerCase().replace(/[^a-z0-9]/g, "");
  if (!compact) return null;
  if (compact.includes("cancel")) return "cancel";
  if (compact.includes("timeout") || compact.includes("timedout")) return "timeout";
  if (compact === "10" || compact === "35" || compact.includes("network") || compact.includes("offline")) return "network";
  return null;
}

function classifyText(value: string): "network" | "timeout" | "cancel" | null {
  const text = value.toLowerCase();
  if (!text) return null;
  if (/cancel/.test(text) && !/network|offline|timeout|timed out|internet/.test(text)) return "cancel";
  if (/timed out|time out|timeout|timedout/.test(text)) return "timeout";
  if (/network request failed|failed to fetch|network|offline|internet|unreachable|not connected|enotfound|econnrefused|econnreset/.test(text)) {
    return "network";
  }
  return null;
}

/**
 * Network, unreachable, or a request timeout.
 * A cancelled purchase is not a miss. Quota, a slow finished job, and other
 * server results are not either, unless the code or message says the transport failed.
 */
export function connectivityReason(error: unknown): TransportReason | null {
  if (error == null) return null;
  if (typeof error === "string" || typeof error === "number") {
    const kind = classifyCode(textOf(error)) ?? classifyText(textOf(error));
    return kind === "network" || kind === "timeout" ? kind : null;
  }
  if (typeof error !== "object") return null;
  const record = error as Record<string, unknown>;
  if (record.userCancelled === true) return null;
  const name = textOf(record.name);
  if (name === "AbortError" || name === "TimeoutError") return "timeout";
  const userInfo = record.userInfo && typeof record.userInfo === "object"
    ? record.userInfo as Record<string, unknown>
    : {};
  const codes = [record.code, record.readableErrorCode, record.errorCode, userInfo.readableErrorCode, userInfo.code];
  let transport: TransportReason | null = null;
  for (const code of codes) {
    const kind = classifyCode(textOf(code));
    if (kind === "cancel") return null;
    if (kind === "timeout") return "timeout";
    if (kind === "network") transport = "network";
  }
  if (transport) return transport;
  const message = textOf(record.message) || textOf(record.underlyingErrorMessage);
  const fromMessage = classifyText(message);
  if (fromMessage === "network" || fromMessage === "timeout") return fromMessage;
  return null;
}

/**
 * Reason to record when fetch itself throws.
 * Call this only from that catch. A slow job that already returned is a different error.
 */
export function transportFailureReason(error: unknown): TransportReason {
  return connectivityReason(error) === "timeout" ? "timeout" : "network";
}

/** Hung offerings are a timeout. Other paywall failures count only when the transport failed. */
export function paywallMissReason(input: { hung?: boolean; error?: unknown; errorCode?: string }): TransportReason | null {
  if (input.hung) return "timeout";
  return connectivityReason(input.error) ?? connectivityReason(input.errorCode ?? "");
}

function isKind(value: unknown): value is EventKind {
  return typeof value === "string" && (EVENT_KINDS as readonly string[]).includes(value);
}

function reasonFits(kind: EventKind, reason: unknown): reason is OfflineEvent["reason"] {
  if (kind === "guide_open") return reason === "open";
  if (kind === "guide_session") return reason === "session";
  return reason === "network" || reason === "timeout";
}

export function sanitizeEvent(value: unknown): OfflineEvent | null {
  if (!value || typeof value !== "object") return null;
  const row = value as Record<string, unknown>;
  const id = textOf(row.id);
  if (!ID_RE.test(id)) return null;
  if (!isKind(row.kind) || !reasonFits(row.kind, row.reason)) return null;
  const access = (ACCESS_BANDS as readonly string[]).includes(String(row.access))
    ? row.access as AccessBand
    : "unknown";
  const platform = row.platform === "ios" || row.platform === "android" || row.platform === "other" ? row.platform : "";
  return {
    id,
    at: typeof row.at === "string" ? row.at.trim().slice(0, 40) : "",
    kind: row.kind,
    reason: row.reason,
    access,
    traits: traitCount(row.traits),
    ageClass: guideAgeToken(row.ageClass),
    appVersion: clipToken(row.appVersion, 32),
    updateId: clipToken(row.updateId, 80),
    runtimeVersion: clipToken(row.runtimeVersion, 64),
    platform,
  };
}

export function parseQueue(raw: string | null | undefined): QueueState {
  if (!raw) return emptyQueue();
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== "object") return emptyQueue();
    const row = parsed as { events?: unknown; guideSessionId?: unknown };
    const source = Array.isArray(row.events) ? row.events.slice(-200) : [];
    const events: OfflineEvent[] = [];
    for (const item of source) {
      const event = sanitizeEvent(item);
      if (event) events.push(event);
    }
    const tail = events.slice(-QUEUE_LIMIT);
    const guideSessionId = textOf(row.guideSessionId);
    const kept = ID_RE.test(guideSessionId) && tail.some((event) => event.id === guideSessionId) ? guideSessionId : "";
    return { events: tail, guideSessionId: kept };
  } catch {
    return emptyQueue();
  }
}

export function serializeQueue(state: QueueState): string {
  return JSON.stringify({ events: state.events, guideSessionId: state.guideSessionId });
}

export function appendEvent(state: QueueState, event: OfflineEvent, limit = QUEUE_LIMIT): QueueState {
  const cap = Math.max(1, Math.floor(limit) || QUEUE_LIMIT);
  const events = state.events.filter((item) => item.id !== event.id);
  events.push(event);
  const trimmed = events.length > cap ? events.slice(events.length - cap) : events;
  const guideSessionId = trimmed.some((item) => item.id === state.guideSessionId) ? state.guideSessionId : "";
  return { events: trimmed, guideSessionId };
}

export function beginGuideVisit(state: QueueState, openEvent: OfflineEvent): QueueState {
  return appendEvent({ ...state, guideSessionId: "" }, openEvent);
}

/** One session marker per visit. Later trait or age updates replace that marker until it flushes. */
export function enqueueGuideSession(state: QueueState, event: OfflineEvent): QueueState {
  if (event.kind !== "guide_session") return state;
  if (event.traits <= 0 && !event.ageClass) return state;
  const existingId = state.guideSessionId;
    if (existingId) {
    const index = state.events.findIndex((item) => item.id === existingId && item.kind === "guide_session");
    const current = index >= 0 ? state.events[index] : undefined;
    if (current) {
      if (current.traits === event.traits && current.ageClass === event.ageClass) return state;
      const events = state.events.slice();
      events[index] = {
        ...current,
        traits: event.traits,
        ageClass: event.ageClass,
        at: event.at || current.at,
      };
      return { ...state, events };
    }
  }
  const appended = appendEvent(state, event);
  return { ...appended, guideSessionId: event.id };
}

export function applyFlushResult(state: QueueState, ids: readonly string[]): QueueState {
  if (ids.length === 0) return state;
  const gone = new Set(ids);
  const events = state.events.filter((event) => !gone.has(event.id));
  const guideSessionId = events.some((event) => event.id === state.guideSessionId) ? state.guideSessionId : "";
  return { events, guideSessionId };
}

function idList(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const ids: string[] = [];
  for (const item of value) {
    if (typeof item !== "string") continue;
    const id = item.trim();
    if (!ID_RE.test(id) || ids.includes(id)) continue;
    ids.push(id);
  }
  return ids;
}

/** Ids the client may remove. A transport failure, 404, or 429 removes nothing. */
export function flushDecision(status: number, body: unknown): { clear: boolean; ids: string[] } {
  if (!body || typeof body !== "object") return { clear: false, ids: [] };
  const row = body as { accepted?: unknown; dropped?: unknown };
  const accepted = idList(row.accepted);
  const dropped = idList(row.dropped);
  if (status === 200 && (accepted.length > 0 || dropped.length > 0)) {
    return { clear: true, ids: [...accepted, ...dropped] };
  }
  if (status === 400 && dropped.length > 0) return { clear: true, ids: dropped };
  return { clear: false, ids: [] };
}

export interface FlushTransport {
  load: () => Promise<string | null>;
  save: (raw: string) => Promise<void>;
  post: (body: { appUserId: string; events: OfflineEvent[] }) => Promise<{ status: number; body: unknown } | null>;
  appUserId: () => Promise<string>;
}

/** Posts the oldest batch. Saves only after the server names the ids it accepted or refused. */
export async function flushQueue(transport: FlushTransport): Promise<void> {
  let raw: string | null = null;
  try {
    raw = await transport.load();
  } catch {
    return;
  }
  const state = parseQueue(raw);
  if (state.events.length === 0) {
    if (raw && raw !== serializeQueue(emptyQueue())) {
      try {
        await transport.save(serializeQueue(emptyQueue()));
      } catch {
        // Unreadable storage can wait. The next record replaces it.
      }
    }
    return;
  }
  let appUserId = "";
  try {
    appUserId = (await transport.appUserId()).trim();
  } catch {
    appUserId = "";
  }
  if (!appUserId) return;
  const batch = state.events.slice(0, FLUSH_BATCH);
  let response: { status: number; body: unknown } | null = null;
  try {
    response = await transport.post({ appUserId, events: batch });
  } catch {
    response = null;
  }
  if (!response) return;
  const decision = flushDecision(response.status, response.body);
  if (!decision.clear) return;
  const next = applyFlushResult(state, decision.ids);
  try {
    await transport.save(serializeQueue(next));
  } catch {
    // The server already has the batch. A retry is deduped by event id.
  }
}
