/**
 * Why a photo read is weaker, using only fields the pipeline reported.
 * A missing angle or head position is not a reason. Confidence 0 is unreported.
 * Each label is the visible words and the VoiceOver name: two to five words.
 */

import { isLowReportedConfidence, reportedAgeConfidence } from "./low-confidence-retake";

export const BEST_POSE_LABEL = "Best: broadside, head up";
export const RETAKE_BUTTON_LABEL = "Retake photo";
export const RETAKE_FREE_LABEL = "Retake free";

/** Free only when the next scan would spend a free analysis, not a pack credit. */
export function showFreeRetake(input: { entitled: boolean; scanCredits: number }): boolean {
  if (input.entitled) return false;
  return !(Number.isFinite(input.scanCredits) && input.scanCredits > 0);
}

export function retakeButtonLabel(freeRetake: boolean): string {
  return freeRetake ? RETAKE_FREE_LABEL : RETAKE_BUTTON_LABEL;
}

export type HiddenPart = "chest" | "neck" | "face" | "rump" | "side";

export type PoseGlyph =
  | "quartering"
  | "quartering-away"
  | "quartering-toward"
  | "head-on"
  | "rear"
  | "head-down"
  | "broadside"
  | "low-read";

export interface PoseMark {
  id: string;
  glyph: PoseGlyph;
  /** Two to five words. Shown beside the picture and read by VoiceOver. */
  label: string;
  hidden: HiddenPart[];
}

export interface PoseRead {
  /** Reported pose problems. Empty when the only fact is a low percent. */
  marks: PoseMark[];
  /** A reported percent, tied to a reported reason. Null when no percent was sent. */
  confidence: PoseMark | null;
  retake: PoseMark;
}

export function labelWords(label: string): string[] {
  return label.trim().split(/\s+/).filter(Boolean);
}

function token(value: string | null | undefined): string {
  return (value ?? "").trim().toUpperCase().replace(/[\s-]+/g, "_");
}

function angleMark(viewAngle: string | null | undefined): PoseMark | null {
  const angle = token(viewAngle);
  if (!angle || angle === "BROADSIDE" || angle === "SIDE" || angle === "SIDE_ON" || angle === "CANT_TELL") return null;
  if (angle === "QUARTERING_AWAY" || angle === "AWAY") {
    return { id: "angle", glyph: "quartering-away", label: "Away, chest hidden", hidden: ["chest"] };
  }
  if (angle === "QUARTERING_TOWARD" || angle === "QUARTERING_TOWARDS" || angle === "TOWARD" || angle === "TOWARDS") {
    return { id: "angle", glyph: "quartering-toward", label: "Toward, rump hidden", hidden: ["rump"] };
  }
  if (angle === "QUARTERING") {
    return { id: "angle", glyph: "quartering", label: "Quartering, side hidden", hidden: ["side"] };
  }
  if (angle === "HEAD_ON" || angle === "HEADON" || angle === "FRONT") {
    return { id: "angle", glyph: "head-on", label: "Head-on, side hidden", hidden: ["side"] };
  }
  if (angle === "REAR" || angle === "FROM_REAR") {
    return { id: "angle", glyph: "rear", label: "Rear, chest hidden", hidden: ["chest", "face"] };
  }
  return null;
}

function headMark(headPosition: string | null | undefined): PoseMark | null {
  const head = token(headPosition);
  if (head === "DOWN_FEEDING" || head === "HEAD_DOWN" || head === "DOWN") {
    return { id: "head", glyph: "head-down", label: "Head down, neck hidden", hidden: ["neck"] };
  }
  return null;
}

function confidenceMark(confidence: number | null | undefined, angle: PoseMark | null, head: PoseMark | null): PoseMark | null {
  const percent = reportedAgeConfidence(confidence);
  if (percent == null) return null;
  if (angle || head) {
    return { id: "confidence", glyph: "low-read", label: `${percent}% sure · weak angle`, hidden: [] };
  }
  if (isLowReportedConfidence(percent)) {
    return { id: "confidence", glyph: "low-read", label: `${percent}% sure · low`, hidden: [] };
  }
  return null;
}

const RETAKE: PoseMark = { id: "best", glyph: "broadside", label: BEST_POSE_LABEL, hidden: [] };

/**
 * Null when the photo is a firm broadside with the head up, or when the
 * pipeline did not report a weak pose or a low percent.
 */
export function poseRead(input: {
  viewAngle?: string | null;
  headPosition?: string | null;
  confidence?: number | null;
}): PoseRead | null {
  const angle = angleMark(input.viewAngle);
  const head = headMark(input.headPosition);
  const confidence = confidenceMark(input.confidence, angle, head);
  const marks = [angle, head].filter((mark): mark is PoseMark => mark != null);
  if (marks.length === 0 && !confidence) return null;
  return { marks, confidence, retake: RETAKE };
}
