/**
 * Opens the return-visit paywall once per reopen, after local storage has loaded.
 * Capture screens stay put. The caps themselves live in return-visit-paywall.
 */

import { e2eEnabled } from "../e2e/flags";
import { useDeerScoringStore } from "../state/deerScoringStore";
import { useHunterProfile } from "../state/hunterProfile";
import { useSubscriptionStore } from "../state/subscriptionStore";
import {
  RETURN_VISIT_REASON,
  lastLocalDeer,
  returnVisitPresentation,
  shouldShowReturnVisitPaywall,
  type LocalDeerFallback,
} from "./return-visit-paywall";

const BLOCKED_ROUTES = new Set([
  "TierPaywall",
  "Onboarding",
  "Camera",
  "PhotoSelect",
  "MultiPhoto",
  "Processing",
  "QuickCheckCamera",
  "AddAngles",
  "ModeSelect",
]);

let opening = false;
let waitUnsubs: (() => void)[] = [];

function clearWaits(): void {
  const pending = waitUnsubs;
  waitUnsubs = [];
  pending.forEach((unsub) => unsub());
}

export function resetReturnVisitPresentation(): void {
  opening = false;
  clearWaits();
}

function historyDeer(): LocalDeerFallback | null {
  if (!useDeerScoringStore.persist.hasHydrated()) return null;
  const latest = useDeerScoringStore.getState().history[0];
  if (!latest) return null;
  const gross = latest.score?.grossTypical;
  const score = typeof gross === "number" ? gross : gross?.average;
  return {
    imageUri: latest.capturedFrames?.[0]?.imageUri,
    ageLabel: latest.explainableAge?.ageLabel || latest.age?.estimatedAge,
    call: latest.explainableAge?.fieldCall ?? "",
    score: typeof score === "number" ? score : null,
    confidence: latest.explainableAge?.overallConfidence,
  };
}

function storesReady(): boolean {
  return useSubscriptionStore.persist.hasHydrated()
    && useHunterProfile.persist.hasHydrated()
    && useDeerScoringStore.persist.hasHydrated();
}

export function presentReturnVisitPaywall(input: {
  routeName: string;
  navigate: (name: string, params?: object) => void;
}): void {
  if (opening || e2eEnabled) return;
  if (!input.routeName || BLOCKED_ROUTES.has(input.routeName)) return;
  if (!storesReady()) {
    clearWaits();
    const again = () => presentReturnVisitPaywall(input);
    if (!useSubscriptionStore.persist.hasHydrated()) {
      waitUnsubs.push(useSubscriptionStore.persist.onFinishHydration(again));
    }
    if (!useHunterProfile.persist.hasHydrated()) {
      waitUnsubs.push(useHunterProfile.persist.onFinishHydration(again));
    }
    if (!useDeerScoringStore.persist.hasHydrated()) {
      waitUnsubs.push(useDeerScoringStore.persist.onFinishHydration(again));
    }
    return;
  }
  clearWaits();
  if (!useHunterProfile.getState().completed) return;

  const store = useSubscriptionStore.getState();
  // The win-back sheet is already a modal on Home. Let that finish before this one.
  const now = Date.now();
  const limitAt = store.stampFreeLimit(now);
  if (store.lapsed && !store.winBackSeen) return;
  const show = shouldShowReturnVisitPaywall({
    entitled: store.entitled,
    remainingFree: store.remainingFree(),
    scanCredits: store.scanCredits,
    limitAt,
    lastShownAt: store.returnVisitShownAt,
    shownCount: store.returnVisitShownCount,
    now,
  });
  if (!show) return;

  opening = true;
  const summary = lastLocalDeer({
    moment: useSubscriptionStore.getState().lastMoment,
    fallback: historyDeer(),
  });
  const presentation = returnVisitPresentation(summary);
  useSubscriptionStore.getState().recordReturnVisit(now);
  input.navigate("Home", {
    screen: "TierPaywall",
    params: {
      reason: RETURN_VISIT_REASON,
      ...(presentation.summary ? { resultSummary: presentation.summary } : {}),
    },
  });
}
