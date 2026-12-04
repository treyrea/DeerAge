/**
 * Sends the paywall price log. A failure here must not change the screen.
 * The app user id is the same id scans use (RevenueCat, or the local fallback).
 */

import * as Application from "expo-application";
import Constants from "expo-constants";
import { Platform } from "react-native";
import type { PurchasesOfferings } from "react-native-purchases";
import { apiBaseUrl, currentAppUserId } from "../api/proxy";
import {
  PAYWALL_OFFERINGS_TIMEOUT_MS,
  classifyPaywallSnapshot,
  offeringsFactsFromResult,
  paywallToken,
  type OfferingsFacts,
  type PaywallClassification,
} from "./paywall-log";
import { isRevenueCatConfigured, revenueCatKeyPresent, type RevenueCatResult } from "./revenuecatClient";

export interface PaywallLogSession {
  notConfigured: () => void;
  resolved: (result: RevenueCatResult<PurchasesOfferings>) => void;
}

function text(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed ? trimmed : null;
}

function routeReason(value: string | null): string | null {
  if (!value || !/^[a-z0-9_]{1,32}$/.test(value)) return null;
  return value;
}

function readUpdates(): {
  updateId: string | null;
  runtimeVersion: string | null;
  channel: string | null;
  embeddedLaunch: boolean | null;
} {
  try {
    // A failed updates read must not take down the paywall. The store binary already includes this module.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const Updates = require("expo-updates") as {
      updateId?: unknown;
      runtimeVersion?: unknown;
      channel?: unknown;
      isEmbeddedLaunch?: unknown;
    };
    return {
      updateId: text(Updates.updateId),
      runtimeVersion: text(Updates.runtimeVersion),
      channel: text(Updates.channel),
      embeddedLaunch: typeof Updates.isEmbeddedLaunch === "boolean" ? Updates.isEmbeddedLaunch : null,
    };
  } catch {
    return { updateId: null, runtimeVersion: null, channel: null, embeddedLaunch: null };
  }
}

function buildFacts(): {
  appVersion: string | null;
  nativeAppVersion: string | null;
  updateId: string | null;
  runtimeVersion: string | null;
  channel: string | null;
  embeddedLaunch: boolean | null;
  platform: "ios" | "android" | "web" | "unknown";
} {
  const updates = readUpdates();
  const platform = Platform.OS === "ios" || Platform.OS === "android" || Platform.OS === "web"
    ? Platform.OS
    : "unknown";
  return {
    appVersion: text(Constants.expoConfig?.version) ?? text(Constants.nativeAppVersion),
    nativeAppVersion: text(Application.nativeApplicationVersion) ?? text(Constants.nativeAppVersion),
    updateId: updates.updateId,
    runtimeVersion: updates.runtimeVersion,
    channel: updates.channel,
    embeddedLaunch: updates.embeddedLaunch,
    platform,
  };
}

function monotonicClock(): () => number {
  let last = 0;
  return () => {
    const now = Date.now();
    last = Math.max(now, last + 1);
    return last;
  };
}

async function postPaywallLog(body: Record<string, unknown>): Promise<void> {
  const base = apiBaseUrl();
  if (!base) return;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8_000);
  try {
    await fetch(`${base}/api/paywall-log`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
  } catch {
    // A missed log must not change the paywall.
  } finally {
    clearTimeout(timer);
  }
}

function bodyFrom(
  appUserId: string,
  reportedAt: number,
  classified: PaywallClassification,
  reason: string | null,
): Record<string, unknown> {
  const build = buildFacts();
  return {
    appUserId,
    reportedAt,
    outcome: classified.outcome,
    appUserIdKind: classified.appUserIdKind,
    revenueCatConfigured: classified.revenueCatConfigured,
    revenueCatKeyPresent: classified.revenueCatKeyPresent,
    offeringId: classified.offeringId,
    currentOfferingId: classified.currentOfferingId,
    packagesWithPrice: classified.packagesWithPrice,
    packagesMissingPrice: classified.packagesMissingPrice,
    pricedPlans: classified.pricedPlans,
    errorCode: classified.errorCode,
    errorName: classified.errorName,
    appVersion: paywallToken(build.appVersion),
    nativeAppVersion: paywallToken(build.nativeAppVersion),
    updateId: paywallToken(build.updateId),
    runtimeVersion: paywallToken(build.runtimeVersion),
    channel: paywallToken(build.channel),
    embeddedLaunch: build.embeddedLaunch,
    platform: build.platform,
    reason: routeReason(reason),
  };
}

export function beginPaywallLog(input: {
  offeringId: string;
  seasonProductId: string;
  monthlyProductId: string;
  reason: string | null;
}): PaywallLogSession {
  const nextReportedAt = monotonicClock();
  const keyPresent = revenueCatKeyPresent();
  const configured = isRevenueCatConfigured();
  const idPromise = currentAppUserId()
    .then((id) => id.trim())
    .catch(() => "");
  let finished = false;

  const emit = (phase: "opened" | "timeout" | "resolved", offerings: OfferingsFacts | null) => {
    const reportedAt = nextReportedAt();
    void (async () => {
      try {
        const appUserId = await idPromise;
        if (!appUserId) return;
        const classified = classifyPaywallSnapshot({
          phase,
          appUserId,
          revenueCatKeyPresent: keyPresent,
          revenueCatConfigured: configured,
          offerings,
          seasonProductId: input.seasonProductId,
          monthlyProductId: input.monthlyProductId,
        });
        await postPaywallLog(bodyFrom(appUserId, reportedAt, classified, input.reason));
      } catch {
        // A missed log must not change the paywall.
      }
    })();
  };

  const timer = setTimeout(() => {
    if (finished) return;
    emit("timeout", null);
  }, PAYWALL_OFFERINGS_TIMEOUT_MS);

  emit("opened", null);

  const finish = (offerings: OfferingsFacts) => {
    if (finished) return;
    finished = true;
    clearTimeout(timer);
    emit("resolved", offerings);
  };

  return {
    notConfigured: () => {
      finish({
        ok: false,
        reason: "not_configured",
        errorCode: null,
        errorName: null,
        currentOfferingId: null,
        offeringId: null,
        packages: [],
      });
    },
    resolved: (result) => {
      finish(offeringsFactsFromResult(result, input.offeringId));
    },
  };
}
