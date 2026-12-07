/**
 * One optional question for a paying hunter: where he heard about DeerAge.
 * The answer is stored on this phone and copied to the RevenueCat attribute
 * heard_about. Skip counts as an answer, so the card does not return.
 */

import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";
import AsyncStorage from "@react-native-async-storage/async-storage";
import Purchases from "react-native-purchases";

export const HEARD_ABOUT_ATTRIBUTE = "heard_about";
/** After a finished result is clear of the paywall. The rating sheet uses 1.5s. */
export const HEARD_ABOUT_DELAY_MS = 4000;
/** The card collapses to this, then leaves. */
export const HEARD_ABOUT_THANKS_MS = 1500;

export const HEARD_ABOUT_OPTIONS = [
  { value: "app_store_search", label: "App Store search", icon: "search-outline" },
  { value: "facebook", label: "Facebook", icon: "logo-facebook" },
  { value: "forum_reddit", label: "Forum/Reddit", icon: "chatbubbles-outline" },
  { value: "friend", label: "Friend", icon: "people-outline" },
  { value: "youtube_creator", label: "YouTube/creator", icon: "logo-youtube" },
  { value: "other", label: "Other", icon: "ellipsis-horizontal" },
] as const;

export type HeardAboutValue = (typeof HEARD_ABOUT_OPTIONS)[number]["value"] | "skipped";

const HEARD_ABOUT_VALUES = new Set<string>([
  ...HEARD_ABOUT_OPTIONS.map((option) => option.value),
  "skipped",
]);

export function isHeardAboutValue(value: string): value is HeardAboutValue {
  return HEARD_ABOUT_VALUES.has(value);
}

export type HeardAboutGate = {
  /** subscriptionStore.entitled. A scan pack alone does not count. */
  isPaid: boolean;
  /** Paywall is on screen or waiting to open. */
  paywallUp: boolean;
  /** Apple's tracking prompt is no longer undetermined. */
  attSettled: boolean;
  /** Any saved answer, including Skip. */
  answered: boolean;
  /** The rating sheet was requested on this result. */
  ratingRequestedHere: boolean;
};

/**
 * Paid hunters only, once, and never under a paywall, Apple's tracking
 * prompt, or the rating sheet.
 */
export function shouldShowHeardAbout(input: HeardAboutGate): boolean {
  return input.isPaid
    && !input.paywallUp
    && input.attSettled
    && !input.answered
    && !input.ratingRequestedHere;
}

/** The result card also waits out the rating sheet and the 4s delay. */
export function shouldShowHeardAboutOnResult(
  input: HeardAboutGate & { delayElapsed: boolean; ratingSettled: boolean },
): boolean {
  return input.delayElapsed && input.ratingSettled && shouldShowHeardAbout(input);
}

/** Home shows the same question only after he left a result without answering. */
export function shouldShowHeardAboutOnHome(input: {
  isPaid: boolean;
  paywallUp: boolean;
  attSettled: boolean;
  answered: boolean;
  leftResultUnanswered: boolean;
}): boolean {
  return input.leftResultUnanswered && shouldShowHeardAbout({
    isPaid: input.isPaid,
    paywallUp: input.paywallUp,
    attSettled: input.attSettled,
    answered: input.answered,
    ratingRequestedHere: false,
  });
}

type HeardAboutState = {
  answer: string | null;
  sentToRevenueCat: boolean;
  leftResultUnanswered: boolean;
};

export const useHeardAboutStore = create<HeardAboutState>()(
  persist(
    (): HeardAboutState => ({
      answer: null,
      sentToRevenueCat: false,
      leftResultUnanswered: false,
    }),
    {
      name: "deerage-heard-about",
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (state) => ({
        answer: state.answer,
        sentToRevenueCat: state.sentToRevenueCat,
        leftResultUnanswered: state.leftResultUnanswered,
      }),
    },
  ),
);

function whenHydrated(): Promise<void> {
  if (useHeardAboutStore.persist.hasHydrated()) return Promise.resolve();
  return new Promise((resolve) => {
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      unsubscribe();
      resolve();
    };
    const unsubscribe = useHeardAboutStore.persist.onFinishHydration(finish);
    if (useHeardAboutStore.persist.hasHydrated()) finish();
  });
}

async function sendHeardAboutAttribute(value: string): Promise<boolean> {
  try {
    await Purchases.setAttributes({ [HEARD_ABOUT_ATTRIBUTE]: value });
    if (useHeardAboutStore.getState().answer === value) {
      useHeardAboutStore.setState({ sentToRevenueCat: true });
    }
    return true;
  } catch (error) {
    console.log("[HeardAbout] attribute write failed:", error);
    if (useHeardAboutStore.getState().answer === value) {
      useHeardAboutStore.setState({ sentToRevenueCat: false });
    }
    return false;
  }
}

/** Save the answer on this phone, then copy it to RevenueCat. */
export async function recordHeardAbout(value: string): Promise<boolean> {
  if (!isHeardAboutValue(value)) return false;
  useHeardAboutStore.setState({
    answer: value,
    sentToRevenueCat: false,
    leftResultUnanswered: false,
  });
  return sendHeardAboutAttribute(value);
}

/**
 * Launch retry. A saved answer that never reached RevenueCat is sent again.
 * Safe to call when the SDK is still starting: a failure stays unsent.
 */
export async function syncHeardAbout(): Promise<void> {
  await whenHydrated();
  const { answer, sentToRevenueCat } = useHeardAboutStore.getState();
  if (!answer || sentToRevenueCat) return;
  if (!isHeardAboutValue(answer)) return;
  await sendHeardAboutAttribute(answer);
}

/** He left a finished result without answering. Home asks once. */
export function markHeardAboutLeftIfUnanswered(isPaid: boolean): void {
  if (!isPaid) return;
  const apply = () => {
    const state = useHeardAboutStore.getState();
    if (state.answer || state.leftResultUnanswered) return;
    useHeardAboutStore.setState({ leftResultUnanswered: true });
  };
  if (useHeardAboutStore.persist.hasHydrated()) {
    apply();
    return;
  }
  let settled = false;
  const finish = () => {
    if (settled) return;
    settled = true;
    unsubscribe();
    apply();
  };
  const unsubscribe = useHeardAboutStore.persist.onFinishHydration(finish);
  if (useHeardAboutStore.persist.hasHydrated()) finish();
}
