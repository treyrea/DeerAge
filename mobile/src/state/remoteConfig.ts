import AsyncStorage from "@react-native-async-storage/async-storage";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { apiBaseUrl } from "../api/proxy";
import { canonicalSeasonProductId, SEASON_PASS_PRODUCT_ID } from "../../../shared/season-pass";

export interface AppFlags {
  feed: boolean;
  polls: boolean;
  pushPrompt: boolean;
  emailPrompt: boolean;
  legacyCard: boolean;
  harvestCheck: boolean;
  ratingPrompt: boolean;
  shootOrPass: boolean;
  preShotRecord: boolean;
  /** Paywall exact-age bars. Off until the owner turns it on. Missing means off. */
  showExactAgeCompare: boolean;
  /** Annual Pass on the paywall. Off until the owner turns it on. Missing means off. */
  annualPass: boolean;
}

export interface AppCopy {
  paywallHeadline: string;
  paywallSubhead: string;
  homeTips: string[];
  seasonalBanner: string;
  regionHeadsUp: string;
  leaseManagerText: string;
  leaseManagerButton: string;
  verdictTake: string;
  verdictWalk: string;
  verdictLook: string;
  verdictNote: string;
  setMinimumPrompt: string;
  noDeerTitle: string;
  noDeerTip: string;
  inviteMessage: string;
  inviteUrl: string;
  /** Empty means the built-in second-opinion challenge. */
  challengeText: string;
  /** Empty means the built-in "Aged with DeerAge" store line. */
  shareStoreLine: string;
  /** Empty hides the proof line. */
  proofLine: string;
  /** Empty means the proof line has no footnote. */
  proofFootnote: string;
  /** Empty means the built-in "Zoom until the body fills the box". */
  frameBodyHint: string;
  /** Empty means the built-in "Good — hold steady". */
  frameBodyGoodHint: string;
}

export interface ProductConfig {
  offeringId: string;
  seasonPassId: string;
  monthlyId: string;
  annualPassId: string;
  winBackOfferId: string;
}

const FLAGS: AppFlags = {
  feed: true,
  polls: true,
  pushPrompt: true,
  emailPrompt: true,
  legacyCard: true,
  harvestCheck: true,
  ratingPrompt: true,
  shootOrPass: true,
  preShotRecord: true,
  showExactAgeCompare: false,
  annualPass: false,
};

export const DEFAULT_PRODUCTS: ProductConfig = {
  offeringId: "default",
  seasonPassId: SEASON_PASS_PRODUCT_ID,
  monthlyId: "deerage_monthly",
  annualPassId: "deerage_annual",
  winBackOfferId: "",
};

interface RemoteConfigState {
  flags: AppFlags;
  copy: AppCopy;
  products: ProductConfig;
  minSupportedVersion: string;
  recommendedVersion: string;
  minVersion: string;
  /** Owner switch for "Help improve DeerAge" storage. */
  contributeEnabled: boolean;
  loaded: boolean;
  applyPayload: (body: Record<string, unknown>) => void;
}

function flagsFrom(value: unknown): AppFlags {
  const next = { ...FLAGS };
  if (!value || typeof value !== "object") return next;
  const row = value as Record<string, unknown>;
  (Object.keys(next) as (keyof AppFlags)[]).forEach((name) => {
    if (typeof row[name] === "boolean") next[name] = row[name] as boolean;
  });
  return next;
}

export const useRemoteConfig = create<RemoteConfigState>()(
  persist(
    (set) => ({
      flags: FLAGS,
      products: DEFAULT_PRODUCTS,
      copy: { paywallHeadline: "", paywallSubhead: "", homeTips: [], seasonalBanner: "", regionHeadsUp: "", leaseManagerText: "", leaseManagerButton: "", verdictTake: "", verdictWalk: "", verdictLook: "", verdictNote: "", setMinimumPrompt: "", noDeerTitle: "", noDeerTip: "", inviteMessage: "", inviteUrl: "", challengeText: "", shareStoreLine: "", proofLine: "", proofFootnote: "", frameBodyHint: "", frameBodyGoodHint: "" },
      contributeEnabled: false,
      minSupportedVersion: "1.0.0",
      recommendedVersion: "",
      minVersion: "",
      loaded: false,
      applyPayload: (body) => {
        const copy = (body.copy ?? {}) as Record<string, unknown>;
        const products = (body.products ?? {}) as Record<string, unknown>;
        const nextProducts = { ...DEFAULT_PRODUCTS };
        (Object.keys(nextProducts) as (keyof ProductConfig)[]).forEach((name) => {
          if (typeof products[name] === "string") {
            const value = products[name] as string;
            nextProducts[name] = name === "seasonPassId" ? canonicalSeasonProductId(value) : value;
          }
        });
        set({
          loaded: true,
          flags: flagsFrom(body.flags),
          products: nextProducts,
          minSupportedVersion: typeof body.minSupportedVersion === "string" ? body.minSupportedVersion : "1.0.0",
          recommendedVersion: typeof body.recommendedVersion === "string" ? body.recommendedVersion : "",
          minVersion: typeof body.minVersion === "string" ? body.minVersion : "",
          contributeEnabled: Boolean(body.contribute && typeof body.contribute === "object" && (body.contribute as Record<string, unknown>).enabled === true),
          copy: {
            paywallHeadline: typeof copy.paywallHeadline === "string" ? copy.paywallHeadline : "",
            paywallSubhead: typeof copy.paywallSubhead === "string" ? copy.paywallSubhead : "",
            seasonalBanner: typeof copy.seasonalBanner === "string" ? copy.seasonalBanner : "",
            regionHeadsUp: typeof copy.regionHeadsUp === "string" ? copy.regionHeadsUp : "",
            leaseManagerText: typeof copy.leaseManagerText === "string" ? copy.leaseManagerText : "",
            leaseManagerButton: typeof copy.leaseManagerButton === "string" ? copy.leaseManagerButton : "",
            verdictTake: typeof copy.verdictTake === "string" ? copy.verdictTake : "",
            verdictWalk: typeof copy.verdictWalk === "string" ? copy.verdictWalk : "",
            verdictLook: typeof copy.verdictLook === "string" ? copy.verdictLook : "",
            verdictNote: typeof copy.verdictNote === "string" ? copy.verdictNote : "",
            setMinimumPrompt: typeof copy.setMinimumPrompt === "string" ? copy.setMinimumPrompt : "",
            noDeerTitle: typeof copy.noDeerTitle === "string" ? copy.noDeerTitle : "",
            noDeerTip: typeof copy.noDeerTip === "string" ? copy.noDeerTip : "",
            inviteMessage: typeof copy.inviteMessage === "string" ? copy.inviteMessage : "",
            inviteUrl: typeof copy.inviteUrl === "string" ? copy.inviteUrl : "",
            challengeText: typeof copy.challengeText === "string" ? copy.challengeText : "",
            shareStoreLine: typeof copy.shareStoreLine === "string" ? copy.shareStoreLine : "",
            proofLine: typeof copy.proofLine === "string" ? copy.proofLine : "",
            proofFootnote: typeof copy.proofFootnote === "string" ? copy.proofFootnote : "",
            frameBodyHint: typeof copy.frameBodyHint === "string" ? copy.frameBodyHint : "",
            frameBodyGoodHint: typeof copy.frameBodyGoodHint === "string" ? copy.frameBodyGoodHint : "",
            homeTips: Array.isArray(copy.homeTips) ? copy.homeTips.filter((tip): tip is string => typeof tip === "string") : [],
          },
        });
      },
    }),
    {
      name: "deerage-remote-config",
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (state) => ({
        flags: state.flags,
        copy: state.copy,
        products: state.products,
        minSupportedVersion: state.minSupportedVersion,
        recommendedVersion: state.recommendedVersion,
        minVersion: state.minVersion,
      }),
      merge: (persisted, current) => {
        if (!persisted || typeof persisted !== "object") return current;
        const saved = persisted as Partial<RemoteConfigState>;
        return {
          ...current,
          ...saved,
          flags: { ...FLAGS, ...(saved.flags ?? {}) },
          products: { ...DEFAULT_PRODUCTS, ...(saved.products ?? {}) },
        };
      },
    },
  ),
);

export async function refreshRemoteConfig(): Promise<void> {
  const base = apiBaseUrl();
  if (!base) return;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const response = await fetch(`${base}/api/config`, { signal: controller.signal });
    if (!response.ok) return;
    const body = (await response.json()) as Record<string, unknown> | null;
    if (body && body.ok !== false) useRemoteConfig.getState().applyPayload(body);
  } catch {
    // Keep the last saved config. A miss must not block the app.
  } finally {
    clearTimeout(timer);
  }
}

export function flagEnabled(name: keyof AppFlags): boolean {
  const value = useRemoteConfig.getState().flags[name];
  return typeof value === "boolean" ? value : FLAGS[name];
}
