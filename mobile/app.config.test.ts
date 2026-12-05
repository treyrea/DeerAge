type ExpoPlugin = string | [string, Record<string, unknown>];

type ExpoConfigFile = () => {
  expo: {
    version?: string;
    runtimeVersion?: { policy?: string };
    updates?: {
      enabled?: boolean;
      checkAutomatically?: string;
      fallbackToCacheTimeout?: number;
      url?: string;
    };
    plugins: ExpoPlugin[];
    ios?: { infoPlist?: Record<string, unknown> };
  };
};

function loadConfig(): ReturnType<ExpoConfigFile> {
  jest.resetModules();
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const config = require("./app.config") as ExpoConfigFile;
  return config();
}

function pluginProps(config: ReturnType<ExpoConfigFile>): Record<string, unknown> | undefined {
  const plugin = config.expo.plugins.find(
    (item) => Array.isArray(item) && item[0] === "react-native-fbsdk-next",
  );
  return Array.isArray(plugin) ? plugin[1] : undefined;
}

describe("Meta config plugin", () => {
  const originalAppId = process.env.FACEBOOK_APP_ID;
  const originalToken = process.env.FACEBOOK_CLIENT_TOKEN;

  afterEach(() => {
    if (originalAppId === undefined) delete process.env.FACEBOOK_APP_ID;
    else process.env.FACEBOOK_APP_ID = originalAppId;
    if (originalToken === undefined) delete process.env.FACEBOOK_CLIENT_TOKEN;
    else process.env.FACEBOOK_CLIENT_TOKEN = originalToken;
  });

  it("omits the plugin when the EAS values are missing", () => {
    delete process.env.FACEBOOK_APP_ID;
    delete process.env.FACEBOOK_CLIENT_TOKEN;
    const warn = jest.spyOn(console, "warn").mockImplementation(() => undefined);
    const config = loadConfig();
    warn.mockRestore();
    expect(pluginProps(config)).toBeUndefined();
  });

  it("reads the App ID and client token from the environment and keeps the Meta SDK from starting at launch", () => {
    process.env.FACEBOOK_APP_ID = "1234567890";
    process.env.FACEBOOK_CLIENT_TOKEN = "client-token-placeholder";
    const config = loadConfig();
    expect(pluginProps(config)).toEqual({
      appID: "1234567890",
      clientToken: "client-token-placeholder",
      displayName: "DeerAge",
      scheme: "fb1234567890",
      advertiserIDCollectionEnabled: false,
      autoLogAppEventsEnabled: false,
      isAutoInitEnabled: false,
    });
  });

  it("ships 1.0.12 and lets the first JS launch apply an update, not native startup", () => {
    delete process.env.FACEBOOK_APP_ID;
    delete process.env.FACEBOOK_CLIENT_TOKEN;
    const warn = jest.spyOn(console, "warn").mockImplementation(() => undefined);
    const config = loadConfig();
    warn.mockRestore();
    expect(config.expo.version).toBe("1.0.12");
    expect(config.expo.runtimeVersion).toEqual({ policy: "appVersion" });
    expect(config.expo.updates).toMatchObject({
      enabled: true,
      checkAutomatically: "ON_ERROR_RECOVERY",
      fallbackToCacheTimeout: 0,
    });
  });

  it("declares the tracking prompt text through expo-tracking-transparency only", () => {
    process.env.FACEBOOK_APP_ID = "1234567890";
    process.env.FACEBOOK_CLIENT_TOKEN = "client-token-placeholder";
    const config = loadConfig();
    expect(pluginProps(config)?.iosUserTrackingPermission).toBeUndefined();
    const att = config.expo.plugins.find(
      (item) => Array.isArray(item) && item[0] === "expo-tracking-transparency",
    );
    expect(Array.isArray(att) ? att[1].userTrackingPermission : undefined).toBe(
      "Lets DeerAge measure which Facebook and Instagram ads bring hunters to the app. We never sell your data.",
    );
  });
});
