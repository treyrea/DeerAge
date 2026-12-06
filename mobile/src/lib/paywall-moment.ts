import type { PaywallResultSummary } from "./products";
import { useSubscriptionStore } from "../state/subscriptionStore";

export { MOMENT_VALUE_PROP, paywallMoment } from "./paywall-offer";

export function freeLimitParams(): { reason: "free_limit"; placement: "quota"; resultSummary?: PaywallResultSummary } {
  const resultSummary = useSubscriptionStore.getState().lastMoment ?? undefined;
  return resultSummary
    ? { reason: "free_limit", placement: "quota", resultSummary }
    : { reason: "free_limit", placement: "quota" };
}
