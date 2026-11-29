import { useEffect } from "react";
import { AppState } from "react-native";
import { requestTrackingAfterResult } from "../lib/metaAttribution";

/** Wait so the result is read first. The prompt never covers it on arrival. */
export const TRACKING_PROMPT_DELAY_MS = 2500;

/**
 * Schedules the ask for a finished result that is on screen. Returns a
 * canceller, or null when no result is visible (launch, paywall pending).
 */
export function scheduleTrackingPrompt(
  resultVisible: boolean,
  ask: () => void,
  delayMs: number = TRACKING_PROMPT_DELAY_MS,
): (() => void) | null {
  if (!resultVisible) return null;
  const timer = setTimeout(ask, delayMs);
  return () => clearTimeout(timer);
}

/**
 * Asks for Apple's tracking permission once a finished scan result has been
 * on screen for a moment. Not at launch, and not while a paywall is pending.
 * Leaving the screen cancels the ask; the next result tries again until the
 * hunter has answered.
 */
export function useTrackingPrompt(resultVisible: boolean): void {
  useEffect(() => {
    const cancel = scheduleTrackingPrompt(resultVisible, () => {
      void requestTrackingAfterResult(() => AppState.currentState === "active");
    });
    return cancel ?? undefined;
  }, [resultVisible]);
}
