/**
 * On-device queue for offline telemetry.
 * AsyncStorage plus fetch. No new native modules, so an Expo OTA can ship it.
 * Nothing here reads or writes entitlement. A failure is ignored.
 */

import AsyncStorage from "@react-native-async-storage/async-storage";
import Constants from "expo-constants";
import { Platform } from "react-native";
import { resolveApiBaseUrl } from "../api/endpoint";
import { ciApiBaseUrl } from "../e2e/ci-endpoint";
import { useSubscriptionStore } from "../state/subscriptionStore";
import { getRevenueCatAppUserId } from "./revenuecatClient";
import {
  accessBand,
  appendEvent,
  beginGuideVisit,
  clipToken,
  connectivityReason,
  enqueueGuideSession,
  flushQueue,
  guideAgeToken,
  newEventId,
  parseQueue,
  serializeQueue,
  traitCount,
  type AccessBand,
  type FailureKind,
  type OfflineEvent,
  type QueueState,
  type TransportReason,
} from "./offline-telemetry";

const STORAGE_KEY = "deerage.offlineTelemetry.v1";

interface RuntimeFacts {
  appVersion: string;
  updateId: string;
  runtimeVersion: string;
  platform: string;
}

let chain: Promise<void> = Promise.resolve();
let factsTask: Promise<RuntimeFacts> | null = null;

function run(task: () => Promise<void>): void {
  chain = chain.then(task).catch(() => undefined);
}

function within<T>(promise: Promise<T>, ms: number, fallback: T): Promise<T> {
  return new Promise((resolve) => {
    const timer = setTimeout(() => resolve(fallback), ms);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      () => {
        clearTimeout(timer);
        resolve(fallback);
      },
    );
  });
}

function apiBase(): string {
  const extra = Constants.expoConfig?.extra as { apiBaseUrl?: unknown } | undefined;
  return resolveApiBaseUrl(process.env.EXPO_PUBLIC_API_BASE_URL, extra?.apiBaseUrl, ciApiBaseUrl);
}

function syncFacts(): RuntimeFacts {
  const version = Constants.expoConfig?.version;
  const appVersion = typeof version === "string" ? version.trim() : "";
  const platform = Platform.OS === "ios" || Platform.OS === "android" ? Platform.OS : "other";
  return { appVersion, updateId: "", runtimeVersion: "", platform };
}

function runtimeFacts(): Promise<RuntimeFacts> {
  if (!factsTask) factsTask = loadRuntimeFacts();
  return within(factsTask, 2000, syncFacts());
}

async function loadRuntimeFacts(): Promise<RuntimeFacts> {
  const base = syncFacts();
  try {
    const updates = await import("expo-updates");
    return {
      ...base,
      updateId: typeof updates.updateId === "string" ? updates.updateId : "",
      runtimeVersion: typeof updates.runtimeVersion === "string" ? updates.runtimeVersion : "",
    };
  } catch {
    return base;
  }
}

function currentAccess(): AccessBand {
  try {
    const state = useSubscriptionStore.getState();
    return accessBand({ entitled: state.entitled, canStart: state.canStartAnalysis() });
  } catch {
    return "unknown";
  }
}

async function currentAppUserId(): Promise<string> {
  try {
    const rc = (await within(getRevenueCatAppUserId(), 2000, "")).trim();
    if (rc) return rc;
  } catch {
    // The local id still matches the paywall log.
  }
  try {
    return useSubscriptionStore.getState().ensureLocalUserId();
  } catch {
    return "";
  }
}

async function loadRaw(): Promise<string | null> {
  try {
    return await AsyncStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
}

async function saveRaw(raw: string): Promise<void> {
  await AsyncStorage.setItem(STORAGE_KEY, raw);
}

async function update(mutate: (state: QueueState) => QueueState): Promise<void> {
  const state = parseQueue(await loadRaw());
  await saveRaw(serializeQueue(mutate(state)));
}

async function buildEvent(input: {
  kind: OfflineEvent["kind"];
  reason: OfflineEvent["reason"];
  access: AccessBand;
  traits: number;
  ageClass: string;
}): Promise<OfflineEvent> {
  const facts = await runtimeFacts();
  return {
    id: newEventId(),
    at: new Date().toISOString(),
    kind: input.kind,
    reason: input.reason,
    access: input.access,
    traits: traitCount(input.traits),
    ageClass: guideAgeToken(input.ageClass),
    appVersion: clipToken(facts.appVersion, 32),
    updateId: clipToken(facts.updateId, 80),
    runtimeVersion: clipToken(facts.runtimeVersion, 64),
    platform: facts.platform,
  };
}

/** Records a failure only when the error is the network or a request timeout. */
export function noteRequestFailure(kind: FailureKind, error: unknown): void {
  try {
    const reason = connectivityReason(error);
    if (!reason) return;
    noteConnectivityMiss(kind, reason);
  } catch {
    // A missed log must not change the purchase.
  }
}

/** Scan, score, paywall, or purchase failed because the request could not finish. */
export function noteConnectivityMiss(kind: FailureKind, reason: TransportReason): void {
  try {
    if (kind !== "scan" && kind !== "score" && kind !== "paywall" && kind !== "purchase") return;
    if (reason !== "network" && reason !== "timeout") return;
    const access = currentAccess();
    run(async () => {
      const event = await buildEvent({ kind, reason, access, traits: 0, ageClass: "" });
      await update((state) => appendEvent(state, event));
    });
  } catch {
    // A missed log must not change the scan or the paywall.
  }
}

/** The hunter opened the Offline Aging Guide. */
export function noteGuideOpen(): void {
  try {
    run(async () => {
      const event = await buildEvent({
        kind: "guide_open",
        reason: "open",
        access: "unknown",
        traits: 0,
        ageClass: "",
      });
      await update((state) => beginGuideVisit(state, event));
    });
  } catch {
    // A missed log must not change the guide.
  }
}

/** One marker for this visit. Later scores replace it until the queue flushes. */
export function noteGuideSession(traits: number, ageClass: string): void {
  try {
    const counted = traitCount(traits);
    const age = guideAgeToken(ageClass);
    if (counted <= 0 && !age) return;
    run(async () => {
      const event = await buildEvent({
        kind: "guide_session",
        reason: "session",
        access: "unknown",
        traits: counted,
        ageClass: age,
      });
      await update((state) => enqueueGuideSession(state, event));
    });
  } catch {
    // A missed log must not change the guide.
  }
}

async function postBatch(body: { appUserId: string; events: OfflineEvent[] }): Promise<{ status: number; body: unknown } | null> {
  const base = apiBase();
  if (!base) return null;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const response = await fetch(`${base}/api/offline-log`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    const payload = (await response.json().catch(() => null)) as unknown;
    return { status: response.status, body: payload };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/** Sends queued events. Leaves the queue in place unless the server names the ids it took. */
export function flushOfflineTelemetry(): void {
  try {
    run(() => flushQueue({
      load: loadRaw,
      save: saveRaw,
      post: postBatch,
      appUserId: currentAppUserId,
    }));
  } catch {
    // A missed flush must not change the screen that triggered it.
  }
}
