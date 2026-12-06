/**
 * Three onboarding steps, then the camera.
 * The last step keeps a compact sample and, once, the free-scan timeline.
 * A log send that throws must not stop the hunter.
 */

import {
  ONBOARDING_ACTIONS,
  ONBOARDING_STEP_COUNT,
  ONBOARDING_STEPS,
  defaultFlag,
  goalToken,
  regionToken,
  stateToken,
  type DefaultFlag,
  type OnboardingAction,
  type OnboardingGoal,
  type OnboardingStep,
} from "../../../shared/onboarding-log";
import { shouldShowScanIntro } from "./first-result-paywall";

export { ONBOARDING_STEP_COUNT };

export const DEFAULT_STATE_CODE = "TX";
export const DEFAULT_TEXAS_REGION = "Hill Country/Edwards Plateau";
export const DEFAULT_GOAL: OnboardingGoal = "shooters_4.5";

export interface OnboardingAnswers {
  stateCode: string;
  ecoregion: string;
  goal: OnboardingGoal;
}

export interface StateLookup {
  code: string;
  ecoregion: string;
}

export function onboardingStepId(step: number): OnboardingStep | null {
  if (step === 0) return "home";
  if (step === 1) return "goal";
  if (step === 2) return "sample";
  return null;
}

/** What is highlighted when onboarding opens. A blank profile is Texas, Hill Country, shooters 4.5+. */
export function initialOnboardingAnswers(
  saved: { stateCode?: string; ecoregion?: string; goal?: string },
  lookup: (code: string) => StateLookup | undefined,
): OnboardingAnswers {
  const stateCode = (saved.stateCode ?? "").trim() || DEFAULT_STATE_CODE;
  const known = lookup(stateCode);
  const fallbackRegion = stateCode === "TX" ? DEFAULT_TEXAS_REGION : (known?.ecoregion ?? "");
  const goal = goalToken(saved.goal ?? "") || DEFAULT_GOAL;
  return {
    stateCode,
    ecoregion: (saved.ecoregion ?? "").trim() || fallbackRegion,
    goal,
  };
}

export interface IntroLatchInput {
  alreadyShown: boolean;
  entitled: boolean;
  scanCredits: number;
  editing?: boolean;
  hydrated: boolean;
}

/**
 * Decides the timeline once. Marking it seen must not remove it from the screen
 * the hunter is already looking at.
 */
export function nextIntroLatch(current: boolean | null, input: IntroLatchInput): boolean | null {
  if (current !== null) return current;
  if (!input.hydrated) return null;
  return shouldShowScanIntro(input);
}

export interface SampleCard {
  kicker: string;
  age: string;
  minimum: string;
  cues: string;
  footer: string;
}

export interface FinaleModel {
  stepLabel: string;
  title: string;
  subtitle: string;
  sample: SampleCard;
  timeline: boolean;
  timelineLabel: string;
  buttonLabel: string;
  buttonEnabled: boolean;
  purchase: false;
}

const SAMPLE: SampleCard = {
  kicker: "SAMPLE",
  age: "4.5 · SHOOTER",
  minimum: "Your lease minimum: 4.5",
  cues: "Neck blends into the chest. Belly has some sag. Legs look short for the body.",
  footer: "Aged with DeerAge",
};

/** One phone screen: sample on top, timeline under it when this hunter should see it. */
export function finaleModel(introLatched: boolean | null): FinaleModel {
  const timeline = introLatched === true;
  const waiting = introLatched === null;
  return {
    stepLabel: `${ONBOARDING_STEP_COUNT} of ${ONBOARDING_STEP_COUNT}`,
    title: "Here's a sample",
    subtitle: timeline
      ? "Next is a live buck, side view, whole body in the frame."
      : "Next is a live buck, side view, whole body in the frame. A mount or a doe will not get an age. No account.",
    sample: SAMPLE,
    timeline,
    timelineLabel: "Three free scans",
    buttonLabel: timeline ? "Start scanning" : waiting ? "Continue" : "Open the camera",
    buttonEnabled: !waiting,
    purchase: false,
  };
}

export interface ChoiceFields {
  state?: string;
  region?: string;
  goal?: string;
  stateDefault?: DefaultFlag;
  regionDefault?: DefaultFlag;
  goalDefault?: DefaultFlag;
}

/** Home records state and region. Goal records the shooter goal. The last step records all three. */
export function choiceFields(
  step: OnboardingStep | "completed",
  preset: OnboardingAnswers,
  chosen: OnboardingAnswers,
): ChoiceFields {
  const state = stateToken(chosen.stateCode);
  const region = regionToken(chosen.ecoregion);
  const goal = goalToken(chosen.goal);
  const stateDefault = defaultFlag(preset.stateCode, chosen.stateCode);
  const regionDefault = defaultFlag(preset.ecoregion, chosen.ecoregion);
  const goalDefault = defaultFlag(preset.goal, chosen.goal);
  if (step === "home") {
    const home: ChoiceFields = { stateDefault, regionDefault };
    if (state) home.state = state;
    if (region) home.region = region;
    return home;
  }
  if (step === "goal") {
    const goalOnly: ChoiceFields = { goalDefault };
    if (goal) goalOnly.goal = goal;
    return goalOnly;
  }
  const all: ChoiceFields = { stateDefault, regionDefault, goalDefault };
  if (state) all.state = state;
  if (region) all.region = region;
  if (goal) all.goal = goal;
  return all;
}

const PAYLOAD_KEYS = [
  "action",
  "step",
  "state",
  "region",
  "goal",
  "stateDefault",
  "regionDefault",
  "goalDefault",
] as const;

export function buildOnboardingPayload(input: {
  action: OnboardingAction;
  step?: OnboardingStep;
  preset?: OnboardingAnswers;
  chosen?: OnboardingAnswers;
}): Record<string, string> | null {
  if (!(ONBOARDING_ACTIONS as readonly string[]).includes(input.action)) return null;
  const needsStep = input.action === "viewed" || input.action === "continued";
  if (needsStep && (!input.step || !(ONBOARDING_STEPS as readonly string[]).includes(input.step))) return null;
  const body: Record<string, string> = { action: input.action };
  if (needsStep && input.step) body.step = input.step;
  if (input.action !== "viewed" && input.preset && input.chosen && (input.action === "completed" || input.step)) {
    const which = input.action === "completed" ? "completed" : input.step!;
    const fields = choiceFields(which, input.preset, input.chosen);
    for (const [key, value] of Object.entries(fields)) {
      if (value) body[key] = value;
    }
  }
  const clean: Record<string, string> = {};
  for (const key of PAYLOAD_KEYS) {
    const value = body[key];
    if (value) clean[key] = value;
  }
  return clean;
}

export type OnboardingDeliver = (body: Record<string, string>) => Promise<void> | void;

/** Returns immediately. A throw or a rejected send does not escape. */
export function reportOnboarding(
  input: {
    action: OnboardingAction;
    step?: OnboardingStep;
    preset?: OnboardingAnswers;
    chosen?: OnboardingAnswers;
  },
  deliver: OnboardingDeliver,
): void {
  try {
    const payload = buildOnboardingPayload(input);
    if (!payload) return;
    void Promise.resolve()
      .then(() => deliver(payload))
      .catch(() => {
        // A missed log must not block the camera.
      });
  } catch {
    // A bad payload must not block the camera.
  }
}
