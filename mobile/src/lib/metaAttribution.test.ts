import { Platform } from "react-native";

const mockPurchases = {
  collectDeviceIdentifiers: jest.fn(() => Promise.resolve()),
  setFBAnonymousID: jest.fn((_id: string | null) => Promise.resolve()),
};

const mockSettings = {
  setAutoLogAppEventsEnabled: jest.fn(),
  setAdvertiserIDCollectionEnabled: jest.fn(),
  initializeSDK: jest.fn(),
  setAdvertiserTrackingEnabled: jest.fn(() => Promise.resolve(true)),
};

const mockLogger = {
  logEvent: jest.fn(),
  getAnonymousID: jest.fn(() => Promise.resolve("anon-123")),
};

jest.mock("react-native-purchases", () => ({
  __esModule: true,
  default: {
    collectDeviceIdentifiers: () => mockPurchases.collectDeviceIdentifiers(),
    setFBAnonymousID: (id: string | null) => mockPurchases.setFBAnonymousID(id),
  },
}));

jest.mock("react-native-fbsdk-next", () => ({
  Settings: mockSettings,
  AppEventsLogger: mockLogger,
}));

import { linkMetaAttribution } from "./metaAttribution";

describe("Meta attribution", () => {
  const originalOs = Platform.OS;

  beforeEach(() => {
    Platform.OS = "ios";
    mockPurchases.collectDeviceIdentifiers.mockClear();
    mockPurchases.setFBAnonymousID.mockClear();
    mockPurchases.collectDeviceIdentifiers.mockImplementation(() => Promise.resolve());
    mockPurchases.setFBAnonymousID.mockImplementation(() => Promise.resolve());
    mockSettings.setAutoLogAppEventsEnabled.mockClear();
    mockSettings.setAdvertiserIDCollectionEnabled.mockClear();
    mockSettings.initializeSDK.mockClear();
    mockSettings.setAdvertiserTrackingEnabled.mockClear();
    mockLogger.logEvent.mockClear();
    mockLogger.getAnonymousID.mockClear();
    mockLogger.getAnonymousID.mockImplementation(() => Promise.resolve("anon-123"));
  });

  afterAll(() => {
    Platform.OS = originalOs;
  });

  it("logs activation once and sets the Meta anonymous id", async () => {
    await linkMetaAttribution();
    expect(mockSettings.setAutoLogAppEventsEnabled).toHaveBeenCalledWith(false);
    expect(mockSettings.setAdvertiserIDCollectionEnabled).toHaveBeenCalledWith(false);
    expect(mockSettings.initializeSDK).toHaveBeenCalledTimes(1);
    expect(mockLogger.logEvent).toHaveBeenCalledTimes(1);
    expect(mockLogger.logEvent).toHaveBeenCalledWith("fb_mobile_activate_app");
    expect(mockPurchases.collectDeviceIdentifiers).toHaveBeenCalledTimes(1);
    expect(mockPurchases.setFBAnonymousID).toHaveBeenCalledTimes(1);
    expect(mockPurchases.setFBAnonymousID).toHaveBeenCalledWith("anon-123");
    expect(mockSettings.setAdvertiserTrackingEnabled).not.toHaveBeenCalled();
  });

  it("does the same on Android", async () => {
    Platform.OS = "android";
    await linkMetaAttribution();
    expect(mockLogger.logEvent).toHaveBeenCalledTimes(1);
    expect(mockPurchases.setFBAnonymousID).toHaveBeenCalledWith("anon-123");
  });

  it("does nothing on web", async () => {
    Platform.OS = "web";
    await linkMetaAttribution();
    expect(mockSettings.initializeSDK).not.toHaveBeenCalled();
    expect(mockLogger.logEvent).not.toHaveBeenCalled();
    expect(mockPurchases.collectDeviceIdentifiers).not.toHaveBeenCalled();
    expect(mockPurchases.setFBAnonymousID).not.toHaveBeenCalled();
  });

  it("does not throw when the anonymous id cannot be read", async () => {
    mockLogger.getAnonymousID.mockImplementation(() => Promise.reject(new Error("no id")));
    await expect(linkMetaAttribution()).resolves.toBeUndefined();
    expect(mockLogger.logEvent).toHaveBeenCalledTimes(1);
    expect(mockPurchases.setFBAnonymousID).not.toHaveBeenCalled();
  });

  it("does not store an empty anonymous id", async () => {
    mockLogger.getAnonymousID.mockImplementation(() => Promise.resolve("  "));
    await linkMetaAttribution();
    expect(mockPurchases.setFBAnonymousID).not.toHaveBeenCalled();
  });
});
