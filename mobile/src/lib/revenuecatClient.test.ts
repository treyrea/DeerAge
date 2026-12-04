import { Platform } from "react-native";

const mockLinkMetaAttribution = jest.fn(() => Promise.resolve());

jest.mock("./metaAttribution", () => ({
  linkMetaAttribution: () => mockLinkMetaAttribution(),
}));

const mockPurchases = {
  setLogHandler: jest.fn(),
  configure: jest.fn(),
  enableAdServicesAttributionTokenCollection: jest.fn(() => Promise.resolve()),
  LOG_LEVEL: { ERROR: "ERROR" },
};

jest.mock("react-native-purchases", () => ({
  __esModule: true,
  default: {
    setLogHandler: (logLevel: unknown, message: unknown) => mockPurchases.setLogHandler(logLevel, message),
    configure: (configuration: unknown) => mockPurchases.configure(configuration),
    enableAdServicesAttributionTokenCollection: () => mockPurchases.enableAdServicesAttributionTokenCollection(),
    LOG_LEVEL: mockPurchases.LOG_LEVEL,
  },
  PURCHASE_TYPE: { INAPP: "INAPP" },
}));

function boot(
  os: "ios" | "android" | "web",
  enableAdServices: () => Promise<void> = () => Promise.resolve(),
  linkMeta: () => Promise<void> = () => Promise.resolve(),
): void {
  jest.resetModules();
  jest.doMock("react-native", () => {
    const actual = jest.requireActual("react-native");
    actual.Platform.OS = os;
    return actual;
  });
  mockPurchases.setLogHandler.mockClear();
  mockPurchases.configure.mockClear();
  mockPurchases.enableAdServicesAttributionTokenCollection.mockClear();
  mockPurchases.enableAdServicesAttributionTokenCollection.mockImplementation(enableAdServices);
  mockLinkMetaAttribution.mockClear();
  mockLinkMetaAttribution.mockImplementation(linkMeta);
  if (os === "android") {
    process.env.EXPO_PUBLIC_REVENUECAT_GOOGLE_KEY = "goog_test";
    delete process.env.EXPO_PUBLIC_REVENUECAT_APPLE_KEY;
  } else if (os === "ios") {
    process.env.EXPO_PUBLIC_REVENUECAT_APPLE_KEY = "appl_test";
    delete process.env.EXPO_PUBLIC_REVENUECAT_GOOGLE_KEY;
  } else {
    delete process.env.EXPO_PUBLIC_REVENUECAT_APPLE_KEY;
    delete process.env.EXPO_PUBLIC_REVENUECAT_GOOGLE_KEY;
  }
  // The client reads the platform and the API key when it is first imported.
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require("./revenuecatClient");
}

describe("Apple Search Ads attribution", () => {
  const originalOs = Platform.OS;
  const originalApple = process.env.EXPO_PUBLIC_REVENUECAT_APPLE_KEY;
  const originalGoogle = process.env.EXPO_PUBLIC_REVENUECAT_GOOGLE_KEY;

  afterAll(() => {
    Platform.OS = originalOs;
    if (originalApple === undefined) delete process.env.EXPO_PUBLIC_REVENUECAT_APPLE_KEY;
    else process.env.EXPO_PUBLIC_REVENUECAT_APPLE_KEY = originalApple;
    if (originalGoogle === undefined) delete process.env.EXPO_PUBLIC_REVENUECAT_GOOGLE_KEY;
    else process.env.EXPO_PUBLIC_REVENUECAT_GOOGLE_KEY = originalGoogle;
  });

  it("collects the AdServices token once on iOS, after configure", () => {
    boot("ios");
    expect(mockPurchases.configure).toHaveBeenCalledTimes(1);
    expect(mockPurchases.enableAdServicesAttributionTokenCollection).toHaveBeenCalledTimes(1);
    expect(mockPurchases.configure.mock.invocationCallOrder[0]).toBeLessThan(
      mockPurchases.enableAdServicesAttributionTokenCollection.mock.invocationCallOrder[0],
    );
    expect(mockLinkMetaAttribution).toHaveBeenCalledTimes(1);
  });

  it("does not collect the AdServices token on Android", () => {
    boot("android");
    expect(mockPurchases.configure).toHaveBeenCalledTimes(1);
    expect(mockPurchases.enableAdServicesAttributionTokenCollection).not.toHaveBeenCalled();
    expect(mockLinkMetaAttribution).toHaveBeenCalledTimes(1);
  });

  it("reports whether a key is present without returning the key", () => {
    boot("ios");
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const client = require("./revenuecatClient") as {
      revenueCatKeyPresent: () => boolean;
      isRevenueCatConfigured: () => boolean;
    };
    expect(client.revenueCatKeyPresent()).toBe(true);
    expect(client.isRevenueCatConfigured()).toBe(true);
    expect(String(client.revenueCatKeyPresent())).not.toContain("appl");

    mockPurchases.configure.mockImplementation(() => {
      throw new Error("configure failed");
    });
    boot("ios");
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const thrown = require("./revenuecatClient") as typeof client;
    expect(thrown.revenueCatKeyPresent()).toBe(true);
    expect(thrown.isRevenueCatConfigured()).toBe(false);
    mockPurchases.configure.mockImplementation(() => undefined);

    boot("web");
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const web = require("./revenuecatClient") as typeof client;
    expect(web.revenueCatKeyPresent()).toBe(false);
    expect(web.isRevenueCatConfigured()).toBe(false);
  });

  it("does not throw when token collection rejects or throws", async () => {
    expect(() => boot("ios", () => Promise.reject(new Error("token rejected")))).not.toThrow();
    await new Promise((resolve) => setImmediate(resolve));
    expect(mockPurchases.enableAdServicesAttributionTokenCollection).toHaveBeenCalledTimes(1);

    expect(() =>
      boot("ios", () => {
        throw new Error("token threw");
      }),
    ).not.toThrow();
    expect(mockPurchases.configure).toHaveBeenCalledTimes(1);
  });
});
