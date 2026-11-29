import { Platform } from "react-native";
import Purchases from "react-native-purchases";
import {
  getTrackingPermissionsAsync,
  requestTrackingPermissionsAsync,
  PermissionStatus,
} from "expo-tracking-transparency";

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
    setAdvertiserTrackingEnabled: (enabled: boolean) => Promise<boolean>;
    initializeSDK: () => void;
  };
  AppEventsLogger: {
    logEvent: (eventName: string) => void;
    getAnonymousID: () => Promise<string | null>;
  };
};

/** RevenueCat's $attConsentStatus values. */
export type AttConsentStatus = "authorized" | "denied" | "notDetermined" | "restricted";

function loadFacebookSdk(): FacebookSdk | null {
  try {
    // The native module ships in the 1.0.10+ binary. Missing it must not crash startup.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return require("react-native-fbsdk-next") as FacebookSdk;
  } catch (error) {
    console.log(`${LOG_PREFIX} SDK unavailable:`, error);
    return null;
  }
}

function toConsentStatus(status: PermissionStatus): AttConsentStatus {
  if (status === PermissionStatus.GRANTED) return "authorized";
  if (status === PermissionStatus.UNDETERMINED) return "notDetermined";
  return "denied";
}

let metaEnabled = false;
let promptedThisSession = false;

/** Test hook: forget what this session already did. */
export function resetMetaAttributionForTests(): void {
  metaEnabled = false;
  promptedThisSession = false;
}

async function reportConsent(status: AttConsentStatus): Promise<void> {
  try {
    await Purchases.setAttributes({ $attConsentStatus: status });
  } catch (error) {
    console.log(`${LOG_PREFIX} consent status failed:`, error);
  }
}

/**
 * Starts Meta measurement. Called only after the hunter allowed tracking in
 * Apple's prompt. Nothing here runs before that, and the native Meta SDK is
 * not auto-initialized at launch (FacebookAutoInitEnabled is false).
 * Order: tracking flag, ad id collection, SDK init, activation, then the
 * device identifiers and Meta anonymous id go to RevenueCat.
 */
async function enableMetaTracking(): Promise<void> {
  if (metaEnabled) return;
  const sdk = loadFacebookSdk();
  if (!sdk) return;
  metaEnabled = true;

  try {
    await sdk.Settings.setAdvertiserTrackingEnabled(true);
    sdk.Settings.setAutoLogAppEventsEnabled(false);
    sdk.Settings.setAdvertiserIDCollectionEnabled(true);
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

/**
 * Runs at launch. Reads Apple's tracking status without asking. If the hunter
 * already allowed tracking, Meta measurement starts. In every other case the
 * Meta SDK is never touched and no Meta identifier goes to RevenueCat; only
 * the consent status is recorded. iOS only: Meta stays off elsewhere.
 */
export async function linkMetaAttribution(): Promise<void> {
  if (Platform.OS !== "ios") return;
  try {
    const { status } = await getTrackingPermissionsAsync();
    const consent = toConsentStatus(status);
    await reportConsent(consent);
    if (consent === "authorized") await enableMetaTracking();
  } catch (error) {
    console.log(`${LOG_PREFIX} tracking status failed:`, error);
  }
}

/**
 * Shows Apple's tracking prompt once the first scan result is on screen.
 * Asks only while the status is undetermined, never while the app is in the
 * background, and at most once per session. Declining leaves Meta off.
 */
export async function requestTrackingAfterResult(
  appIsActive: () => boolean = () => true,
): Promise<void> {
  if (Platform.OS !== "ios" || promptedThisSession) return;
  try {
    const current = await getTrackingPermissionsAsync();
    if (current.status !== PermissionStatus.UNDETERMINED || !current.canAskAgain) return;
    if (!appIsActive()) return;
    promptedThisSession = true;
    const answer = await requestTrackingPermissionsAsync();
    const consent = toConsentStatus(answer.status);
    await reportConsent(consent);
    if (consent === "authorized") await enableMetaTracking();
  } catch (error) {
    console.log(`${LOG_PREFIX} tracking prompt failed:`, error);
  }
}
