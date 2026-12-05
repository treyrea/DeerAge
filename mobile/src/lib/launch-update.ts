/**
 * A fresh install launches the JS embedded in the native binary. SDK 54
 * expo-updates treats fallbackToCacheTimeout 0 as "launch now", then downloads
 * in the background and applies that download on the next cold start. Hunters
 * use their free scans in the first session, so the first embedded launch
 * waits at most LAUNCH_UPDATE_WAIT_MS and reloads once if the production
 * update is ready.
 *
 * The wait is recorded per runtime and is not repeated. Later launches,
 * including another launch that is still on the embedded bundle, only
 * download in the background. app.json sets checkAutomatically to
 * ON_ERROR_RECOVERY so native startup does not add its own wait on every
 * cold start. No signal still opens the embedded bundle.
 */

export const LAUNCH_UPDATE_WAIT_MS = 3000;

export type LaunchUpdateResult =
  | "skipped_dev"
  | "skipped_disabled"
  | "skipped_not_embedded"
  | "skipped_already_attempted"
  | "no_update"
  | "timeout"
  | "error"
  | "reloaded";

export interface LaunchUpdateCheck {
  isAvailable: boolean;
  isRollBackToEmbedded: boolean;
}

export interface LaunchUpdateFetch {
  isNew: boolean;
  isRollBackToEmbedded: boolean;
}

export interface LaunchUpdateClient {
  isEnabled: boolean;
  isEmbeddedLaunch: boolean;
  runtimeVersion: string | null;
  checkForUpdateAsync: () => Promise<LaunchUpdateCheck>;
  fetchUpdateAsync: () => Promise<LaunchUpdateFetch>;
  reloadAsync: () => Promise<void>;
}

export interface LaunchUpdateStorage {
  getItem: (key: string) => Promise<string | null>;
  setItem: (key: string, value: string) => Promise<void>;
}

export interface LaunchUpdateTimeout {
  promise: Promise<"timeout">;
  cancel: () => void;
}

export function launchUpdateAttemptKey(runtimeVersion: string | null | undefined): string {
  const runtime = runtimeVersion?.trim() || "unknown";
  return `deerage.launch-update.attempted.${runtime}`;
}

export function shouldHoldLaunchForUpdate(input: {
  dev: boolean;
  e2e: boolean;
  enabled: boolean;
  embeddedLaunch: boolean;
}): boolean {
  return !input.dev && !input.e2e && input.enabled && input.embeddedLaunch;
}

function defaultTimeout(ms: number): LaunchUpdateTimeout {
  let timer: ReturnType<typeof setTimeout> | undefined;
  return {
    promise: new Promise((resolve) => {
      timer = setTimeout(() => resolve("timeout"), ms);
    }),
    cancel() {
      if (timer !== undefined) clearTimeout(timer);
    },
  };
}

async function readAttempt(storage: LaunchUpdateStorage, key: string): Promise<"yes" | "no" | "error"> {
  try {
    const value = await storage.getItem(key);
    return value ? "yes" : "no";
  } catch {
    return "error";
  }
}

async function downloadNewUpdate(client: LaunchUpdateClient): Promise<"ready" | "no_update" | "error"> {
  try {
    const check = await client.checkForUpdateAsync();
    if (!check.isAvailable || check.isRollBackToEmbedded) return "no_update";
    const fetched = await client.fetchUpdateAsync();
    if (!fetched.isNew || fetched.isRollBackToEmbedded) return "no_update";
    return "ready";
  } catch {
    return "error";
  }
}

function prefetch(client: LaunchUpdateClient): void {
  void downloadNewUpdate(client);
}

async function markAndDownload(
  storage: LaunchUpdateStorage,
  key: string,
  client: LaunchUpdateClient,
): Promise<"ready" | "no_update" | "error"> {
  try {
    await storage.setItem(key, "1");
  } catch {
    return "error";
  }
  return downloadNewUpdate(client);
}

export async function applyLaunchUpdate(input: {
  client: LaunchUpdateClient;
  storage: LaunchUpdateStorage;
  waitMs?: number;
  startTimeout?: (ms: number) => LaunchUpdateTimeout;
}): Promise<LaunchUpdateResult> {
  const client = input.client;
  if (!client.isEnabled) return "skipped_disabled";
  if (!client.isEmbeddedLaunch) {
    prefetch(client);
    return "skipped_not_embedded";
  }

  const waitMs = input.waitMs ?? LAUNCH_UPDATE_WAIT_MS;
  const timer = (input.startTimeout ?? defaultTimeout)(waitMs);
  const key = launchUpdateAttemptKey(client.runtimeVersion);
  try {
    const attempted = await Promise.race([
      readAttempt(input.storage, key),
      timer.promise.then(() => "timeout" as const),
    ]);
    if (attempted === "timeout") {
      prefetch(client);
      return "timeout";
    }
    if (attempted === "error") {
      prefetch(client);
      return "error";
    }
    if (attempted === "yes") {
      prefetch(client);
      return "skipped_already_attempted";
    }

    const downloaded = await Promise.race([markAndDownload(input.storage, key, client), timer.promise]);
    if (downloaded !== "ready") return downloaded;
    try {
      await client.reloadAsync();
      return "reloaded";
    } catch {
      return "error";
    }
  } finally {
    timer.cancel();
  }
}

/** Production entry. Development and e2e builds do not call the updates service. */
export async function runLaunchUpdate(): Promise<LaunchUpdateResult> {
  if (typeof __DEV__ === "undefined" || __DEV__) return "skipped_dev";
  try {
    const { e2eEnabled } = await import("../e2e/flags");
    if (e2eEnabled) return "skipped_disabled";
    const Updates = await import("expo-updates");
    if (!Updates.isEnabled) return "skipped_disabled";
    const { default: AsyncStorage } = await import("@react-native-async-storage/async-storage");
    return await applyLaunchUpdate({
      client: {
        isEnabled: true,
        isEmbeddedLaunch: Updates.isEmbeddedLaunch,
        runtimeVersion: Updates.runtimeVersion ?? "",
        checkForUpdateAsync: () => Updates.checkForUpdateAsync(),
        fetchUpdateAsync: () => Updates.fetchUpdateAsync(),
        reloadAsync: () => Updates.reloadAsync(),
      },
      storage: AsyncStorage,
    });
  } catch {
    return "error";
  }
}
