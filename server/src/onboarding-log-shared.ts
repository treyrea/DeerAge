// Copy of shared/onboarding-log.ts.
// @vercel/nft drops every dependency whose path starts with "../", so
// ../../shared is not in the function bundle. The handler's named import
// then crashes the isolate (FUNCTION_INVOCATION_FAILED, GOAL_TOKENS missing).
// Same class of crash as shared/score-angles.ts on the PR #54 preview.
// Keep this copy in sync with shared/onboarding-log.ts.

/**
 * Onboarding funnel tokens shared by the app and the server.
 * State, region, and goal are short codes. Names, email, and free text are not accepted.
 */

export const ONBOARDING_STEPS = ["home", "goal", "sample"] as const;
export type OnboardingStep = (typeof ONBOARDING_STEPS)[number];

export const ONBOARDING_ACTIONS = ["viewed", "continued", "completed"] as const;
export type OnboardingAction = (typeof ONBOARDING_ACTIONS)[number];

export const ONBOARDING_STEP_COUNT = 3;

export const STATE_TOKENS = [
  "AL", "AR", "AZ", "CO", "FL", "GA", "IA", "ID", "IL", "IN", "KS", "KY", "LA", "MD",
  "MI", "MN", "MO", "MS", "MT", "NC", "ND", "NE", "NM", "NY", "OH", "OK", "OR", "PA",
  "SC", "SD", "TN", "TX", "UT", "VA", "WI", "WV", "WY", "AB", "SK",
] as const;

export const GOAL_TOKENS = ["any_buck", "shooters_3.5", "shooters_4.5", "trophy"] as const;
export type OnboardingGoal = (typeof GOAL_TOKENS)[number];

export const REGION_TOKENS = [
  "east_texas",
  "south_texas",
  "hill_country",
  "north_central",
  "west_texas",
  "southeast",
  "midwest",
  "plains",
  "west_mule",
  "northeast",
] as const;

export const DEFAULT_FLAGS = ["kept", "changed"] as const;
export type DefaultFlag = (typeof DEFAULT_FLAGS)[number];

const REGION_BY_NAME: Record<string, (typeof REGION_TOKENS)[number]> = {
  "East Texas Pineywoods": "east_texas",
  "South Texas Brush Country": "south_texas",
  "Hill Country/Edwards Plateau": "hill_country",
  "North-Central Texas prairies": "north_central",
  "West Texas/Trans-Pecos": "west_texas",
  Southeast: "southeast",
  Midwest: "midwest",
  Plains: "plains",
  "West/mule deer": "west_mule",
  "Northeast/Mid-Atlantic": "northeast",
};

export function isOnboardingStep(value: unknown): value is OnboardingStep {
  return typeof value === "string" && (ONBOARDING_STEPS as readonly string[]).includes(value);
}

export function isOnboardingAction(value: unknown): value is OnboardingAction {
  return typeof value === "string" && (ONBOARDING_ACTIONS as readonly string[]).includes(value);
}

export function stateToken(value: string): string {
  const text = value.trim().toUpperCase();
  return (STATE_TOKENS as readonly string[]).includes(text) ? text : "";
}

export function goalToken(value: string): OnboardingGoal | "" {
  const text = value.trim();
  return (GOAL_TOKENS as readonly string[]).includes(text) ? text as OnboardingGoal : "";
}

export function regionToken(name: string): string {
  return REGION_BY_NAME[name.trim()] ?? "";
}

export function defaultFlag(before: string, after: string): DefaultFlag {
  return before === after ? "kept" : "changed";
}
