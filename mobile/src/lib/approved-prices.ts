/**
 * E2E stand-in for the store price string. The live paywall never reads these.
 * It shows RevenueCat's localized priceString.
 */
export const APPROVED_PRICES = {
  season: "$19.99",
  monthly: "$12.99",
  scans10: "$2.99",
  scans30: "$7.99",
} as const;
