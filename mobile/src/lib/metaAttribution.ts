import { Platform } from "react-native";
import Purchases from "react-native-purchases";

const LOG_PREFIX = "[Meta]";

/**
 * Event name logged by the native Meta AppEvents.activateApp().
 * react-native-fbsdk-next 13.4.3 does not export activateApp().
 */
const ACTIVATE_APP = "fb_mobile_activate_app";

type FacebookSdk = {
  Settings: {
    setAutoLogAppEventsEnabled: (enabled: boolean) => void;
    setAdvertiserIDCollectionEnabled: (enabled: boolean) => void;
    initializeSDK: () => void;
  };
  AppEventsLogger: {
    logEvent: (eventName: string) => void;
    getAnonymousID: () => Promise<string | null>;
  };
};

function loadFacebookSdk(): FacebookSdk | null {
  try {
    // The native module ships in the 1.0.10 binary. Missing it must not crash startup.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return require("react-native-fbsdk-next") as FacebookSdk;
  } catch (error) {
    console.log(`${LOG_PREFIX} SDK unavailable:`, error);
    return null;
  }
}

/**
 * Logs a Meta app activation and stores the Meta anonymous id on the RevenueCat
 * subscriber as $fbAnonId. Automatic purchase logging stays off so RevenueCat
 * is the only sender of purchase events. Does not request tracking permission.
 */
export async function linkMetaAttribution(): Promise<void> {
  if (Platform.OS === "web") return;
  const sdk = loadFacebookSdk();
  if (!sdk) return;

  try {
    sdk.Settings.setAutoLogAppEventsEnabled(false);
    sdk.Settings.setAdvertiserIDCollectionEnabled(false);
    sdk.Settings.initializeSDK();
    sdk.AppEventsLogger.logEvent(ACTIVATE_APP);
  } catch (error) {
    console.log(`${LOG_PREFIX} activation failed:`, error);
  }

  try {
    await Purchases.collectDeviceIdentifiers();
  } catch (error) {
    console.log(`${LOG_PREFIX} device identifiers failed:`, error);
  }

  try {
    const anonymousId = (await sdk.AppEventsLogger.getAnonymousID())?.trim();
    if (!anonymousId) return;
    await Purchases.setFBAnonymousID(anonymousId);
  } catch (error) {
    console.log(`${LOG_PREFIX} anonymous id failed:`, error);
  }
}
