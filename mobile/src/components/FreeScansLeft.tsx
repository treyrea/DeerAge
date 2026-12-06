import React from "react";
import { freeScansLeftLine } from "../lib/first-result-paywall";
import { FREE_LIFETIME_ANALYSES } from "../lib/products";
import { useSubscriptionStore } from "../state/subscriptionStore";
import { FreeScansLeftBadge } from "./FreeScansLeftBadge";

/** After a free scan. Hidden for a subscriber, and once pack credits are what's left. */
export function FreeScansLeft() {
  const entitled = useSubscriptionStore((s) => s.entitled);
  const used = useSubscriptionStore((s) => s.lifetimeAnalysesUsed);
  const scanCredits = useSubscriptionStore((s) => s.scanCredits);
  const line = freeScansLeftLine({
    entitled,
    remaining: entitled ? null : Math.max(0, FREE_LIFETIME_ANALYSES - used),
    scanCredits,
  });
  if (!line) return null;
  return <FreeScansLeftBadge line={line} />;
}
