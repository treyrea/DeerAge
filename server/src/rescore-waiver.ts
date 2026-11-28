/**
 * One follow-up analysis for the same hunter and the same finished scan.
 * The follow-up has to be the same photo (a coarse fingerprint), within a few
 * hours, and it can be used once. A missing ticket, another hunter, a new
 * photo, or a second try charges as a normal scan.
 * Paid subscribers never claim this. Their fair-use count is unchanged.
 */

import { kv, readJson } from "./kv.js";

/** Long enough to score the buck he just aged. Short enough that it is not a bank of free scans. */
export const FOLLOW_UP_TTL_MS = 6 * 60 * 60 * 1000;
export const FOLLOW_UP_TTL_SECONDS = FOLLOW_UP_TTL_MS / 1000;
/** Same photo, re-encoded, stays under this. A different picture does not. */
export const FINGERPRINT_MAX_DISTANCE = 10;

interface FollowUpTicket {
  appUserId: string;
  imageHashes: string[];
  expiresAt: number;
  used: boolean;
}

function ticketKey(jobId: string): string {
  return `deerage:rescore:${jobId}`;
}

export function isScoreJobId(value: unknown): value is string {
  return typeof value === "string" && /^job_[a-f0-9]{8,32}$/.test(value);
}

export function fingerprintDistance(left: string, right: string): number | null {
  if (!/^[0-9a-f]{16}$/.test(left) || !/^[0-9a-f]{16}$/.test(right)) return null;
  let distance = 0;
  for (let i = 0; i < 16; i += 1) {
    let bits = Number.parseInt(left[i] ?? "", 16) ^ Number.parseInt(right[i] ?? "", 16);
    while (bits) {
      distance += bits & 1;
      bits >>= 1;
    }
  }
  return distance;
}

/** Every follow-up photo has to look like one of the original photos. */
export function fingerprintsCover(stored: string[], incoming: string[], max = FINGERPRINT_MAX_DISTANCE): boolean {
  if (stored.length === 0 || incoming.length === 0) return false;
  return incoming.every((hash) => stored.some((saved) => {
    const distance = fingerprintDistance(saved, hash);
    return distance != null && distance <= max;
  }));
}

function cleanHashes(hashes: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const hash of hashes) {
    if (!/^[0-9a-f]{16}$/.test(hash) || seen.has(hash)) continue;
    seen.add(hash);
    out.push(hash);
    if (out.length >= 4) break;
  }
  return out;
}

export async function saveFollowUpTicket(input: {
  jobId: string;
  appUserId: string;
  imageHashes: string[];
  now?: number;
}): Promise<void> {
  if (!isScoreJobId(input.jobId) || !input.appUserId) return;
  const imageHashes = cleanHashes(input.imageHashes);
  if (imageHashes.length === 0) return;
  const now = input.now ?? Date.now();
  const ticket: FollowUpTicket = {
    appUserId: input.appUserId,
    imageHashes,
    expiresAt: now + FOLLOW_UP_TTL_MS,
    used: false,
  };
  try {
    await kv().command(["SET", ticketKey(input.jobId), JSON.stringify(ticket), "EX", FOLLOW_UP_TTL_SECONDS]);
  } catch {
    // No ticket means the follow-up charges. That is the closed direction.
  }
}

/** True only the first time this hunter follows up this scan with the same photo. */
export async function claimFollowUpWaiver(input: {
  jobId: string;
  appUserId: string;
  imageHashes: string[];
  now?: number;
}): Promise<boolean> {
  if (!isScoreJobId(input.jobId) || !input.appUserId) return false;
  const incoming = cleanHashes(input.imageHashes);
  if (incoming.length === 0) return false;
  const lockKey = `${ticketKey(input.jobId)}:lock`;
  let tookLock = false;
  try {
    const ticket = await readJson<FollowUpTicket | null>(ticketKey(input.jobId), null);
    const now = input.now ?? Date.now();
    if (!ticket || ticket.used || ticket.appUserId !== input.appUserId) return false;
    if (typeof ticket.expiresAt !== "number" || ticket.expiresAt <= now) return false;
    if (!fingerprintsCover(ticket.imageHashes ?? [], incoming)) return false;
    const ttl = Math.max(60, Math.ceil((ticket.expiresAt - now) / 1000));
    const locked = await kv().command(["SET", lockKey, "1", "NX", "EX", ttl]);
    if (locked !== "OK") return false;
    tookLock = true;
    const next: FollowUpTicket = { ...ticket, used: true };
    await kv().command(["SET", ticketKey(input.jobId), JSON.stringify(next), "EX", ttl]);
    return true;
  } catch {
    if (tookLock) await kv().command(["DEL", lockKey]).catch(() => undefined);
    return false;
  }
}

/** A failed follow-up gives the free pass back. A finished one keeps it used. */
export async function releaseFollowUpWaiver(jobId: string): Promise<void> {
  if (!isScoreJobId(jobId)) return;
  try {
    const ticket = await readJson<FollowUpTicket | null>(ticketKey(jobId), null);
    if (!ticket) return;
    const now = Date.now();
    if (typeof ticket.expiresAt === "number" && ticket.expiresAt <= now) return;
    const ttl = typeof ticket.expiresAt === "number"
      ? Math.max(60, Math.ceil((ticket.expiresAt - now) / 1000))
      : FOLLOW_UP_TTL_SECONDS;
    await kv().command(["DEL", `${ticketKey(jobId)}:lock`]);
    await kv().command(["SET", ticketKey(jobId), JSON.stringify({ ...ticket, used: false }), "EX", ttl]);
  } catch {
    // The pass stays used. The next try charges.
  }
}
