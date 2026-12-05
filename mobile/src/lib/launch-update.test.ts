import {
  LAUNCH_UPDATE_WAIT_MS,
  applyLaunchUpdate,
  launchUpdateAttemptKey,
  runLaunchUpdate,
  shouldHoldLaunchForUpdate,
  type LaunchUpdateClient,
  type LaunchUpdateStorage,
  type LaunchUpdateTimeout,
} from "./launch-update";

function memoryStorage(initial: Record<string, string> = {}): LaunchUpdateStorage & { values: Record<string, string> } {
  const values = { ...initial };
  return {
    values,
    async getItem(key) {
      return Object.prototype.hasOwnProperty.call(values, key) ? values[key] : null;
    },
    async setItem(key, value) {
      values[key] = value;
    },
  };
}

function client(overrides: Partial<LaunchUpdateClient> = {}): LaunchUpdateClient {
  return {
    isEnabled: true,
    isEmbeddedLaunch: true,
    runtimeVersion: "1.0.12",
    checkForUpdateAsync: async () => ({ isAvailable: false, isRollBackToEmbedded: false }),
    fetchUpdateAsync: async () => ({ isNew: false, isRollBackToEmbedded: false }),
    reloadAsync: async () => undefined,
    ...overrides,
  };
}

function hangingTimeout(): LaunchUpdateTimeout {
  return { promise: new Promise(() => undefined), cancel() {} };
}

describe("first-launch production update", () => {
  it("does not check for an update while developing", async () => {
    await expect(runLaunchUpdate()).resolves.toBe("skipped_dev");
  });

  it("holds the splash only for an embedded production launch", () => {
    expect(shouldHoldLaunchForUpdate({ dev: false, e2e: false, enabled: true, embeddedLaunch: true })).toBe(true);
    expect(shouldHoldLaunchForUpdate({ dev: true, e2e: false, enabled: true, embeddedLaunch: true })).toBe(false);
    expect(shouldHoldLaunchForUpdate({ dev: false, e2e: true, enabled: true, embeddedLaunch: true })).toBe(false);
    expect(shouldHoldLaunchForUpdate({ dev: false, e2e: false, enabled: false, embeddedLaunch: true })).toBe(false);
    expect(shouldHoldLaunchForUpdate({ dev: false, e2e: false, enabled: true, embeddedLaunch: false })).toBe(false);
  });

  it("reloads once when the update is ready inside the wait", async () => {
    const storage = memoryStorage();
    const reloadAsync = jest.fn(async () => undefined);
    const startTimeout = jest.fn(hangingTimeout);
    const result = await applyLaunchUpdate({
      client: client({
        checkForUpdateAsync: async () => ({ isAvailable: true, isRollBackToEmbedded: false }),
        fetchUpdateAsync: async () => ({ isNew: true, isRollBackToEmbedded: false }),
        reloadAsync,
      }),
      storage,
      startTimeout,
    });
    expect(result).toBe("reloaded");
    expect(reloadAsync).toHaveBeenCalledTimes(1);
    expect(startTimeout).toHaveBeenCalledWith(LAUNCH_UPDATE_WAIT_MS);
    expect(storage.values[launchUpdateAttemptKey("1.0.12")]).toBe("1");

    const second = await applyLaunchUpdate({
      client: client({
        checkForUpdateAsync: async () => ({ isAvailable: true, isRollBackToEmbedded: false }),
        fetchUpdateAsync: async () => ({ isNew: true, isRollBackToEmbedded: false }),
        reloadAsync,
      }),
      storage,
      startTimeout,
    });
    expect(second).toBe("skipped_already_attempted");
    expect(reloadAsync).toHaveBeenCalledTimes(1);
  });

  it("gives the next runtime its own first launch", async () => {
    const storage = memoryStorage({ [launchUpdateAttemptKey("1.0.11")]: "1" });
    const reloadAsync = jest.fn(async () => undefined);
    const result = await applyLaunchUpdate({
      client: client({
        runtimeVersion: "1.0.12",
        checkForUpdateAsync: async () => ({ isAvailable: true, isRollBackToEmbedded: false }),
        fetchUpdateAsync: async () => ({ isNew: true, isRollBackToEmbedded: false }),
        reloadAsync,
      }),
      storage,
      startTimeout: hangingTimeout,
    });
    expect(result).toBe("reloaded");
    expect(reloadAsync).toHaveBeenCalledTimes(1);
  });

  it("starts the embedded bundle when the wait ends first", async () => {
    let release: (value: "timeout") => void = () => undefined;
    const timer: LaunchUpdateTimeout = {
      promise: new Promise((resolve) => {
        release = resolve;
      }),
      cancel() {},
    };
    const reloadAsync = jest.fn(async () => undefined);
    const pending = applyLaunchUpdate({
      client: client({
        checkForUpdateAsync: () => new Promise(() => undefined),
        reloadAsync,
      }),
      storage: memoryStorage(),
      startTimeout: () => timer,
    });
    release("timeout");
    await expect(pending).resolves.toBe("timeout");
    expect(reloadAsync).not.toHaveBeenCalled();
  });

  it("starts normally when the check fails and does not reload again", async () => {
    const storage = memoryStorage();
    const reloadAsync = jest.fn(async () => undefined);
    const result = await applyLaunchUpdate({
      client: client({
        checkForUpdateAsync: async () => {
          throw new Error("offline");
        },
        reloadAsync,
      }),
      storage,
      startTimeout: hangingTimeout,
    });
    expect(result).toBe("error");
    expect(reloadAsync).not.toHaveBeenCalled();
    expect(storage.values[launchUpdateAttemptKey("1.0.12")]).toBe("1");

    const second = await applyLaunchUpdate({
      client: client({
        checkForUpdateAsync: () => new Promise(() => undefined),
        reloadAsync,
      }),
      storage,
      startTimeout: hangingTimeout,
    });
    expect(second).toBe("skipped_already_attempted");
    expect(reloadAsync).not.toHaveBeenCalled();
  });

  it("does not reload when no update is published", async () => {
    const fetchUpdateAsync = jest.fn(async () => ({ isNew: true, isRollBackToEmbedded: false }));
    const reloadAsync = jest.fn(async () => undefined);
    const result = await applyLaunchUpdate({
      client: client({ fetchUpdateAsync, reloadAsync }),
      storage: memoryStorage(),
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
      storage: memoryStorage(),
      startTimeout: hangingTimeout,
    });
    expect(result).toBe("no_update");
    expect(reloadAsync).not.toHaveBeenCalled();
  });

  it("does not reload when the download is not new", async () => {
    const reloadAsync = jest.fn(async () => undefined);
    const result = await applyLaunchUpdate({
      client: client({
        checkForUpdateAsync: async () => ({ isAvailable: true, isRollBackToEmbedded: false }),
        fetchUpdateAsync: async () => ({ isNew: false, isRollBackToEmbedded: false }),
        reloadAsync,
      }),
      storage: memoryStorage(),
      startTimeout: hangingTimeout,
    });
    expect(result).toBe("no_update");
    expect(reloadAsync).not.toHaveBeenCalled();
  });

  it("does not reload when the attempt cannot be recorded", async () => {
    const reloadAsync = jest.fn(async () => undefined);
    const result = await applyLaunchUpdate({
      client: client({
        checkForUpdateAsync: async () => ({ isAvailable: true, isRollBackToEmbedded: false }),
        fetchUpdateAsync: async () => ({ isNew: true, isRollBackToEmbedded: false }),
        reloadAsync,
      }),
      storage: {
        async getItem() {
          return null;
        },
        async setItem() {
          throw new Error("storage full");
        },
      },
      startTimeout: hangingTimeout,
    });
    expect(result).toBe("error");
    expect(reloadAsync).not.toHaveBeenCalled();
  });

  it("does not wait on a launch that is already running an update", async () => {
    const reloadAsync = jest.fn(async () => undefined);
    const result = await applyLaunchUpdate({
      client: client({
        isEmbeddedLaunch: false,
        checkForUpdateAsync: () => new Promise(() => undefined),
        reloadAsync,
      }),
      storage: memoryStorage(),
      startTimeout: hangingTimeout,
    });
    expect(result).toBe("skipped_not_embedded");
    expect(reloadAsync).not.toHaveBeenCalled();
  });

  it("does nothing when updates are disabled", async () => {
    const checkForUpdateAsync = jest.fn(async () => ({ isAvailable: true, isRollBackToEmbedded: false }));
    const result = await applyLaunchUpdate({
      client: client({ isEnabled: false, checkForUpdateAsync }),
      storage: memoryStorage(),
      startTimeout: hangingTimeout,
    });
    expect(result).toBe("skipped_disabled");
    expect(checkForUpdateAsync).not.toHaveBeenCalled();
  });
});
