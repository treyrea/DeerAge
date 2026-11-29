import type { AdMeasurementState } from "./metaAttribution";

export type AdMeasurementRow = {
  status: string;
  /** What a tap does: ask Apple's prompt, open iOS Settings, or nothing. */
  action: "ask" | "open_settings" | "none";
};

/** Plain words for the Settings row. Declining never changes how the app works. */
export function adMeasurementRow(state: AdMeasurementState): AdMeasurementRow {
  switch (state) {
    case "authorized":
      return { status: "On. Tap to change in iOS Settings.", action: "open_settings" };
    case "denied":
      return { status: "Off. Tap to change in iOS Settings.", action: "open_settings" };
    case "restricted":
      return { status: "Off. Restricted on this device.", action: "none" };
    case "notDetermined":
      return { status: "Not asked yet. Tap to choose.", action: "ask" };
    default:
      return { status: "Not available.", action: "none" };
  }
}
