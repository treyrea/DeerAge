import {
  LAUNCH_UPDATE_WAIT_MS,
  applyLaunchUpdate,
  runLaunchUpdate,
  shouldHoldLaunchForUpdate,
  type LaunchUpdateClient,
  type LaunchUpdateTimeout,
} from "./launch-update";

const available = async () => ({ isAvailable: true, isRollBackToEmbedded: false });
const fetchedNew = async () => ({ isNew: true, isRollBackToEmbedded: false });

function client(overrides: Partial<LaunchUpdateClient> = {}): LaunchUpdateClient {
  return {
    isEnabled: true,
    runtimeVersion: "1.0.13",
    checkForUpdateAsync: async () => ({ isAvailable: false, isRollBackToEmbedded: false }),
    fetchUpdateAsync: async () => ({ isNew: false, isRollBackToEmbedded: false }),
    reloadAsync: async () => undefined,
    ...overrides,
  };
}

function hangingTimeout(): LaunchUpdateTimeout {
  return { promise: new Promise(() => undefined), cancel() {} };
}

describe("production update on every launch", () => {
  it("does not check for an update while developing", async () => {
    await expect(runLaunchUpdate()).resolves.toBe("skipped_dev");
  });

  it("holds the splash on any enabled production launch, embedded or not", () => {
    expect(shouldHoldLaunchForUpdate({ dev: false, e2e: false, enabled: true })).toBe(true);
    expect(shouldHoldLaunchForUpdate({ dev: true, e2e: false, enabled: true })).toBe(false);
    expect(shouldHoldLaunchForUpdate({ dev: false, e2e: true, enabled: true })).toBe(false);
    expect(shouldHoldLaunchForUpdate({ dev: false, e2e: false, enabled: false })).toBe(false);
  });

  it("reloads when the update is ready inside the wait", async () => {
    const reloadAsync = jest.fn(async () => undefined);
    const startTimeout = jest.fn(hangingTimeout);
    const result = await applyLaunchUpdate({
      client: client({ checkForUpdateAsync: available, fetchUpdateAsync: fetchedNew, reloadAsync }),
      startTimeout,
    });
    expect(result).toBe("reloaded");
    expect(reloadAsync).toHaveBeenCalledTimes(1);
    expect(startTimeout).toHaveBeenCalledWith(LAUNCH_UPDATE_WAIT_MS);
  });

  it("checks again on every later launch, not just the first", async () => {
    const reloadAsync = jest.fn(async () => undefined);
    const checkForUpdateAsync = jest.fn(available);
    for (let launch = 0; launch < 3; launch += 1) {
      await expect(
        applyLaunchUpdate({
          client: client({ checkForUpdateAsync, fetchUpdateAsync: fetchedNew, reloadAsync }),
          startTimeout: hangingTimeout,
        }),
      ).resolves.toBe("reloaded");
    }
    expect(checkForUpdateAsync).toHaveBeenCalledTimes(3);
    expect(reloadAsync).toHaveBeenCalledTimes(3);
  });

  it("does not loop: after the reload the next check finds nothing", async () => {
    const reloadAsync = jest.fn(async () => undefined);
    const result = await applyLaunchUpdate({
      client: client({ reloadAsync }),
      startTimeout: hangingTimeout,
    });
    expect(result).toBe("no_update");
    expect(reloadAsync).not.toHaveBeenCalled();
  });

  it("opens the app when the wait ends first, and the download keeps going", async () => {
    let release: (value: "timeout") => void = () => undefined;
    const timer: LaunchUpdateTimeout = {
      promise: new Promise((resolve) => {
        release = resolve;
      }),
      cancel() {},
    };
    let finishFetch: () => void = () => undefined;
    const fetchUpdateAsync = jest.fn(
      () =>
        new Promise<{ isNew: boolean; isRollBackToEmbedded: boolean }>((resolve) => {
          finishFetch = () => resolve({ isNew: true, isRollBackToEmbedded: false });
        }),
    );
    const reloadAsync = jest.fn(async () => undefined);
    const pending = applyLaunchUpdate({
      client: client({ checkForUpdateAsync: available, fetchUpdateAsync, reloadAsync }),
      startTimeout: () => timer,
    });
    await Promise.resolve();
    await Promise.resolve();
    release("timeout");
    await expect(pending).resolves.toBe("timeout");
    expect(fetchUpdateAsync).toHaveBeenCalledTimes(1);
    finishFetch();
    await Promise.resolve();
    // A download that finishes after the wait applies on the next start, not mid-session.
    expect(reloadAsync).not.toHaveBeenCalled();
  });

  it("starts normally when the check fails", async () => {
    const reloadAsync = jest.fn(async () => undefined);
    const result = await applyLaunchUpdate({
      client: client({
        checkForUpdateAsync: async () => {
          throw new Error("offline");
        },
        reloadAsync,
      }),
      startTimeout: hangingTimeout,
    });
    expect(result).toBe("error");
    expect(reloadAsync).not.toHaveBeenCalled();
  });

  it("does not reload when no update is published", async () => {
    const fetchUpdateAsync = jest.fn(fetchedNew);
    const reloadAsync = jest.fn(async () => undefined);
    const result = await applyLaunchUpdate({
      client: client({ fetchUpdateAsync, reloadAsync }),
      startTimeout: hangingTimeout,
    });
    expect(result).toBe("no_update");
    expect(fetchUpdateAsync).not.toHaveBeenCalled();
    expect(reloadAsync).not.toHaveBeenCalled();
  });

  it("does not reload a rollback onto the embedded bundle", async () => {
    const reloadAsync = jest.fn(async () => undefined);
    const result = await applyLaunchUpdate({
      client: client({
        checkForUpdateAsync: async () => ({ isAvailable: false, isRollBackToEmbedded: true }),
        reloadAsync,
      }),
      startTimeout: hangingTimeout,
    });
    expect(result).toBe("no_update");
    expect(reloadAsync).not.toHaveBeenCalled();
  });

  it("does not reload when the download is not new", async () => {
    const reloadAsync = jest.fn(async () => undefined);
    const result = await applyLaunchUpdate({
      client: client({
        checkForUpdateAsync: available,
        fetchUpdateAsync: async () => ({ isNew: false, isRollBackToEmbedded: false }),
        reloadAsync,
      }),
      startTimeout: hangingTimeout,
    });
    expect(result).toBe("no_update");
    expect(reloadAsync).not.toHaveBeenCalled();
  });

  it("does nothing when updates are disabled", async () => {
    const checkForUpdateAsync = jest.fn(available);
    const result = await applyLaunchUpdate({
      client: client({ isEnabled: false, checkForUpdateAsync }),
      startTimeout: hangingTimeout,
    });
    expect(result).toBe("skipped_disabled");
    expect(checkForUpdateAsync).not.toHaveBeenCalled();
  });
});
