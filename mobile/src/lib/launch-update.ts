/**
 * SDK 54 expo-updates with fallbackToCacheTimeout 0 launches the cached or
 * embedded bundle at once, then downloads in the background and applies that
 * download only on a later cold start. A phone that was closed too soon, or
 * reinstalled, could stay on an old bundle. So on EVERY production launch the
 * app checks for an update and waits at most LAUNCH_UPDATE_WAIT_MS. If the
 * update is ready inside the wait it reloads once into it. If not, the app
 * opens as it is, the download keeps going, and it applies on the next start.
 * A reload lands on the new update, so the next check finds nothing and does
 * not loop. app.json sets checkAutomatically to ON_ERROR_RECOVERY so native
 * startup adds no wait of its own. No signal still opens the current bundle.
 */

export const LAUNCH_UPDATE_WAIT_MS = 3000;

export type LaunchUpdateResult =
  | "skipped_dev"
  | "skipped_disabled"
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
  runtimeVersion: string | null;
  checkForUpdateAsync: () => Promise<LaunchUpdateCheck>;
  fetchUpdateAsync: () => Promise<LaunchUpdateFetch>;
  reloadAsync: () => Promise<void>;
}

export interface LaunchUpdateTimeout {
  promise: Promise<"timeout">;
  cancel: () => void;
}

export function shouldHoldLaunchForUpdate(input: {
  dev: boolean;
  e2e: boolean;
  enabled: boolean;
}): boolean {
  return !input.dev && !input.e2e && input.enabled;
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

export async function applyLaunchUpdate(input: {
  client: LaunchUpdateClient;
  waitMs?: number;
  startTimeout?: (ms: number) => LaunchUpdateTimeout;
}): Promise<LaunchUpdateResult> {
  const client = input.client;
  if (!client.isEnabled) return "skipped_disabled";

  const timer = (input.startTimeout ?? defaultTimeout)(input.waitMs ?? LAUNCH_UPDATE_WAIT_MS);
  try {
    // downloadNewUpdate never throws, so if the wait ends first it keeps
    // running in the background and applies on the next cold start.
    const downloaded = await Promise.race([downloadNewUpdate(client), timer.promise]);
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
    return await applyLaunchUpdate({
      client: {
        isEnabled: true,
        runtimeVersion: Updates.runtimeVersion ?? "",
        checkForUpdateAsync: () => Updates.checkForUpdateAsync(),
        fetchUpdateAsync: () => Updates.fetchUpdateAsync(),
        reloadAsync: () => Updates.reloadAsync(),
      },
    });
  } catch {
    return "error";
  }
}
