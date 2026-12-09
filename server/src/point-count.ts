/**
 * Point count from a score photo.
 * The model reports small facts (angle, what it could see). This file applies
 * the rules. Gross inches and scoreRange are not touched here.
 *
 * A matched whitetail side is the guess. A hidden side is usually that match
 * or a point or two shorter, so the range sits under the match and does not
 * invent points that were not seen.
 */

export type RackAngle =
  | "broadside_left"
  | "broadside_right"
  | "head_on"
  | "quartering_toward"
  | "quartering_away"
  | "overhead"
  | "rear";

export type SideView = "clear" | "partial" | "hidden";

export interface PointCount {
  angle: RackAngle;
  velvet: boolean;
  cropped: boolean;
  brush: boolean;
  left: SideView;
  right: SideView;
  /** Points actually seen. A hidden side contributes 0. */
  seen: number;
  leftSeen: number;
  rightSeen: number;
  /** Null when both sides can be counted. Otherwise min/max total points. */
  range: { min: number; max: number } | null;
  note: string;
}

function flag(value: unknown): boolean {
  return value === true || value === "true" || value === "yes" || value === "YES";
}

function countOf(value: unknown): number {
  const n = typeof value === "number" ? value : typeof value === "string" && value.trim() ? Number(value) : Number.NaN;
  if (!Number.isFinite(n) || n < 0) return 0;
  return Math.min(20, Math.round(n));
}

export function readRackAngle(value: unknown): RackAngle | null {
  const text = String(value ?? "").trim().toLowerCase().replace(/[\s-]+/g, "_");
  if (text === "broadside_left" || text === "left_broadside") return "broadside_left";
  if (text === "broadside_right" || text === "right_broadside") return "broadside_right";
  if (text === "broadside") return "broadside_left";
  if (text === "head_on" || text === "headon" || text === "front") return "head_on";
  if (text === "quartering_toward" || text === "quartering_to" || text === "quartering") return "quartering_toward";
  if (text === "quartering_away" || text === "quartering_from") return "quartering_away";
  if (text === "overhead" || text === "elevated" || text === "tree_stand" || text === "treestand" || text === "top_down" || text === "topdown") return "overhead";
  if (text === "rear" || text === "behind" || text === "from_behind") return "rear";
  return null;
}

function nearSide(angle: RackAngle, near: unknown): "left" | "right" {
  const text = String(near ?? "").trim().toLowerCase();
  if (text === "right") return "right";
  if (text === "left") return "left";
  if (angle === "broadside_right") return "right";
  return "left";
}

function viewsFor(angle: RackAngle, near: "left" | "right"): { left: SideView; right: SideView } {
  if (angle === "broadside_left") return { left: "clear", right: "hidden" };
  if (angle === "broadside_right") return { left: "hidden", right: "clear" };
  if (angle === "head_on" || angle === "overhead") return { left: "clear", right: "clear" };
  if (angle === "rear") return { left: "partial", right: "partial" };
  // Quartering: the near side is foreshortened, the far side is partly hidden.
  return near === "right"
    ? { left: "hidden", right: "partial" }
    : { left: "partial", right: "hidden" };
}

function soften(view: SideView, cropped: boolean, brush: boolean): SideView {
  if (view === "hidden") return "hidden";
  if (cropped || brush) return "partial";
  return view;
}

function noteFor(angle: RackAngle, cropped: boolean, brush: boolean): string {
  if (cropped) return "Part of the rack is out of the frame.";
  if (brush && (angle === "broadside_left" || angle === "broadside_right")) {
    return "Broadside view: brush hides some tines.";
  }
  if (angle === "broadside_left" || angle === "broadside_right") return "Broadside view: far side estimated.";
  if (angle === "head_on") return brush ? "Head-on view: brush hides some tines." : "Head-on view: tine lengths estimated.";
  if (angle === "quartering_toward") return "Quartering view: one side is partly hidden.";
  if (angle === "quartering_away") return "Quartering away: one side is partly hidden.";
  if (angle === "overhead") return "Overhead view: tine lengths look short.";
  return "Rear view: brow tines are hidden.";
}

/** How many points the hidden side might be short of a match. */
function slack(angle: RackAngle, cropped: boolean, brush: boolean, velvet: boolean): number {
  let extra = 0;
  if (cropped) extra += 1;
  if (brush) extra += 1;
  if (velvet) extra += 1;
  if (angle === "broadside_left" || angle === "broadside_right") return 2 + extra;
  if (angle === "quartering_toward" || angle === "quartering_away") return 3 + extra;
  if (angle === "rear") return 2 + extra;
  if (angle === "head_on" || angle === "overhead") return extra;
  return 2 + extra;
}

function underMatch(seen: number, short: number): { min: number; max: number } {
  const match = seen * 2;
  const min = Math.max(seen, match - short);
  const max = Math.max(min, match);
  return capSpan(min, max, "high");
}

/** A point range is at most 2 wide (10–12, never 8–14). Extra doubt stays in the note. */
function capSpan(min: number, max: number, anchor: "high" | "low" | "middle"): { min: number; max: number } {
  if (max < min) max = min;
  if (max - min <= 2) return { min, max };
  if (anchor === "high") return { min: max - 2, max };
  if (anchor === "low") return { min, max: min + 2 };
  const mid = Math.round((min + max) / 2);
  return { min: mid - 1, max: mid + 1 };
}

/**
 * Build the point read from the model's facts. Missing or unknown angles
 * return null so an older score payload stays a plain count.
 */
export function pointCountFrom(parsed: Record<string, unknown> | null | undefined): PointCount | null {
  if (!parsed) return null;
  const view = parsed.view && typeof parsed.view === "object" && !Array.isArray(parsed.view)
    ? parsed.view as Record<string, unknown>
    : null;
  const angle = readRackAngle(view?.angle ?? parsed.angle);
  if (!angle) return null;
  const seenRaw = parsed.seen && typeof parsed.seen === "object" && !Array.isArray(parsed.seen)
    ? parsed.seen as Record<string, unknown>
    : {};
  let seenLeft = countOf(seenRaw.left);
  let seenRight = countOf(seenRaw.right);
  const cropped = flag(view?.cropped ?? parsed.cropped);
  const brush = flag(view?.brush ?? parsed.brush);
  const velvet = flag(view?.velvet ?? parsed.velvet);
  const near = nearSide(angle, view?.near ?? parsed.near);
  const base = viewsFor(angle, near);
  const left = soften(base.left, cropped, brush);
  const right = soften(base.right, cropped, brush);

  // A hidden side's number is an estimate. Do not count it as seen.
  if (left === "hidden") seenLeft = 0;
  if (right === "hidden") seenRight = 0;
  // If the near side was reported as 0 and the other side has the count, use that count.
  if (left !== "hidden" && right === "hidden" && seenLeft === 0 && countOf(seenRaw.right) > 0) {
    seenLeft = countOf(seenRaw.right);
  }
  if (right !== "hidden" && left === "hidden" && seenRight === 0 && countOf(seenRaw.left) > 0) {
    seenRight = countOf(seenRaw.left);
  }

  const seen = seenLeft + seenRight;
  if (seen <= 0 && angle !== "rear") return null;

  const bothCountable = left !== "hidden" && right !== "hidden" && seenLeft > 0 && seenRight > 0
    && (angle === "head_on" || angle === "overhead")
    && !cropped && !brush;
  let range: { min: number; max: number } | null = null;
  if (!bothCountable) {
    if (angle === "rear") {
      const visible = Math.max(seen, seenLeft + seenRight);
      const wide = slack(angle, cropped, brush, velvet);
      range = capSpan(visible, visible + wide, "low");
    } else if (angle === "head_on" || angle === "overhead") {
      const short = slack(angle, cropped, brush, velvet);
      range = short > 0 ? capSpan(Math.max(1, seen - short), seen + short, "middle") : null;
    } else {
      const nearCount = left === "hidden" ? seenRight : right === "hidden" ? seenLeft : Math.max(seenLeft, seenRight);
      if (nearCount <= 0) return null;
      range = underMatch(nearCount, slack(angle, cropped, brush, velvet));
    }
  }

  return {
    angle,
    velvet,
    cropped,
    brush,
    left,
    right,
    seen: left === "hidden" || right === "hidden" ? Math.max(seenLeft, seenRight) : seen,
    leftSeen: seenLeft,
    rightSeen: seenRight,
    range,
    note: noteFor(angle, cropped, brush),
  };
}
