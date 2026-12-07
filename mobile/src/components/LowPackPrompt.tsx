import React from "react";
import { shouldShowLowPackPrompt } from "../lib/pack-deal";
import { useSubscriptionStore } from "../state/subscriptionStore";
import { LowPackNote } from "./LowPackNote";

export function LowPackPrompt({ onOpen }: { onOpen: () => void }) {
  const entitled = useSubscriptionStore((s) => s.entitled);
  const scanCredits = useSubscriptionStore((s) => s.scanCredits);
  const packBuyer = useSubscriptionStore((s) => s.packBuyer);
  const dismissedAt = useSubscriptionStore((s) => s.lowPackDismissedAt);
  if (!shouldShowLowPackPrompt({ entitled, scanCredits, packBuyer, dismissedAt })) return null;
  return (
    <LowPackNote
      credits={scanCredits}
      onOpen={onOpen}
      onDismiss={() => useSubscriptionStore.getState().dismissLowPack(scanCredits)}
    />
  );
}
