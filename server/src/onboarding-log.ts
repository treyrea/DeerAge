/**
 * One row per app user id per day for the onboarding funnel.
 * Daily counts on /api/admin/metrics have no user ids.
 * A missed write must not block the camera. The app does not wait on this route.
 */

import {
  GOAL_TOKENS,
  REGION_TOKENS,
  STATE_TOKENS,
  isOnboardingAction,
  isOnboardingStep,
  type DefaultFlag,
  type OnboardingAction,
  type OnboardingStep,
} from "../../shared/onboarding-log.js";
import { allowBucket, ensureRedis, kv, readJson } from "./kv.js";
import { dayStamp } from "./limits.js";
import { ApiError, asRecord, catchApi, fail, limitFromEnv, ok, requireAppUserId, userKey, type Incoming, type Outgoing } from "./wire.js";

const RETENTION_SECONDS = 100 * 24 * 60 * 60;

const COUNT_KEYS = [
  "home_viewed",
  "home_continued",
  "goal_viewed",
  "goal_continued",
  "sample_viewed",
  "sample_continued",
  "completed",
  "state_kept",
  "state_changed",
  "region_kept",
  "region_changed",
  "goal_kept",
  "goal_changed",
] as const;

type CountKey = (typeof COUNT_KEYS)[number];

export interface OnboardingStepCounts {
  viewed: number;
  continued: number;
}

export interface OnboardingDefaultCounts {
  kept: number;
  changed: number;
}

export interface OnboardingFunnel {
  steps: {
    home: OnboardingStepCounts;
    goal: OnboardingStepCounts;
    sample: OnboardingStepCounts;
  };
  completed: number;
  defaults: {
    state: OnboardingDefaultCounts;
    region: OnboardingDefaultCounts;
    goal: OnboardingDefaultCounts;
  };
}

export interface OnboardingUserRow {
  appUserId: string;
  viewed: OnboardingStep[];
  continued: OnboardingStep[];
  completed: boolean;
  state: string;
  region: string;
  goal: string;
  stateDefault: DefaultFlag | "";
  regionDefault: DefaultFlag | "";
  goalDefault: DefaultFlag | "";
  firstAt: string;
  lastAt: string;
}

const COUNT_FIELD: Record<CountKey, { step?: OnboardingStep; kind: "viewed" | "continued" | "completed" | "kept" | "changed"; question?: "state" | "region" | "goal" }> = {
  home_viewed: { step: "home", kind: "viewed" },
  home_continued: { step: "home", kind: "continued" },
  goal_viewed: { step: "goal", kind: "viewed" },
  goal_continued: { step: "goal", kind: "continued" },
  sample_viewed: { step: "sample", kind: "viewed" },
  sample_continued: { step: "sample", kind: "continued" },
  completed: { kind: "completed" },
  state_kept: { kind: "kept", question: "state" },
  state_changed: { kind: "changed", question: "state" },
  region_kept: { kind: "kept", question: "region" },
  region_changed: { kind: "changed", question: "region" },
  goal_kept: { kind: "kept", question: "goal" },
  goal_changed: { kind: "changed", question: "goal" },
};

export function emptyOnboardingCounts(): OnboardingFunnel {
  const step = (): OnboardingStepCounts => ({ viewed: 0, continued: 0 });
  const flag = (): OnboardingDefaultCounts => ({ kept: 0, changed: 0 });
  return {
    steps: { home: step(), goal: step(), sample: step() },
    completed: 0,
    defaults: { state: flag(), region: flag(), goal: flag() },
  };
}

function setKey(day: string, name: string): string {
  return `deerage:onboarding:${day}:${name}`;
}

function rowKey(day: string, idKey: string): string {
  return `deerage:onboarding:${day}:row:${idKey}`;
}

function asCount(value: unknown): number {
  const parsed = typeof value === "number" ? value : typeof value === "string" ? Number(value) : 0;
  if (!Number.isFinite(parsed) || parsed <= 0) return 0;
  return Math.floor(parsed);
}

function token(value: unknown, allowed: readonly string[]): string | undefined {
  if (typeof value !== "string") return undefined;
  const text = value.trim();
  return allowed.includes(text) ? text : undefined;
}

function flag(value: unknown): DefaultFlag | undefined {
  if (value === "kept" || value === "changed") return value;
  return undefined;
}

function stepsFrom(value: unknown): OnboardingStep[] {
  if (!Array.isArray(value)) return [];
  const found: OnboardingStep[] = [];
  for (const item of value) {
    if (isOnboardingStep(item) && !found.includes(item)) found.push(item);
  }
  return found;
}

function flagFrom(value: unknown): DefaultFlag | "" {
  return value === "kept" || value === "changed" ? value : "";
}

interface SanitizedEvent {
  appUserId: string;
  action: OnboardingAction;
  step: OnboardingStep | "";
  state?: string;
  region?: string;
  goal?: string;
  stateDefault?: DefaultFlag;
  regionDefault?: DefaultFlag;
  goalDefault?: DefaultFlag;
}

function eventFrom(body: Record<string, unknown>): SanitizedEvent {
  const appUserId = requireAppUserId(body.appUserId);
  if (!isOnboardingAction(body.action)) {
    throw new ApiError(400, "invalid_request", "action is required.");
  }
  const step = isOnboardingStep(body.step) ? body.step : "";
  if ((body.action === "viewed" || body.action === "continued") && !step) {
    throw new ApiError(400, "invalid_request", "step is required.");
  }
  if (body.step != null && body.step !== "" && !step) {
    throw new ApiError(400, "invalid_request", "step is not a known onboarding step.");
  }
  return {
    appUserId,
    action: body.action,
    step,
    state: token(body.state, STATE_TOKENS),
    region: token(body.region, REGION_TOKENS),
    goal: token(body.goal, GOAL_TOKENS),
    stateDefault: flag(body.stateDefault),
    regionDefault: flag(body.regionDefault),
    goalDefault: flag(body.goalDefault),
  };
}

function mergeRow(existing: OnboardingUserRow | null, event: SanitizedEvent, now: string): OnboardingUserRow {
  const viewed = stepsFrom(existing?.viewed);
  const continued = stepsFrom(existing?.continued);
  if (event.action === "viewed" && event.step && !viewed.includes(event.step)) viewed.push(event.step);
  if (event.action === "continued" && event.step && !continued.includes(event.step)) continued.push(event.step);
  return {
    appUserId: event.appUserId,
    viewed,
    continued,
    completed: Boolean(existing?.completed) || event.action === "completed",
    state: event.state ?? existing?.state ?? "",
    region: event.region ?? existing?.region ?? "",
    goal: event.goal ?? existing?.goal ?? "",
    stateDefault: event.stateDefault ?? flagFrom(existing?.stateDefault),
    regionDefault: event.regionDefault ?? flagFrom(existing?.regionDefault),
    goalDefault: event.goalDefault ?? flagFrom(existing?.goalDefault),
    firstAt: existing?.firstAt || now,
    lastAt: now,
  };
}

function membership(row: OnboardingUserRow): Set<CountKey> {
  const keys = new Set<CountKey>();
  for (const step of row.viewed) keys.add(`${step}_viewed`);
  for (const step of row.continued) keys.add(`${step}_continued`);
  if (row.completed) keys.add("completed");
  if (row.stateDefault === "kept") keys.add("state_kept");
  if (row.stateDefault === "changed") keys.add("state_changed");
  if (row.regionDefault === "kept") keys.add("region_kept");
  if (row.regionDefault === "changed") keys.add("region_changed");
  if (row.goalDefault === "kept") keys.add("goal_kept");
  if (row.goalDefault === "changed") keys.add("goal_changed");
  return keys;
}

function isRow(value: unknown): value is OnboardingUserRow {
  if (!value || typeof value !== "object") return false;
  const row = value as OnboardingUserRow;
  return typeof row.appUserId === "string" && Array.isArray(row.viewed) && Array.isArray(row.continued);
}

async function alignSets(day: string, idKey: string, row: OnboardingUserRow): Promise<void> {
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

export async function handleOnboardingLog(req: Incoming): Promise<Outgoing> {
  if (req.method !== "POST") return fail(405, "invalid_request", "Use POST.");
  try {
    ensureRedis();
    const event = eventFrom(asRecord(req.body));
    await allowBucket("onboarding", event.appUserId, limitFromEnv("ONBOARDING_LOG_RATE_LIMIT_PER_MINUTE", 40));
    const day = dayStamp();
    const idKey = userKey(event.appUserId);
    const existing = await readJson<OnboardingUserRow | null>(rowKey(day, idKey), null);
    const row = mergeRow(isRow(existing) ? existing : null, event, new Date().toISOString());
    await alignSets(day, idKey, row);
    return ok({ stored: true });
  } catch (error) {
    return catchApi(error, "Could not store the onboarding log.");
  }
}

export async function readOnboardingCountsByDay(days: string[]): Promise<OnboardingFunnel[]> {
  if (days.length === 0) return [];
  const keys: string[] = [];
  for (const day of days) {
    for (const name of COUNT_KEYS) keys.push(setKey(day, name));
  }
  const values = await kv().pipeline(keys.map((key) => ["SCARD", key]));
  return days.map((_, index) => {
    const counts = emptyOnboardingCounts();
    COUNT_KEYS.forEach((name, nameIndex) => {
      const count = asCount(values[index * COUNT_KEYS.length + nameIndex]);
      const field = COUNT_FIELD[name];
      if (field.kind === "completed") {
        counts.completed = count;
        return;
      }
      if (field.kind === "viewed" || field.kind === "continued") {
        if (field.step) counts.steps[field.step][field.kind] = count;
        return;
      }
      if (field.question && (field.kind === "kept" || field.kind === "changed")) {
        counts.defaults[field.question][field.kind] = count;
      }
    });
    return counts;
  });
}

/** Stored choices for tests. The admin metrics response does not return these rows. */
export async function readOnboardingUsers(day: string): Promise<OnboardingUserRow[]> {
  const members = await kv().command(["SMEMBERS", setKey(day, "ids")]);
  const ids = Array.isArray(members) ? members.map((item) => String(item)) : [];
  if (ids.length === 0) return [];
  const values = await kv().pipeline(ids.map((id) => ["GET", rowKey(day, id)]));
  const users: OnboardingUserRow[] = [];
  for (const value of values) {
    if (typeof value !== "string") continue;
    try {
      const parsed = JSON.parse(value) as unknown;
      if (!isRow(parsed)) continue;
      users.push(parsed);
    } catch {
      // Skip a corrupt row.
    }
  }
  return users;
}
