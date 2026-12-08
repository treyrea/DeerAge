/**
 * Inch band for a photo score.
 * A good or unknown angle uses RANGE_LOW_PCT below the gross and RANGE_HIGH_PCT above it.
 * A poor angle uses RANGE_PCT_ROUGH on both sides and is labelled rough by the app.
 * This does not adjust the gross itself.
 */

/**
 * How far a good score sits under the gross.
 * Chosen Dec 8 from 42 eye-level scans of 14 taped bucks, covering 34/42
 * (same as +/-12% but 4 points narrower; bigger racks read low).
 */
export const RANGE_LOW_PCT = 0.06;

/** How far a good score sits over the gross. */
export const RANGE_HIGH_PCT = 0.14;

/** Even half-width of a poor photo's rough estimate. ±20% of the gross. */
export const RANGE_PCT_ROUGH = 0.2;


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

/** Percent band, rounded to the nearest inch. Good photos are -6% / +14%. */
export function inchBand(gross: number, quality: AngleQuality): { low: number; high: number } {
  if (quality === "poor") {
    return {
      low: Math.round(gross * (1 - RANGE_PCT_ROUGH)),
      high: Math.round(gross * (1 + RANGE_PCT_ROUGH)),
    };
  }
  return {
    low: Math.round(gross * (1 - RANGE_LOW_PCT)),
    high: Math.round(gross * (1 + RANGE_HIGH_PCT)),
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
  const raw = word(view?.angle ?? parsed?.angle);
  if (!raw) return { quality: "good", reason: null };
  if (raw === "overhead" || raw === "top_down" || raw === "topdown" || raw === "elevated") {
    return poor("This photo is from above.");
  }
  if (raw === "side_lying" || raw === "sidelying") {
    return poor("The deer is lying on its side and an antler is hidden.");
  }
  return { quality: "good", reason: null };
}
