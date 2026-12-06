/**
 * Sends one onboarding funnel event and does not wait for it.
 * A missed post must not slow the step change or the camera.
 */

import type { OnboardingAction, OnboardingStep } from "../../../shared/onboarding-log";
import { apiBaseUrl } from "../api/proxy";
import { reportOnboarding, type OnboardingAnswers } from "./onboarding-funnel";
import { loggedAppUserId } from "./paywall-load-report";

async function deliver(body: Record<string, string>): Promise<void> {
  try {
    const base = apiBaseUrl();
    if (!base) return;
    const appUserId = (await loggedAppUserId()).trim();
    if (!appUserId) return;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    try {
      await fetch(`${base}/api/onboarding`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...body, appUserId }),
        signal: controller.signal,
      });
    } finally {
      clearTimeout(timer);
    }
  } catch {
    // A missed log must not slow onboarding.
  }
}

export function logOnboarding(input: {
  action: OnboardingAction;
  step?: OnboardingStep;
  preset?: OnboardingAnswers;
  chosen?: OnboardingAnswers;
}): void {
  reportOnboarding(input, deliver);
}
