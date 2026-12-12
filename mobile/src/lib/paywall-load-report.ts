/**
 * Sends the paywall price-load outcome to the server.
 * A failure here does not change the paywall.
 */

import { Platform } from "react-native";
import * as Application from "expo-application";
import Constants from "expo-constants";
import { apiBaseUrl } from "../api/proxy";
import { useSubscriptionStore } from "../state/subscriptionStore";
import { flushOfflineTelemetry, noteConnectivityMiss } from "./offline-telemetry-client";
import { paywallMissReason } from "./offline-telemetry";
import {
  PAYWALL_OFFERINGS_TIMEOUT_MS,
  classifyAppUserId,
  classifyOfferings,
  offeringsErrorFacts,
  withPackProduct,
  type AppUserIdKind,
  type ClassifiedOfferings,
  type RawOfferings,
  type RawPackage,
} from "../../../shared/paywall-load";
import { getRevenueCatAppUserId, isRevenueCatEnabled } from "./revenuecatClient";

interface PackageSnapshot {
  identifier?: string;
  product?: { identifier?: string; priceString?: string | null; price?: number | null } | null;
}

interface OfferingSnapshot {
  identifier?: string;
  availablePackages?: PackageSnapshot[];
}

interface OfferingsSnapshot {
  ok: boolean;
  reason?: string;
  error?: unknown;
  data?: {
    current?: OfferingSnapshot | null;
    all?: Record<string, OfferingSnapshot | null | undefined>;
  };
}

export interface PaywallLoadWatch {
  sdkKeyPresent: boolean;
  preferredOfferingId: string;
  seasonProductId: string;
  monthlyProductId: string;
  packProductId?: string;
  offerings: Promise<unknown> | null;
  /** Consumable lookup. The Weekend Pack is not in the subscription offering. */
  storeProducts?: Promise<unknown> | null;
  /** Omitted by older builds. The server still stores the row. */
  placement?: "first_result" | "quota" | null;
}

function asSnapshot(value: unknown): OfferingsSnapshot | null {
  if (!value || typeof value !== "object") return null;
  const row = value as Record<string, unknown>;
  if (row.ok === false) {
    return { ok: false, reason: typeof row.reason === "string" ? row.reason : "", error: row.error };
  }
  if (row.ok !== true || !row.data || typeof row.data !== "object") return null;
  return { ok: true, data: row.data as OfferingsSnapshot["data"] };
}

function rawFromSnapshot(snapshot: OfferingsSnapshot, preferredOfferingId: string): RawOfferings {
  if (!snapshot.ok) {
    const facts = offeringsErrorFacts(snapshot.error);
    return { ok: false, reason: snapshot.reason, errorCode: facts.errorCode, errorName: facts.errorName };
  }
  const current = snapshot.data?.current ?? null;
  if (!current) return { ok: true, currentOfferingId: "", packages: [] };
  const preferred = preferredOfferingId ? snapshot.data?.all?.[preferredOfferingId] : undefined;
  const presented = preferred ?? current;
  const packages: RawPackage[] = (presented?.availablePackages ?? []).map((pkg) => ({
    packageId: pkg.identifier,
    productId: pkg.product?.identifier,
    priceString: pkg.product?.priceString,
    price: pkg.product?.price,
  }));
  return {
    ok: true,
    currentOfferingId: current.identifier ?? "",
    presentedOfferingId: presented?.identifier ?? "",
    packages,
  };
}

function classifiedFrom(input: PaywallLoadWatch, result: unknown, error: unknown): ClassifiedOfferings {
  const ids = {
    seasonProductId: input.seasonProductId,
    monthlyProductId: input.monthlyProductId,
    packProductId: input.packProductId,
  };
  if (error) {
    const facts = offeringsErrorFacts(error);
    return classifyOfferings({
      sdkKeyPresent: input.sdkKeyPresent,
      raw: { ok: false, reason: "sdk_error", errorCode: facts.errorCode || "sdk_error", errorName: facts.errorName },
      ...ids,
    });
  }
  const snapshot = asSnapshot(result);
  if (!snapshot) {
    return classifyOfferings({
      sdkKeyPresent: input.sdkKeyPresent,
      raw: { ok: false, reason: "sdk_error", errorCode: "sdk_error" },
      ...ids,
    });
  }
  return classifyOfferings({
    sdkKeyPresent: input.sdkKeyPresent,
    raw: snapshot.ok
      ? rawFromSnapshot(snapshot, input.preferredOfferingId)
      : { ok: false, reason: snapshot.reason, ...offeringsErrorFacts(snapshot.error) },
    ...ids,
  });
}

async function runtimeFacts(): Promise<Record<string, unknown>> {
  const appVersion = typeof Constants.expoConfig?.version === "string" ? Constants.expoConfig.version.trim() : "";
  const nativeAppVersion = typeof Application.nativeApplicationVersion === "string" ? Application.nativeApplicationVersion.trim() : "";
  const nativeBuild = typeof Application.nativeBuildVersion === "string" ? Application.nativeBuildVersion.trim() : "";
  let updateId = "";
  let runtimeVersion = "";
  let channel = "";
  let embeddedLaunch: boolean | null = null;
  try {
    const updates = await import("expo-updates");
    if (typeof updates.updateId === "string") updateId = updates.updateId;
    if (typeof updates.runtimeVersion === "string") runtimeVersion = updates.runtimeVersion;
    if (typeof updates.channel === "string") channel = updates.channel;
    if (typeof updates.isEmbeddedLaunch === "boolean") embeddedLaunch = updates.isEmbeddedLaunch;
  } catch {
    // Store build vs OTA stays blank. The paywall still opens.
  }
  const platform = Platform.OS === "ios" || Platform.OS === "android" ? Platform.OS : "other";
  return { appVersion, nativeAppVersion, nativeBuild, updateId, runtimeVersion, channel, embeddedLaunch, platform };
}

/** The app user id already stored on the paywall log. Onboarding uses the same id. */
export async function loggedAppUserId(): Promise<string> {
  const who = await resolveIdentity(isRevenueCatEnabled());
  return who.appUserId;
}

async function resolveIdentity(sdkKeyPresent: boolean): Promise<{ appUserId: string; appUserIdKind: AppUserIdKind; sdkKeyPresent: boolean }> {
  if (!sdkKeyPresent) {
    const appUserId = useSubscriptionStore.getState().ensureLocalUserId();
    return { appUserId, appUserIdKind: classifyAppUserId(appUserId), sdkKeyPresent: false };
  }
  let rcId = "";
  try {
    rcId = (await getRevenueCatAppUserId()).trim();
  } catch {
    rcId = "";
  }
  if (rcId) return { appUserId: rcId, appUserIdKind: classifyAppUserId(rcId), sdkKeyPresent: true };
  const appUserId = useSubscriptionStore.getState().ensureLocalUserId();
  return { appUserId, appUserIdKind: classifyAppUserId(appUserId), sdkKeyPresent: true };
}

async function post(body: Record<string, unknown>): Promise<void> {
  const base = apiBaseUrl();
  if (!base) return;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    await fetch(`${base}/api/paywall-load`, {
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

function delay(ms: number): Promise<void> {
  if (ms <= 0) return Promise.resolve();
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

async function run(input: PaywallLoadWatch): Promise<void> {
  const started = Date.now();
  let settled = input.offerings == null;
  let result: unknown = null;
  let rejected: unknown = null;
  if (input.offerings) {
    input.offerings.then(
      (value) => {
        settled = true;
        result = value;
      },
      (error) => {
        settled = true;
        rejected = error;
      },
    );
  }

  let packSettled = !input.storeProducts;
  let packResult: unknown = null;
  if (input.storeProducts) {
    input.storeProducts.then(
      (value) => {
        packSettled = true;
        packResult = value;
      },
      () => {
        packSettled = true;
        packResult = { ok: false };
      },
    );
  }

  const attachPack = (classified: ClassifiedOfferings): ClassifiedOfferings => {
    if (!input.packProductId || !packSettled) return classified;
    return withPackProduct(classified, input.packProductId, packResult);
  };

  const who = await resolveIdentity(input.sdkKeyPresent);
  const facts = await runtimeFacts();
  const placement = input.placement === "first_result" || input.placement === "quota" ? input.placement : "";
  const common = { ...who, ...facts, ...(placement ? { placement } : {}) };

  if (!input.sdkKeyPresent) {
    await post({ ...common, phase: "opened", hung: false, ...classifyOfferings({ sdkKeyPresent: false, raw: null }) });
    return;
  }

  await post({ ...common, phase: "opened", hung: false, ...classifyOfferings({ sdkKeyPresent: true, raw: null }) });

  const postOfferings = async (classified: ClassifiedOfferings, hung: boolean): Promise<void> => {
    if (classified.offerings === "loaded" && input.packProductId && input.storeProducts && !packSettled) {
      const extra = PAYWALL_OFFERINGS_TIMEOUT_MS - (Date.now() - started);
      if (extra > 0) {
        await Promise.race([
          input.storeProducts.then(() => undefined, () => undefined),
          delay(extra),
        ]);
      }
    }
    await post({ ...common, phase: "offerings", hung, ...attachPack(classified) });
    if (classified.offerings !== "loaded" || !input.packProductId || !input.storeProducts || packSettled) return;
    try {
      await input.storeProducts;
    } catch {
      // The rejection handler already recorded a miss.
    }
    await post({ ...common, phase: "offerings", hung: false, ...attachPack(classified) });
  };

  const remaining = PAYWALL_OFFERINGS_TIMEOUT_MS - (Date.now() - started);
  if (!settled) await delay(remaining);
  if (!settled) {
    notePaywallMiss({ hung: true });
    await post({ ...common, phase: "offerings", hung: true, ...classifyOfferings({ sdkKeyPresent: true, raw: null }) });
    try {
      const finalResult = await input.offerings;
      const classified = classifiedFrom(input, finalResult, null);
      if (classified.offerings === "loaded") flushPaywallLog();
      await postOfferings(classified, false);
    } catch (error) {
      await postOfferings(classifiedFrom(input, null, error), false);
    }
    return;
  }
  const classified = classifiedFrom(input, rejected ? null : result, rejected);
  if (classified.offerings === "loaded") flushPaywallLog();
  else notePaywallMiss({ error: rejected, errorCode: classified.errorCode });
  await postOfferings(classified, false);
}

function notePaywallMiss(input: { hung?: boolean; error?: unknown; errorCode?: string }): void {
  try {
    const reason = paywallMissReason(input);
    if (!reason) return;
    noteConnectivityMiss("paywall", reason);
  } catch {
    // A missed log must not change the paywall.
  }
}

function flushPaywallLog(): void {
  try {
    flushOfflineTelemetry();
  } catch {
    // A missed flush must not change the paywall.
  }
}

/** The hunter left the first-result paywall to use a remaining free scan. */
export function reportKeepFree(): void {
  try {
    void (async () => {
      const sdkKeyPresent = isRevenueCatEnabled();
      const who = await resolveIdentity(sdkKeyPresent);
      const facts = await runtimeFacts();
      await post({
        ...who,
        ...facts,
        placement: "first_result",
        phase: "keep_free",
        hung: false,
        ...classifyOfferings({ sdkKeyPresent, raw: null }),
      });
    })().catch(() => {});
  } catch {
    // A missed log must not change the paywall.
  }
}

/** Fire-and-forget. Does not change what the paywall shows or sells. */
export function reportPaywallLoad(input: PaywallLoadWatch): void {
  try {
    void run(input).catch(() => {});
  } catch {
    // A missed log must not change the paywall.
  }
}
