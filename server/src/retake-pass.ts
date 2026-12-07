/**
 * One free retake after a weak-pose or low-confidence age.
 * A hard quality rejection already refunds the scan. This pass is only for
 * the next scan within 10 minutes of an age that was charged.
 * It skips the free-analysis counter. A pack credit is still spent first.
 */

import { kv, readJson } from "./kv.js";
import { userKey } from "./wire.js";

export const RETAKE_PASS_MS = 10 * 60 * 1000;
export const RETAKE_PASS_SECONDS = RETAKE_PASS_MS / 1000;

const WEAK_ANGLE = new Set([
  "QUARTERING",
  "QUARTERING_AWAY",
  "AWAY",
  "QUARTERING_TOWARD",
  "QUARTERING_TOWARDS",
  "TOWARD",
  "TOWARDS",
  "HEAD_ON",
  "HEADON",
  "FRONT",
  "REAR",
  "FROM_REAR",
]);
const HEAD_DOWN = new Set(["DOWN_FEEDING", "HEAD_DOWN", "DOWN"]);

export type FreeCharge = "credit" | "retake" | "free" | "quota";

interface RetakePass {
  expiresAt: number;
  used: boolean;
}

function token(value: unknown): string {
  return typeof value === "string" ? value.trim().toUpperCase().replace(/[\s-]+/g, "_") : "";
}

function passKey(appUserId: string): string {
  return `deerage:retake-free:${userKey(appUserId)}`;
}

function isWideRange(row: Record<string, unknown>): boolean {
  if (row.isRange === true) return true;
  const label = [row.ageLabel, row.ageClass].find((value) => typeof value === "string") as string | undefined;
  if (label && /\d+(?:\.\d+)?\s*[–-]\s*\d/.test(label)) return true;
  const low = Number(row.low ?? row.ageLow);
  const high = Number(row.high ?? row.ageHigh);
  return Number.isFinite(low) && Number.isFinite(high) && high - low >= 0.9;
}

/**
 * Same weak-pose and wide-range cases the phone asks to retake.
 * Confidence 0 and null are unreported. A percent does not qualify a read.
 * An unknown angle is not a weak pose.
 */
export function qualifiesForFreeRetake(result: unknown): boolean {
  if (!result || typeof result !== "object" || Array.isArray(result)) return false;
  const row = result as Record<string, unknown>;
  const years = Number(row.ageYears ?? row.estimatedAgeYears);
  const label = typeof row.ageClass === "string" ? row.ageClass.trim() : "";
  const ageLabel = typeof row.ageLabel === "string" ? row.ageLabel.trim() : "";
  if (!Number.isFinite(years) && !label && !ageLabel) return false;
  const angle = token(row.viewAngle);
  const head = token(row.headPosition);
  if (WEAK_ANGLE.has(angle) || HEAD_DOWN.has(head)) return true;
  return isWideRange(row);
}

/** Credit first. A claimed retake pass skips the free counter, even at zero left. */
export function nextFreeCharge(input: {
  spentCredit: boolean;
  claimedRetake: boolean;
  freeUsesRemaining: number;
}): FreeCharge {
  if (input.spentCredit) return "credit";
  if (input.claimedRetake) return "retake";
  if (input.freeUsesRemaining === 0) return "quota";
  return "free";
}

export async function saveRetakePass(appUserId: string, now = Date.now()): Promise<void> {
  if (!appUserId) return;
  const ticket: RetakePass = { expiresAt: now + RETAKE_PASS_MS, used: false };
  try {
    await kv().command(["SET", passKey(appUserId), JSON.stringify(ticket), "EX", RETAKE_PASS_SECONDS]);
  } catch {
    // No pass means the next scan counts. That is the closed direction.
  }
}

/** True only the first time this hunter uses the pass before it expires. */
export async function claimRetakePass(appUserId: string, now = Date.now()): Promise<boolean> {
  if (!appUserId) return false;
  const key = passKey(appUserId);
  const lockKey = `${key}:lock`;
  let tookLock = false;
  try {
    const ticket = await readJson<RetakePass | null>(key, null);
    if (!ticket || ticket.used) return false;
    if (typeof ticket.expiresAt !== "number" || ticket.expiresAt <= now) return false;
    const ttl = Math.max(30, Math.ceil((ticket.expiresAt - now) / 1000));
    const locked = await kv().command(["SET", lockKey, "1", "NX", "EX", ttl]);
    if (locked !== "OK") return false;
    tookLock = true;
    await kv().command(["SET", key, JSON.stringify({ ...ticket, used: true }), "EX", ttl]);
    return true;
  } catch {
    if (tookLock) await kv().command(["DEL", lockKey]).catch(() => undefined);
    return false;
  }
}

/** A rejected retake gives the pass back until the original window ends. */
export async function releaseRetakePass(appUserId: string, now = Date.now()): Promise<void> {
  if (!appUserId) return;
  try {
    const key = passKey(appUserId);
    const ticket = await readJson<RetakePass | null>(key, null);
    if (!ticket) return;
    if (typeof ticket.expiresAt !== "number" || ticket.expiresAt <= now) return;
    const ttl = Math.max(30, Math.ceil((ticket.expiresAt - now) / 1000));
    await kv().command(["DEL", `${key}:lock`]);
    await kv().command(["SET", key, JSON.stringify({ ...ticket, used: false }), "EX", ttl]);
  } catch {
    // The pass stays used. The next try counts.
  }
}
