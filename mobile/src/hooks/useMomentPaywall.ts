import { useEffect, useRef, useState } from "react";
import { useIsFocused, useNavigation } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { shouldShowFirstResultPaywall } from "../lib/first-result-paywall";
import type { PaywallResultSummary } from "../lib/products";
import { FREE_LIFETIME_ANALYSES } from "../lib/products";
import { useSubscriptionStore } from "../state/subscriptionStore";
import { shouldShowTrackingPrompt, useTrackingPrompt } from "./useTrackingPrompt";

/**
 * Remembers the deer on screen. After the first successful age, opens the
 * paywall once. When the free scans run out, opens it again. Closing either
 * one leaves the result in place. The tracking prompt waits until the paywall
 * is gone.
 */
export function useMomentPaywall(summary: PaywallResultSummary | null): { covering: boolean } {
  const navigation = useNavigation<NativeStackNavigationProp<Record<string, object | undefined>>>();
  const focused = useIsFocused();
  const pending = useSubscriptionStore((s) => s.pendingPaywall);
  const entitled = useSubscriptionStore((s) => s.entitled);
  const scanCredits = useSubscriptionStore((s) => s.scanCredits);
  const used = useSubscriptionStore((s) => s.lifetimeAnalysesUsed);
  const seen = useSubscriptionStore((s) => s.firstResultPaywallSeen);
  const [hydrated, setHydrated] = useState(() => useSubscriptionStore.persist.hasHydrated());
  const [presented, setPresented] = useState(false);
  const offeredQuota = useRef(false);

  useEffect(() => {
    if (hydrated) return undefined;
    if (useSubscriptionStore.persist.hasHydrated()) {
      setHydrated(true);
      return undefined;
    }
    return useSubscriptionStore.persist.onFinishHydration(() => setHydrated(true));
  }, [hydrated]);

  const showFirst = shouldShowFirstResultPaywall({
    successfulAge: summary != null,
    alreadyShown: seen,
    entitled,
    scanCredits,
    remainingFree: entitled ? null : Math.max(0, FREE_LIFETIME_ANALYSES - used),
    hydrated,
  });
  const covering = Boolean(summary) && (!hydrated || showFirst || (presented && !focused));
  useTrackingPrompt(shouldShowTrackingPrompt(Boolean(summary), pending || covering));

  useEffect(() => {
    if (summary) useSubscriptionStore.getState().rememberMoment(summary);
  }, [summary]);

  useEffect(() => {
    if (!pending || !summary || offeredQuota.current) return;
    offeredQuota.current = true;
    navigation.navigate("TierPaywall", { reason: "free_limit", placement: "quota", resultSummary: summary });
  }, [navigation, pending, summary]);

  useEffect(() => {
    if (!focused || !showFirst || presented || pending) return;
    setPresented(true);
    useSubscriptionStore.getState().markFirstResultPaywallSeen();
    navigation.navigate("TierPaywall", {
      reason: "first_result",
      placement: "first_result",
      resultSummary: summary ?? undefined,
    });
  }, [focused, navigation, pending, presented, showFirst, summary]);

  return { covering };
}
