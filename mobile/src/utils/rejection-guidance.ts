/**
 * What to try after a photo is turned away, and the line that the scan was not spent.
 * The server already refunds these. The screen should say so.
 */

import { isNotLiveRejection, notLiveTips } from "./not-live";

export const SCAN_NOT_USED = "This photo did not use a scan.";

const REFUNDED = new Set([
  "not_deer",
  "no_deer",
  "no_antlers",
  "no_body",
  "no_body_visible",
  "poor_quality",
  "unreadable",
  "retake",
  "too_small",
  "head_mount",
  "timeout",
  "upstream",
]);

export function scanWasRefunded(code: string | null | undefined): boolean {
  return Boolean(code && REFUNDED.has(code));
}

/** Short next steps for this rejection. Empty when the screen already has its own sentence. */
export function rejectionTips(code: string | null | undefined, message?: string | null): string[] {
  if (isNotLiveRejection(code, message)) {
    return notLiveTips(message) ?? [
      "Point DeerAge at a live buck standing broadside.",
      "A mount, decoy, or drawing does not get an age.",
    ];
  }
  if (code === "no_antlers") {
    return [
      "DeerAge reads live bucks. A doe, or a deer with no antlers in the frame, does not get an age.",
      "If he is a buck, include the top of his head with his chest, belly, and legs.",
    ];
  }
  if (code === "no_body" || code === "no_body_visible") {
    return [
      "Step back so his chest, belly, and legs are in the frame.",
      "A head-only photo cannot be aged.",
    ];
  }
  if (code === "not_deer" || code === "no_deer") {
    return [
      "Use a photo of one deer.",
      "Keep the whole animal in the frame.",
    ];
  }
  if (code === "poor_quality" || code === "unreadable" || code === "retake" || code === "too_small") {
    return [
      "Use daylight and hold still.",
      "Side view, with the whole body in the box.",
    ];
  }
  return [];
}
