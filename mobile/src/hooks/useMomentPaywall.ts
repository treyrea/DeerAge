import { useEffect, useRef } from "react";
import { useNavigation } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import type { PaywallResultSummary } from "../lib/products";
import { useSubscriptionStore } from "../state/subscriptionStore";
import { shouldShowTrackingPrompt, useTrackingPrompt } from "./useTrackingPrompt";

/**
 * Remembers the deer on screen. When the free scans run out, opens the paywall
 * once with that photo. Closing it leaves the result in place.
 * Also the moment of value for Apple's tracking prompt, shown after any
 * finished result is on screen (including a failed or invalid read) and
 * no paywall is pending. The prompt does not wait for a paywall summary.
 */
export function useMomentPaywall(summary: PaywallResultSummary | null) {
  const navigation = useNavigation<NativeStackNavigationProp<Record<string, object | undefined>>>();
  const pending = useSubscriptionStore((s) => s.pendingPaywall);
  const offered = useRef(false);
  useTrackingPrompt(shouldShowTrackingPrompt(true, pending));

  useEffect(() => {
    if (summary) useSubscriptionStore.getState().rememberMoment(summary);
  }, [summary]);

  useEffect(() => {
    if (!pending || !summary || offered.current) return;
    offered.current = true;
    navigation.navigate("TierPaywall", { reason: "free_limit", resultSummary: summary });
  }, [navigation, pending, summary]);
}
