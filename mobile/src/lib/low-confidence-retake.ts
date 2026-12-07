/**
 * A weak trail-cam angle still returns an age. Quartering and head-on are
 * allowed through the age walk (only a hard head-on or rear view is a retake),
 * and a reported confidence of 50 or below is the same kind of read.
 * 0 means the pipeline did not report a confidence. It is not a 50.
 */

export const LOW_CONFIDENCE_AT_MOST = 50;

export const BROADSIDE_RETAKE_ACTION =
  "Retake from a broadside, full-body angle with the whole rack in frame.";

export const LOW_CONFIDENCE_RETAKE_TIP = `Low confidence. ${BROADSIDE_RETAKE_ACTION}`;

/** A finite percent the model actually reported. Missing and 0 stay unreported. */
export function reportedAgeConfidence(raw: unknown): number | null {
  const value = typeof raw === "number" ? raw : typeof raw === "string" && raw.trim() ? Number(raw) : NaN;
  if (!Number.isFinite(value) || value <= 0) return null;
  return Math.max(1, Math.min(100, Math.round(value)));
}

/** "58% sure", or nothing. Never "0% sure" and never a stand-in percent. */
export function sureLabel(raw: unknown): string | null {
  const percent = reportedAgeConfidence(raw);
  return percent == null ? null : `${percent}% sure`;
}

/** A one-year (or wider) age label. An exact age is not wide. */
export function isWideAgeRange(input: { ageLabel?: string | null; isRange?: boolean | null }): boolean {
  if (input.isRange === false) return false;
  if (input.isRange === true) return true;
  return /\d+(?:\.\d+)?\s*[–-]\s*\d/.test(input.ageLabel ?? "");
}

/** Facing the camera, or quartering toward it. Broadside is not this. */
export function isFrontQuarter(viewAngle: string | null | undefined): boolean {
  const angle = (viewAngle ?? "").trim().toUpperCase().replace(/[\s-]+/g, "_");
  return angle === "QUARTERING" || angle === "HEAD_ON" || angle === "FRONT";
}

export function isLowReportedConfidence(confidence: number | null | undefined): boolean {
  return typeof confidence === "number" && Number.isFinite(confidence) && confidence > 0 && confidence <= LOW_CONFIDENCE_AT_MOST;
}

/**
 * The trail-cam reference is a head-on or quartering buck, antler tops cut off,
 * confidence 50. That read, and any front-quartering age, asks for a reshoot.
 */
export function broadsideRetakeTip(input: {
  confidence?: number | null;
  viewAngle?: string | null;
  ageLabel?: string | null;
  isRange?: boolean | null;
}): string | null {
  const front = isFrontQuarter(input.viewAngle);
  const wide = isWideAgeRange(input);
  if (!front && !wide) return null;
  if (isLowReportedConfidence(input.confidence)) return LOW_CONFIDENCE_RETAKE_TIP;
  return BROADSIDE_RETAKE_ACTION;
}
