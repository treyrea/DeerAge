import { useEffect } from "react";
import { requestTrackingAfterResult, type TrackingAskOutcome } from "../lib/metaAttribution";

/**
 * Apple's tracking prompt belongs on any finished result screen: a good
 * read, a range, a low-confidence call, or a failed one (no deer, a TV,
 * a rejection). It does not depend on a paywall photo summary. Skip only
 * before a result is up, and while the paywall is covering the result.
 */
export function shouldShowTrackingPrompt(
  onFinishedResult: boolean,
  pendingPaywall: boolean = false,
): boolean {
  return onFinishedResult && !pendingPaywall;
}

/** Wait so the result is read first. The prompt never covers it on arrival. */
export const TRACKING_PROMPT_DELAY_MS = 2500;
/** If iOS returns without showing the prompt, ask again this much later. */
export const TRACKING_RETRY_DELAY_MS = 3000;
/** Total asks per result screen, counting the first. */
export const TRACKING_MAX_ATTEMPTS = 3;

/**
 * Schedules the ask for a finished result that is on screen, retrying when
 * iOS did not show the prompt. Returns a canceller, or null when no result
 * is visible (launch, paywall pending).
 */
export function scheduleTrackingPrompt(
  resultVisible: boolean,
  ask: () => Promise<TrackingAskOutcome>,
  delayMs: number = TRACKING_PROMPT_DELAY_MS,
  retryMs: number = TRACKING_RETRY_DELAY_MS,
  maxAttempts: number = TRACKING_MAX_ATTEMPTS,
): (() => void) | null {
  if (!resultVisible) return null;
  let cancelled = false;
  let timer: ReturnType<typeof setTimeout> | null = null;

  const attempt = (n: number, wait: number) => {
    timer = setTimeout(() => {
      timer = null;
      void ask().then(
        (outcome) => {
          if (cancelled || n >= maxAttempts) return;
          if (outcome === "not_shown" || outcome === "error") attempt(n + 1, retryMs);
        },
        () => {
          if (!cancelled && n < maxAttempts) attempt(n + 1, retryMs);
        },
      );
    }, wait);
  };
  attempt(1, delayMs);

  return () => {
    cancelled = true;
    if (timer) clearTimeout(timer);
  };
}

/**
 * Asks for Apple's tracking permission once a finished scan result has been
 * on screen for a moment. Not at launch, and not while a paywall is pending.
 * Leaving the screen cancels the ask; the next result tries again until the
 * hunter has answered.
 */
export function useTrackingPrompt(resultVisible: boolean): void {
  useEffect(() => {
    const cancel = scheduleTrackingPrompt(resultVisible, requestTrackingAfterResult);
    return cancel ?? undefined;
  }, [resultVisible]);
}
