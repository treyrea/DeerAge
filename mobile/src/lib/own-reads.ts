import type { DeerScoringResult, ExplainableAgeEstimation, OwnAgeRead } from "../types/deer-scoring";

/** The age on this photo, kept as its own read. */
export function ownReadFromAge(imageUri: string, age: ExplainableAgeEstimation): OwnAgeRead {
  const label = age.ageLabel?.trim() || String(age.estimatedAgeYears);
  const pair = label.match(/(\d+(?:\.\d+)?)\s*[–-]\s*(\d+(?:\.\d+)?)/);
  const low = pair ? Number(pair[1]) : age.estimatedAgeYears;
  const high = pair ? Number(pair[2]) : low;
  return {
    imageUri,
    ageLabel: label,
    callLabel: (age.fieldCall || age.shooterPassLabel || "").trim(),
    read: {
      ageLabel: label,
      isRange: Boolean(pair) || age.isRange === true,
      low,
      high,
      viewAngle: age.viewAngle,
      headPosition: age.headPosition,
      cues: age.detectedCues.map((cue) => ({
        name: cue.featureId || cue.name,
        featureId: cue.featureId || cue.name,
        text: cue.detectedPattern || cue.explanation,
        visible: cue.visible,
      })),
      hunterCue: age.hunterCue,
      reason: age.reasons?.[0],
    },
  };
}

/** Reads already on this result, so another photo does not re-age them or merge them. */
export function keptFromResult(result: Pick<DeerScoringResult, "ownReads" | "capturedFrames" | "explainableAge"> | null | undefined): OwnAgeRead[] {
  if (!result) return [];
  if (result.ownReads && result.ownReads.length > 0) return result.ownReads;
  const uri = result.capturedFrames?.find((frame) => frame.imageUri)?.imageUri;
  if (!uri || !result.explainableAge) return [];
  return [ownReadFromAge(uri, result.explainableAge)];
}
