/**
 * Inch band for a photo score.
 * Good and unknown angles use RANGE_PCT_GOOD, even on both sides of the gross.
 * Poor angles use RANGE_PCT_ROUGH and are labelled rough by the app.
 * This does not adjust the gross itself.
 */

/** Even half-width of a good photo's score range. ±12% of the gross. */
export const RANGE_PCT_GOOD = 0.12;

/** Even half-width of a poor photo's rough estimate. ±20% of the gross. */
export const RANGE_PCT_ROUGH = 0.2;

import { readRackAngle, type RackAngle } from "./point-count.js";

export type AngleQuality = "good" | "poor";

export interface AngleGate {
  quality: AngleQuality;
  /** Short reason when the photo is a poor angle. Null when the read is good. */
  reason: string | null;
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : null;
}

function word(value: unknown): string {
  return String(value ?? "").trim().toLowerCase().replace(/[\s-]+/g, "_");
}

function flag(value: unknown): boolean {
  return value === true || value === "true" || value === "yes" || value === "YES";
}

/** Symmetric percent band, rounded to the nearest inch. */
export function inchBand(gross: number, quality: AngleQuality): { low: number; high: number } {
  const span = quality === "poor" ? RANGE_PCT_ROUGH : RANGE_PCT_GOOD;
  return {
    low: Math.round(gross * (1 - span)),
    high: Math.round(gross * (1 + span)),
  };
}

function poor(reason: string): AngleGate {
  return { quality: "poor", reason };
}

/**
 * Map the model's angle facts to good or poor.
 * Missing fields stay good, so an older score payload keeps the good band.
 */
export function angleGateFrom(parsed: Record<string, unknown> | null | undefined): AngleGate {
  const view = asRecord(parsed?.view);
  if (!parsed || (!view && parsed.angle == null && parsed.lying == null && parsed.beamsSeen == null)) {
    return { quality: "good", reason: null };
  }
  const rawAngle = word(view?.angle ?? parsed.angle);
  const angle = readRackAngle(rawAngle);
  const beams = word(view?.beams ?? parsed.beamsSeen);
  const lying = flag(view?.lying ?? parsed.lying);
  if (lying || rawAngle === "side_lying" || rawAngle === "sidelying") return poor("The deer is lying on its side and an antler is hidden.");
  if (angle === "overhead") return poor("This photo is from above.");
  if (angle === "rear") return poor("The beams point away from the camera.");
  if (beams === "end" || beams === "at" || beams === "away") return poor("A beam points at the camera.");
  if (beams === "one" || beams === "hidden") return poor("One beam is hidden.");
  if (!angle && !beams && !lying) return { quality: "good", reason: null };
  return { quality: "good", reason: null };
}

export function isEyeLevel(angle: RackAngle | null): boolean {
  return angle === "broadside_left"
    || angle === "broadside_right"
    || angle === "head_on"
    || angle === "quartering_toward"
    || angle === "quartering_away";
}
