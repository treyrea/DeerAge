import { Platform } from "react-native";

const mockPurchases = {
  collectDeviceIdentifiers: jest.fn(() => Promise.resolve()),
  setFBAnonymousID: jest.fn((_id: string | null) => Promise.resolve()),
  setAttributes: jest.fn((_a: Record<string, string | null>) => Promise.resolve()),
};

const mockSettings = {
  setAutoLogAppEventsEnabled: jest.fn(),
  setAdvertiserIDCollectionEnabled: jest.fn(),
  initializeSDK: jest.fn(),
  setAdvertiserTrackingEnabled: jest.fn((_e: boolean) => Promise.resolve(true)),
};

const mockLogger = {
  logEvent: jest.fn(),
  getAnonymousID: jest.fn(() => Promise.resolve("anon-123")),
};

type Perm = { status: string; canAskAgain: boolean; granted: boolean; expires: "never" };
const mockAtt = {
  get: jest.fn((): Promise<Perm> => Promise.resolve(perm("undetermined", true))),
  request: jest.fn((): Promise<Perm> => Promise.resolve(perm("granted", false))),
};

function perm(status: string, canAskAgain: boolean): Perm {
  return { status, canAskAgain, granted: status === "granted", expires: "never" };
}

jest.mock("react-native-purchases", () => ({
  __esModule: true,
  default: {
    collectDeviceIdentifiers: () => mockPurchases.collectDeviceIdentifiers(),
    setFBAnonymousID: (id: string | null) => mockPurchases.setFBAnonymousID(id),
    setAttributes: (a: Record<string, string | null>) => mockPurchases.setAttributes(a),
  },
}));

jest.mock("react-native-fbsdk-next", () => ({
  Settings: mockSettings,
  AppEventsLogger: mockLogger,
}));

jest.mock("expo-tracking-transparency", () => ({
  PermissionStatus: { UNDETERMINED: "undetermined", GRANTED: "granted", DENIED: "denied" },
  getTrackingPermissionsAsync: () => mockAtt.get(),
  requestTrackingPermissionsAsync: () => mockAtt.request(),
}));

import {
  linkMetaAttribution,
  readAdMeasurementState,
  requestTrackingAfterResult,
  resetMetaAttributionForTests,
} from "./metaAttribution";

function expectMetaUntouched() {
  expect(mockSettings.setAdvertiserTrackingEnabled).not.toHaveBeenCalled();
  expect(mockSettings.setAdvertiserIDCollectionEnabled).not.toHaveBeenCalled();
  expect(mockSettings.setAutoLogAppEventsEnabled).not.toHaveBeenCalled();
  expect(mockSettings.initializeSDK).not.toHaveBeenCalled();
  expect(mockLogger.logEvent).not.toHaveBeenCalled();
  expect(mockLogger.getAnonymousID).not.toHaveBeenCalled();
  expect(mockPurchases.setFBAnonymousID).not.toHaveBeenCalled();
  expect(mockPurchases.collectDeviceIdentifiers).not.toHaveBeenCalled();
}

describe("Meta attribution gated on Apple's tracking permission", () => {
  const originalOs = Platform.OS;

  beforeEach(() => {
    Platform.OS = "ios";
    resetMetaAttributionForTests();
    for (const fn of [
      ...Object.values(mockPurchases),
      ...Object.values(mockSettings),
      ...Object.values(mockLogger),
      mockAtt.get,
      mockAtt.request,
    ]) {
      fn.mockClear();
    }
    mockAtt.get.mockImplementation(() => Promise.resolve(perm("undetermined", true)));
    mockAtt.request.mockImplementation(() => Promise.resolve(perm("granted", false)));
    mockLogger.getAnonymousID.mockImplementation(() => Promise.resolve("anon-123"));
  });

  afterAll(() => {
    Platform.OS = originalOs;
  });

  describe("at launch", () => {
    it("does not touch Meta or send an identifier while undetermined, and never asks", async () => {
      await linkMetaAttribution();
      expectMetaUntouched();
      expect(mockAtt.request).not.toHaveBeenCalled();
      expect(mockPurchases.setAttributes).toHaveBeenCalledWith({ $attConsentStatus: "notDetermined" });
    });

    it("stays off when tracking was denied", async () => {
      mockAtt.get.mockImplementation(() => Promise.resolve(perm("denied", false)));
      await linkMetaAttribution();
      expectMetaUntouched();
      expect(mockPurchases.setAttributes).toHaveBeenCalledWith({ $attConsentStatus: "denied" });
    });

    it("starts Meta in order when tracking was already allowed", async () => {
      mockAtt.get.mockImplementation(() => Promise.resolve(perm("granted", false)));
      await linkMetaAttribution();
      expect(mockPurchases.setAttributes).toHaveBeenCalledWith({ $attConsentStatus: "authorized" });
      expect(mockSettings.setAdvertiserTrackingEnabled).toHaveBeenCalledWith(true);
      expect(mockSettings.setAutoLogAppEventsEnabled).toHaveBeenCalledWith(false);
      expect(mockSettings.setAdvertiserIDCollectionEnabled).toHaveBeenCalledWith(true);
      expect(mockSettings.initializeSDK).toHaveBeenCalledTimes(1);
      expect(mockLogger.logEvent).toHaveBeenCalledTimes(1);
      expect(mockLogger.logEvent).toHaveBeenCalledWith("fb_mobile_activate_app");
      expect(mockPurchases.collectDeviceIdentifiers).toHaveBeenCalledTimes(1);
      expect(mockPurchases.setFBAnonymousID).toHaveBeenCalledWith("anon-123");
      expect(mockAtt.request).not.toHaveBeenCalled();
      const tracking = mockSettings.setAdvertiserTrackingEnabled.mock.invocationCallOrder[0];
      const init = mockSettings.initializeSDK.mock.invocationCallOrder[0];
      const log = mockLogger.logEvent.mock.invocationCallOrder[0];
      expect(tracking).toBeLessThan(init);
      expect(init).toBeLessThan(log);
    });

    it("does nothing on Android and web", async () => {
      for (const os of ["android", "web"] as const) {
        Platform.OS = os;
        await linkMetaAttribution();
        await requestTrackingAfterResult();
      }
      expectMetaUntouched();
      expect(mockAtt.get).not.toHaveBeenCalled();
      expect(mockAtt.request).not.toHaveBeenCalled();
      expect(mockPurchases.setAttributes).not.toHaveBeenCalled();
    });

    it("does not throw if the status cannot be read", async () => {
      mockAtt.get.mockImplementation(() => Promise.reject(new Error("no att")));
      await expect(linkMetaAttribution()).resolves.toBeUndefined();
      expectMetaUntouched();
    });
  });

  describe("after the first result", () => {
    it("asks once and starts Meta only after the hunter allows", async () => {
      await requestTrackingAfterResult();
      expect(mockAtt.request).toHaveBeenCalledTimes(1);
      expect(mockPurchases.setAttributes).toHaveBeenCalledWith({ $attConsentStatus: "authorized" });
      expect(mockSettings.initializeSDK).toHaveBeenCalledTimes(1);
      expect(mockLogger.logEvent).toHaveBeenCalledWith("fb_mobile_activate_app");
      expect(mockPurchases.setFBAnonymousID).toHaveBeenCalledWith("anon-123");
      expect(mockSettings.setAdvertiserTrackingEnabled).toHaveBeenCalledWith(true);
    });

    it("keeps Meta off when the hunter declines", async () => {
      mockAtt.request.mockImplementation(() => Promise.resolve(perm("denied", false)));
      await requestTrackingAfterResult();
      expect(mockAtt.request).toHaveBeenCalledTimes(1);
      expectMetaUntouched();
      expect(mockPurchases.setAttributes).toHaveBeenCalledWith({ $attConsentStatus: "denied" });
    });

    it("does not ask again once the hunter has answered", async () => {
      mockAtt.get.mockImplementation(() => Promise.resolve(perm("denied", false)));
      await requestTrackingAfterResult();
      expect(mockAtt.request).not.toHaveBeenCalled();
      expectMetaUntouched();
    });

    it("asks even if the JavaScript AppState looks stale, because iOS decides whether it can show", async () => {
      const outcome = await requestTrackingAfterResult();
      expect(outcome).toBe("done");
      expect(mockAtt.request).toHaveBeenCalledTimes(1);
    });

    it("reports not_shown when iOS returns undetermined, and allows another ask", async () => {
      mockAtt.request.mockImplementation(() => Promise.resolve(perm("undetermined", true)));
      expect(await requestTrackingAfterResult()).toBe("not_shown");
      expectMetaUntouched();
      mockAtt.request.mockImplementation(() => Promise.resolve(perm("granted", false)));
      expect(await requestTrackingAfterResult()).toBe("done");
      expect(mockAtt.request).toHaveBeenCalledTimes(2);
      expect(mockSettings.initializeSDK).toHaveBeenCalledTimes(1);
    });

    it("reports error when the status cannot be read", async () => {
      mockAtt.get.mockImplementation(() => Promise.reject(new Error("no att")));
      expect(await requestTrackingAfterResult()).toBe("error");
      expect(mockAtt.request).not.toHaveBeenCalled();
    });

    it("force asks again from Settings after a not-shown session ask", async () => {
      await requestTrackingAfterResult();
      mockAtt.get.mockImplementation(() => Promise.resolve(perm("undetermined", true)));
      expect(await requestTrackingAfterResult()).toBe("skipped");
      expect(await requestTrackingAfterResult({ force: true })).toBe("done");
    });

    it("reads the Settings state without asking", async () => {
      expect(await readAdMeasurementState()).toBe("notDetermined");
      mockAtt.get.mockImplementation(() => Promise.resolve(perm("granted", false)));
      expect(await readAdMeasurementState()).toBe("authorized");
      mockAtt.get.mockImplementation(() => Promise.resolve(perm("denied", false)));
      expect(await readAdMeasurementState()).toBe("denied");
      mockAtt.get.mockImplementation(() => Promise.reject(new Error("x")));
      expect(await readAdMeasurementState()).toBe("unavailable");
      expect(mockAtt.request).not.toHaveBeenCalled();
      Platform.OS = "android";
      expect(await readAdMeasurementState()).toBe("unavailable");
    });

    it("asks at most once per session", async () => {
      mockAtt.request.mockImplementation(() => Promise.resolve(perm("denied", false)));
      await requestTrackingAfterResult();
      mockAtt.get.mockImplementation(() => Promise.resolve(perm("undetermined", true)));
      await requestTrackingAfterResult();
      expect(mockAtt.request).toHaveBeenCalledTimes(1);
    });

    it("starts Meta only once if launch and prompt both see consent", async () => {
      mockAtt.get.mockImplementation(() => Promise.resolve(perm("granted", false)));
      await linkMetaAttribution();
      await linkMetaAttribution();
      expect(mockSettings.initializeSDK).toHaveBeenCalledTimes(1);
      expect(mockLogger.logEvent).toHaveBeenCalledTimes(1);
    });

    it("still logs activation when the anonymous id cannot be read", async () => {
      mockLogger.getAnonymousID.mockImplementation(() => Promise.reject(new Error("no id")));
      await requestTrackingAfterResult();
      expect(mockLogger.logEvent).toHaveBeenCalledTimes(1);
      expect(mockPurchases.setFBAnonymousID).not.toHaveBeenCalled();
    });

    it("does not store an empty anonymous id", async () => {
      mockLogger.getAnonymousID.mockImplementation(() => Promise.resolve("  "));
      await requestTrackingAfterResult();
      expect(mockPurchases.setFBAnonymousID).not.toHaveBeenCalled();
    });
  });
});
