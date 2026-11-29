import { useEffect, useRef } from "react";
import { useNavigation } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import type { PaywallResultSummary } from "../lib/products";
import { useSubscriptionStore } from "../state/subscriptionStore";
import { useTrackingPrompt } from "./useTrackingPrompt";

/**
 * Remembers the deer on screen. When the free scans run out, opens the paywall
 * once with that photo. Closing it leaves the result in place.
 * Also the moment of value for Apple's tracking prompt, shown after the
 * result has been on screen and no paywall is pending.
 */
export function useMomentPaywall(summary: PaywallResultSummary | null) {
  const navigation = useNavigation<NativeStackNavigationProp<Record<string, object | undefined>>>();
  const pending = useSubscriptionStore((s) => s.pendingPaywall);
  const offered = useRef(false);
  useTrackingPrompt(Boolean(summary) && !pending);

  useEffect(() => {
    if (summary) useSubscriptionStore.getState().rememberMoment(summary);
  }, [summary]);

  useEffect(() => {
    if (!pending || !summary || offered.current) return;
    offered.current = true;
    navigation.navigate("TierPaywall", { reason: "free_limit", resultSummary: summary });
  }, [navigation, pending, summary]);
}
