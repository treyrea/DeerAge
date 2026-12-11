/**
 * Return-visit paywall. A hunter who has used all 3 free scans, and has no
 * active subscription, Season Pass, or other paid entitlement, sees it once
 * when they reopen the app at least a day after that limit.
 * Caps live on the phone: at most once every 48 hours, and at most 3 times.
 */

import { FREE_LIFETIME_ANALYSES, type PaywallResultSummary } from "./products";
import { paywallMoment } from "./paywall-offer";

export const RETURN_VISIT_WAIT_MS = 24 * 60 * 60 * 1000;
export const RETURN_VISIT_GAP_MS = 48 * 60 * 60 * 1000;
export const RETURN_VISIT_MAX_SHOWS = 3;
export const RETURN_VISIT_DISMISS = "Not now";
export const RETURN_VISIT_REASON = "return_visit";

export interface ReturnVisitInput {
  /** Active subscription, Season Pass, or any other paid entitlement. */
  entitled: boolean;
  /** Free scans still on the counter. Null means the count is unknown. */
  remainingFree: number | null;
  /** Weekend Pack balance. Those scans mean they are not at the free-scan wall. */
  scanCredits?: number;
  /** When the 3-scan limit was hit, or the last free scan when that is all we stored. */
  limitAt: number | null;
  lastShownAt: number | null;
  shownCount: number;
  now: number;
}

export function shouldShowReturnVisitPaywall(input: ReturnVisitInput): boolean {
  if (input.entitled) return false;
  const credits = input.scanCredits ?? 0;
  if (!Number.isFinite(credits) || credits > 0) return false;
  if (input.remainingFree == null || !Number.isFinite(input.remainingFree) || input.remainingFree > 0) return false;
  if (input.limitAt == null || !Number.isFinite(input.limitAt)) return false;
  if (!Number.isFinite(input.now) || input.now - input.limitAt < RETURN_VISIT_WAIT_MS) return false;
  const shown = Number.isFinite(input.shownCount) ? input.shownCount : RETURN_VISIT_MAX_SHOWS;
  if (shown >= RETURN_VISIT_MAX_SHOWS) return false;
  if (
    input.lastShownAt != null
    && Number.isFinite(input.lastShownAt)
    && input.now - input.lastShownAt < RETURN_VISIT_GAP_MS
  ) return false;
  return true;
}

export function nextScanLimitTimes(input: {
  entitled: boolean;
  previousUsed: number;
  remaining: number | null;
  scanCredits: number;
  freeLimitAt: number | null;
  lastFreeScanAt: number | null;
  now: number;
  freeLifetime?: number;
}): { freeLimitAt: number | null; lastFreeScanAt: number | null } {
  if (input.remaining == null || !Number.isFinite(input.remaining)) {
    return { freeLimitAt: input.freeLimitAt, lastFreeScanAt: input.lastFreeScanAt };
  }
  const total = input.freeLifetime ?? FREE_LIFETIME_ANALYSES;
  const safeTotal = Number.isFinite(total) && total > 0 ? Math.floor(total) : FREE_LIFETIME_ANALYSES;
  const remaining = Math.max(0, Math.min(safeTotal, Math.floor(input.remaining)));
  const used = safeTotal - remaining;
  const previous = Number.isFinite(input.previousUsed) ? Math.max(0, Math.floor(input.previousUsed)) : 0;
  let lastFreeScanAt = input.lastFreeScanAt;
  if (used > previous && Number.isFinite(input.now)) lastFreeScanAt = input.now;
  if (remaining > 0) return { freeLimitAt: null, lastFreeScanAt };
  const credits = Number.isFinite(input.scanCredits) ? input.scanCredits : 0;
  if (input.entitled || credits > 0) {
    return { freeLimitAt: input.freeLimitAt, lastFreeScanAt };
  }
  const freeLimitAt = input.freeLimitAt ?? lastFreeScanAt ?? (Number.isFinite(input.now) ? input.now : null);
  return { freeLimitAt, lastFreeScanAt };
}

/**
 * First time we notice an already-exhausted hunter with no stored clock.
 * Stamp now so this reopen cannot skip the 24 hour wait.
 */
export function stampMissingLimit(input: {
  entitled: boolean;
  remainingFree: number;
  scanCredits: number;
  freeLimitAt: number | null;
  lastFreeScanAt: number | null;
  now: number;
}): number | null {
  if (input.freeLimitAt != null && Number.isFinite(input.freeLimitAt)) return input.freeLimitAt;
  if (input.entitled) return null;
  if (!Number.isFinite(input.remainingFree) || input.remainingFree > 0) return null;
  if (!Number.isFinite(input.scanCredits) || input.scanCredits > 0) return null;
  if (input.lastFreeScanAt != null && Number.isFinite(input.lastFreeScanAt)) return input.lastFreeScanAt;
  if (!Number.isFinite(input.now)) return null;
  return input.now;
}

export interface LocalDeerFallback {
  imageUri?: string | null;
  ageLabel?: string | null;
  call?: string | null;
  score?: number | null;
  confidence?: number | null;
}

/** Stored moment first. The newest saved scan fills in when that moment is missing. */
export function lastLocalDeer(input: {
  moment: PaywallResultSummary | null | undefined;
  fallback: LocalDeerFallback | null;
}): PaywallResultSummary | null {
  const moment = input.moment;
  if (moment && (moment.imageUri?.trim() || moment.headline?.trim() || moment.call?.trim())) {
    return moment;
  }
  if (!input.fallback) return null;
  return paywallMoment(input.fallback);
}

/** Season Pass stays the selected card. A missing deer still opens the paywall. */
export function returnVisitPresentation(summary: PaywallResultSummary | null): {
  selected: "season";
  summary: PaywallResultSummary | null;
} {
  return { selected: "season", summary };
}
