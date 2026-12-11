/**
 * Copy and headline for a photo B&C score. A burst is one viewpoint.
 *
 * A good photo's scoreRange is round(gross * 0.94) through round(gross * 1.14):
 * 6% under the gross and 14% over it. A poor angle uses the rough width and is labelled rough.
 * It is not a measured error bar, and extra photos do not narrow it.
 * The headline shows that band because one photo cannot support a single net.
 * A scan saved with no band gets the same percent band around its saved inches. No single number shows.
 */

import { SHOW_POINT_COUNT } from "./point-visibility";

export const ONE_ANGLE_LINE = "One photo gives a range. A tape gives the exact score.";
export const MULTI_PHOTO_LINE = "These photos give a range. A tape gives the exact score.";

/** Wider than this, relative to the midpoint, is not a photo band we will show. */
const MAX_RANGE_WIDTH_RATIO = 0.5;

export interface RackScoreRange {
  low: number;
  high: number;
}

function inches(value: unknown): number | null {
  const n = typeof value === "number" ? value : typeof value === "string" && value.trim() ? Number(value) : Number.NaN;
  if (!Number.isFinite(n) || n < 0) return null;
  return n;
}

/**
 * The photo band, when both ends are usable inches and the width is sane.
 * Inverted, empty, equal, and wildly wide bands are ignored.
 */
export function readScoreRange(raw: unknown): RackScoreRange | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const row = raw as Record<string, unknown>;
  const low = inches(row.low);
  const high = inches(row.high);
  if (low == null || high == null || high <= low) return null;
  const mid = (low + high) / 2;
  if (mid <= 0) return null;
  if ((high - low) / mid > MAX_RANGE_WIDTH_RATIO) return null;
  return { low, high };
}

/** Same -6% / +14% band the server applies to a good photo's gross (server/src/score-range.ts). */
export const SAVED_SCAN_LOW_PCT = 0.06;
export const SAVED_SCAN_HIGH_PCT = 0.14;

/**
 * Headline inches. A rack score is always a range, never a single number.
 * A scan saved before the server sent a range has only its single saved inches.
 * Those get the same -6% / +14% band around that number, so no single number shows.
 */
export function rackScoreHeadline(input: {
  scoreRange?: unknown;
  fallbackInches?: number | null;
}): { text: string; ranged: boolean } {
  const range = readScoreRange(input.scoreRange);
  if (range) {
    return { text: `${Math.round(range.low)}–${Math.round(range.high)}`, ranged: true };
  }
  const fallback = input.fallbackInches;
  if (typeof fallback === "number" && Number.isFinite(fallback) && fallback > 0) {
    const low = Math.round(fallback * (1 - SAVED_SCAN_LOW_PCT));
    const high = Math.round(fallback * (1 + SAVED_SCAN_HIGH_PCT));
    return { text: `${low}–${high}`, ranged: true };
  }
  return { text: "", ranged: false };
}

/** History row. Same fallback as the old single-net line when the band is missing. */
export function rackHistoryLine(input: {
  scoreRange?: unknown;
  fallbackInches?: number | null;
  points?: number | null;
  /** Replaces the single point count, for example "10–12 pt". */
  pointsLabel?: string | null;
}): string {
  const headline = rackScoreHeadline(input);
  if (!headline.text) return "Rack score";
  if (SHOW_POINT_COUNT) {
    const label = input.pointsLabel?.trim();
    if (label) return `${headline.text} in · ${label}`;
    const points = typeof input.points === "number" && Number.isFinite(input.points) && input.points > 0
      ? Math.round(input.points)
      : 0;
    if (points > 0) return `${headline.text} in · ${points} pt`;
  }
  return `${headline.text} in`;
}

export const SCORE_ESTIMATE_SHEET_TITLE = "How this works";

export const SCORE_ESTIMATE_BLOCKS = [
  {
    title: "How it works",
    body: "DeerAge estimates Boone & Crockett inches from the photo you gave it: the spread, beams, tines, and mass that are visible.",
  },
  {
    title: "What it is not",
    body: "It is not an official B&C score. Official scores are taped on both sides of the rack by a certified measurer.",
  },
  {
    title: "The tape",
    body: "One angle hides the far side and flattens depth. When you put a tape on the rack in the truck, the number can differ by several inches, and sometimes more. Photos from both sides help. A certified measurer's tape is the official score.",
  },
] as const;

/** Label above the gross range on the rack score card. */
export const GROSS_SCORE_RANGE_LABEL = "Gross score range";

/** One line under the rack score range. Short enough for a 390 pt wide screen. */
export const SHARE_ESTIMATE_LINE = "Rough estimate from one photo";
export const MULTI_PHOTO_ESTIMATE_LINE = "Rough estimate from these photos";

export function roughEstimateLine(viewpoints?: number | null): string {
  return viewpointCount(viewpoints) > 1 ? MULTI_PHOTO_ESTIMATE_LINE : SHARE_ESTIMATE_LINE;
}

export const SCORE_PRO_TIP_STEADY = "Hold steady for the 2-second burst so the frames stay sharp.";
export const SCORE_PRO_TIP_WHY_TITLE = "WHY HOLD STEADY:";
export const SCORE_PRO_TIP_WHY = "The burst takes several shots over about 2 seconds from one angle. Hold the phone steady so those frames stay sharp.";

/** Recorded viewpoints on a scan. Omitted, 0, and 1 all stay the single-angle line. Burst frame counts are not viewpoints. */
export function viewpointCount(recorded?: number | null): number {
  if (typeof recorded !== "number" || !Number.isFinite(recorded) || recorded <= 1) return 1;
  return Math.floor(recorded);
}

export function scoreEstimateLine(viewpoints?: number | null): string {
  return viewpointCount(viewpoints) > 1 ? MULTI_PHOTO_LINE : ONE_ANGLE_LINE;
}

export function shareMinimumLabel(category: "Typical" | "Non-Typical"): string {
  const inches = category === "Typical" ? "160" : "185";
  return `Est. above B&C minimum (${inches}")`;
}

export function qualificationHeading(qualifies: boolean, category: string): string {
  return qualifies
    ? `Est. above B&C ${category} minimum`
    : `${category} (Below B&C Minimum)`;
}

export function qualificationSummary(qualifies: boolean, category: string): string {
  return qualifies
    ? `Est. above B&C ${category} minimum`
    : `${category} • Below B&C minimum`;
}

/** Collapsed B&C row. Same branches as the old "Qualified" labels, without the claim. */
export function bcMinimumSummary(adjustedScore: number | null, typical: boolean, nonTypical: boolean): string {
  if (adjustedScore !== null) {
    if (adjustedScore >= 185) return "Est. above non-typical minimum (Adjusted)";
    if (adjustedScore >= 160) return "Est. above typical minimum (Adjusted)";
    return "Below minimum (Adjusted)";
  }
  if (typical) return "Est. above typical minimum";
  if (nonTypical) return "Est. above non-typical minimum";
  return "Below minimum";
}

export function bcMinimumStatus(above: boolean, unmet: "Not Met" | "Not Qualified" = "Not Met"): string {
  return above ? "Est. above" : unmet;
}

export function qualificationNote(input: {
  qualifies: boolean;
  netScore: number;
  minimumThreshold: number;
  category: string;
}): string {
  if (input.qualifies) {
    return `This estimate is above the Boone & Crockett minimum of ${input.minimumThreshold}" for ${input.category} scoring. Have it taped by a certified measurer to know for sure.`;
  }
  return `This estimate is below the B&C minimum of ${input.minimumThreshold}" for ${input.category} bucks.`;
}

function headIsDown(value: string | null | undefined): boolean {
  const head = (value ?? "").trim().toUpperCase().replace(/[\s-]+/g, "_");
  return head === "DOWN_FEEDING" || head === "HEAD_DOWN" || head === "DOWN";
}

function inchBand(net: number | { min: number; max: number } | null | undefined): string | null {
  if (!net || typeof net === "number") return null;
  if (!Number.isFinite(net.min) || !Number.isFinite(net.max) || net.max <= net.min) return null;
  return `${Math.round(net.min)}–${Math.round(net.max)} in`;
}

/**
 * A short reason when the rack photo is weaker. No alarm unless the read is unusable.
 * A single number has no range. A real min/max on the score is the only band shown.
 */
export function rackSoftRead(input: {
  measurementQuality?: "excellent" | "good" | "fair" | "poor" | null;
  angleQuality?: "straight_on" | "angled" | "poor" | null;
  headPosition?: string | null;
  net?: number | { min: number; max: number } | null;
}): { label: string; range: string | null; alarm: boolean } | null {
  const quality = input.measurementQuality;
  if (quality !== "fair" && quality !== "poor") return null;
  const down = headIsDown(input.headPosition);
  const angled = input.angleQuality === "angled" || input.angleQuality === "poor";
  const alarm = quality === "poor";
  const label = down && angled
    ? "Head down · angled"
    : down
      ? "Head down"
      : angled
        ? "Angled rack"
        : alarm
          ? "Unusable rack photo"
          : "Needs a front view";
  return { label, range: inchBand(input.net), alarm };
}

