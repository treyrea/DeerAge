/**
 * Access and the shared free-analysis counter.
 *
 * A paid plan is recorded only from RevenueCat CustomerInfo.
 * Missing products, failed purchases, and a missing SDK key leave the user on the free plan.
 */

import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";
import AsyncStorage from "@react-native-async-storage/async-storage";
import type { CustomerInfo } from "react-native-purchases";
import { getCustomerInfo, restorePurchases } from "../lib/revenuecatClient";
import { canStartScan } from "../lib/access";
import { resolveCustomerAccess } from "../lib/season-access";
import { FREE_LIFETIME_ANALYSES, planLabelFor, type PaywallResultSummary, type PlanLabel } from "../lib/products";
import { nextScanLimitTimes, stampMissingLimit } from "../lib/return-visit-paywall";

interface SubscriptionState {
  entitled: boolean;
  planLabel: PlanLabel;
  activeEntitlementIds: string[];
  activeProductIds: string[];
  lifetimeAnalysesUsed: number;
  scanCredits: number;
  /** True after this phone has held a pack balance. Distinguishes a spent pack from a free hunter. */
  packBuyer: boolean;
  /** Credit count at which the low-pack nudge was dismissed. */
  lowPackDismissedAt: number | null;
  pendingPaywall: boolean;
  firstResultPaywallSeen: boolean;
  scanIntroSeen: boolean;
  localUserId: string | null;
  lapsed: boolean;
  winBackSeen: boolean;
  lastMoment: PaywallResultSummary | null;
  /** When the 3 free scans ran out, or the last free scan. */
  freeLimitAt: number | null;
  lastFreeScanAt: number | null;
  returnVisitShownCount: number;
  returnVisitShownAt: number | null;
  applyCustomerInfo: (info: CustomerInfo) => boolean;
  refreshEntitlement: () => Promise<boolean>;
  restore: () => Promise<{ ok: boolean; entitled: boolean }>;
  canStartAnalysis: () => boolean;
  remainingFree: () => number;
  noteServerUsage: (remaining: number | null, scanCredits?: number) => void;
  markPendingPaywall: () => void;
  clearPendingPaywall: () => void;
  markFirstResultPaywallSeen: () => void;
  markScanIntroSeen: () => void;
  dismissLowPack: (credits: number) => void;
  markWinBackSeen: () => void;
  rememberMoment: (summary: PaywallResultSummary) => void;
  ensureLocalUserId: () => string;
  /** Writes a clock the first time this phone is already out of free scans. */
  stampFreeLimit: (now: number) => number | null;
  recordReturnVisit: (now: number) => void;
}

function lapsedFrom(info: CustomerInfo): boolean {
  if (Object.keys(info.entitlements.active ?? {}).length > 0) return false;
  return Object.values(info.entitlements.all ?? {}).some((entitlement) => {
    if (!entitlement) return false;
    if (entitlement.unsubscribeDetectedAt) return true;
    const expires = entitlement.expirationDate ? Date.parse(entitlement.expirationDate) : NaN;
    return Number.isFinite(expires) && expires < Date.now();
  });
}

export const useSubscriptionStore = create<SubscriptionState>()(
  persist(
    (set, get) => ({
      entitled: false,
      planLabel: "Free",
      activeEntitlementIds: [],
      activeProductIds: [],
      lifetimeAnalysesUsed: 0,
      scanCredits: 0,
      packBuyer: false,
      lowPackDismissedAt: null,
      pendingPaywall: false,
      firstResultPaywallSeen: false,
      scanIntroSeen: false,
      localUserId: null,
      lapsed: false,
      winBackSeen: false,
      lastMoment: null,
      freeLimitAt: null,
      lastFreeScanAt: null,
      returnVisitShownCount: 0,
      returnVisitShownAt: null,

      applyCustomerInfo: (info) => {
        const resolved = resolveCustomerAccess(info, Date.now());
        set({
          entitled: resolved.entitled,
          activeEntitlementIds: [...resolved.entitlementIds],
          activeProductIds: resolved.productIds,
          planLabel: planLabelFor(resolved.entitlementIds, resolved.planProductId),
          pendingPaywall: resolved.entitled ? false : get().pendingPaywall,
          lapsed: lapsedFrom(info),
        });
        return resolved.entitled;
      },

      refreshEntitlement: async () => {
        const result = await getCustomerInfo();
        if (!result.ok) {
          if (result.reason === "not_configured" || result.reason === "web_not_supported") {
            set({ entitled: false, planLabel: "Free", activeEntitlementIds: [], activeProductIds: [] });
            return false;
          }
          return get().entitled;
        }
        return get().applyCustomerInfo(result.data);
      },

      restore: async () => {
        const result = await restorePurchases();
        if (!result.ok) return { ok: false, entitled: get().entitled };
        return { ok: true, entitled: get().applyCustomerInfo(result.data) };
      },

      canStartAnalysis: () => canStartScan({
        entitled: get().entitled,
        scanCredits: get().scanCredits,
        lifetimeAnalysesUsed: get().lifetimeAnalysesUsed,
        freeLifetime: FREE_LIFETIME_ANALYSES,
      }),

      remainingFree: () => {
        return Math.max(0, FREE_LIFETIME_ANALYSES - get().lifetimeAnalysesUsed);
      },

      noteServerUsage: (remaining, scanCredits) => {
        const credits = typeof scanCredits === "number" ? Math.max(0, Math.floor(scanCredits)) : get().scanCredits;
        const packBuyer = get().packBuyer || credits > 0;
        if (remaining == null) {
          set({ scanCredits: credits, packBuyer, pendingPaywall: false });
          return;
        }
        const used = Math.max(0, Math.min(FREE_LIFETIME_ANALYSES, FREE_LIFETIME_ANALYSES - remaining));
        const times = nextScanLimitTimes({
          entitled: get().entitled,
          previousUsed: get().lifetimeAnalysesUsed,
          remaining,
          scanCredits: credits,
          freeLimitAt: get().freeLimitAt,
          lastFreeScanAt: get().lastFreeScanAt,
          now: Date.now(),
        });
        set({
          lifetimeAnalysesUsed: used,
          scanCredits: credits,
          packBuyer,
          pendingPaywall: !get().entitled && remaining <= 0 && credits <= 0,
          freeLimitAt: times.freeLimitAt,
          lastFreeScanAt: times.lastFreeScanAt,
        });
      },

      markPendingPaywall: () => set({ pendingPaywall: true }),
      clearPendingPaywall: () => set({ pendingPaywall: false }),
      markFirstResultPaywallSeen: () => set({ firstResultPaywallSeen: true }),
      markScanIntroSeen: () => set({ scanIntroSeen: true }),
      dismissLowPack: (credits) => set({ lowPackDismissedAt: Math.max(0, Math.floor(credits)) }),
      markWinBackSeen: () => set({ winBackSeen: true }),
      rememberMoment: (summary) => {
        const current = get().lastMoment;
        if (
          current
          && current.imageUri === summary.imageUri
          && current.headline === summary.headline
          && current.call === summary.call
          && current.confidence === summary.confidence
        ) return;
        set({ lastMoment: summary });
      },

      ensureLocalUserId: () => {
        const existing = get().localUserId;
        if (existing) return existing;
        const created = `local-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
        set({ localUserId: created });
        return created;
      },

      stampFreeLimit: (now) => {
        const state = get();
        const stamped = stampMissingLimit({
          entitled: state.entitled,
          remainingFree: Math.max(0, FREE_LIFETIME_ANALYSES - state.lifetimeAnalysesUsed),
          scanCredits: state.scanCredits,
          freeLimitAt: state.freeLimitAt,
          lastFreeScanAt: state.lastFreeScanAt,
          now,
        });
        if (stamped !== state.freeLimitAt) set({ freeLimitAt: stamped });
        return stamped;
      },

      recordReturnVisit: (now) => {
        const count = get().returnVisitShownCount;
        const safe = Number.isFinite(count) ? count : 0;
        set({
          returnVisitShownCount: safe + 1,
          returnVisitShownAt: now,
        });
      },
    }),
    {
      name: "deerage-access-v3",
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (state) => ({
        entitled: state.entitled,
        planLabel: state.planLabel,
        activeEntitlementIds: state.activeEntitlementIds,
        activeProductIds: state.activeProductIds,
        lifetimeAnalysesUsed: state.lifetimeAnalysesUsed,
        scanCredits: state.scanCredits,
        packBuyer: state.packBuyer,
        lowPackDismissedAt: state.lowPackDismissedAt,
        localUserId: state.localUserId,
        firstResultPaywallSeen: state.firstResultPaywallSeen,
        scanIntroSeen: state.scanIntroSeen,
        lapsed: state.lapsed,
        winBackSeen: state.winBackSeen,
        lastMoment: state.lastMoment,
        freeLimitAt: state.freeLimitAt,
        lastFreeScanAt: state.lastFreeScanAt,
        returnVisitShownCount: state.returnVisitShownCount,
        returnVisitShownAt: state.returnVisitShownAt,
      }),
    },
  ),
);
