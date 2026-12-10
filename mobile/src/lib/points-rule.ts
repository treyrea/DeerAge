/**
 * Optional lease point minimum. Advisory only.
 * The SHOOTER / LET WALK / BORDERLINE call stays on the age rule in field-call.ts.
 */

import type { PropertyRules } from "../types/deer-scoring";

import { SHOW_POINT_COUNT } from "./point-visibility";

export const MINIMUM_POINT_PRESETS = [
  { label: "Off", points: null },
  { label: "6 pt", points: 6 },
  { label: "8 pt", points: 8 },
  { label: "10 pt", points: 10 },
] as const;

export type MinimumPoints = 6 | 8 | 10 | null;

export const MINIMUM_POINTS_HELP =
  "Some leases also require a minimum number of points, such as 8-point or better. This does not change the SHOOTER / LET WALK call. The age rule still decides that. A point count from one photo can miss a hidden or short tine, so treat it as a reminder to confirm the count.";

export function normalizeMinimumPoints(value: unknown): MinimumPoints {
  if (value === 6 || value === 8 || value === 10) return value;
  return null;
}

/** Saved rules keep their age. A missing or unexpected point rule stays Off. */
export function migratePropertyRules(
  saved: Partial<PropertyRules> | null | undefined,
  fallback: PropertyRules,
): PropertyRules {
  return {
    ...fallback,
    ...(saved ?? {}),
    minimumPoints: normalizeMinimumPoints(saved?.minimumPoints),
  };
}

/** The number on the score screen. Unknown stays null so a count is never invented. */
export function knownPointCount(known: boolean, count: number | null | undefined): number | null {
  if (!known) return null;
  if (typeof count !== "number" || !Number.isFinite(count) || count < 0) return null;
  return Math.round(count);
}

function ageRuleLabel(age: number): string | null {
  if (typeof age !== "number" || !Number.isFinite(age) || age <= 0) return null;
  const rounded = Math.round(age * 10) / 10;
  const text = Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1);
  return `${text}+`;
}

export function verdictAlreadySaysAgeMeets(note: string | null | undefined): boolean {
  if (!note) return false;
  return /at or above your lease minimum|meets your\s+\S+\s+age rule/i.test(note);
}

function pointsSentence(rule: 6 | 8 | 10, countedPoints: number | null): string {
  if (countedPoints == null) {
    return `Your lease also asks for ${rule} points. Score the rack or count the tines before you shoot.`;
  }
  if (countedPoints >= rule) {
    return `We counted ${countedPoints} points from this angle, so confirm the count before you shoot.`;
  }
  return `We counted ${countedPoints} points from this angle, under your ${rule}-point rule — confirm the count before you shoot.`;
}

export interface PointsAdvisoryInput {
  rule: unknown;
  /** Only SHOOTER gets a line. LET WALK, BORDERLINE, and a missing call stay quiet. */
  verdict?: string | null;
  minimumAge: number;
  /** Hunter-facing total. Null on Age and Quick Check, which have no point count. */
  countedPoints?: number | null;
  /** The note already under the verdict, when that note says the age clears the lease. */
  verdictNote?: string | null;
  /** The screen already shows the age and the lease minimum beside a take call. */
  ageAlreadyShown?: boolean;
}

/**
 * A reminder under a take call. Returns null when the rule is Off, the call is
 * LET WALK or BORDERLINE, or the age does not meet. Never changes the call.
 */
export function pointsAdvisory(input: PointsAdvisoryInput): string | null {
  const rule = normalizeMinimumPoints(input.rule);
  if (!rule) return null;
  if (input.verdict !== "SHOOTER") return null;
  // A counted number from the photo is not shown while the point count is hidden.
  const count = SHOW_POINT_COUNT ? knownPointCount(input.countedPoints != null, input.countedPoints) : null;
  const points = pointsSentence(rule, count);
  const ageSaid = input.ageAlreadyShown === true || verdictAlreadySaysAgeMeets(input.verdictNote);
  if (ageSaid) return points;
  const age = ageRuleLabel(input.minimumAge);
  if (!age) return points;
  return `Meets your ${age} age rule. ${points}`;
}
