/**
 * Several photos, one age.
 *
 * Each photo is a normal Hydrogen walk. The combination is combinePhotoReads:
 * per-cue visibility, then the overlap of the body ranges. Tests pass stored
 * walks. The paid entry point is eval/multi-photo.ts --live.
 */

import type { AgingConfig } from "./aging.js";
import type { TokenUsage } from "../cost.js";
import type { AgeResolution } from "./failover.js";
import { geminiCaller } from "./gemini.js";
import { ageWithRouter } from "./age-with-router.js";
import type { ScanBudget } from "./budget.js";
import { hydrogenAgeBody } from "./result.js";
import type { WalkResult } from "./pipeline.js";
import { combinePhotoReads, cuesFromNote, type PhotoRead } from "./multi-photo.js";

export function photoReadFromWalk(id: string, walk: WalkResult | null): PhotoRead | null {
  if (!walk) return null;
  if (walk.kind === "age") {
    const notes = [walk.observations, walk.hunterCue, walk.reason].filter((line) => line && line.trim()).join("\n");
    return {
      id,
      viewAngle: walk.viewAngle,
      headPosition: walk.headPosition,
      parts: walk.parts,
      cues: cuesFromNote(notes),
      low: walk.low,
      high: walk.high,
      ageLabel: walk.label,
      isRange: walk.isRange,
      hunterCue: walk.hunterCue,
      reason: walk.reason,
    };
  }
  if (walk.kind === "retake") {
    const parts = { ...(walk.parts ?? {}) };
    if (walk.fails.includes("neck_chest_visible")) {
      parts.neck = "hidden";
      parts.chest = "hidden";
    }
    if (walk.fails.includes("belly_waist_visible")) parts.belly = "hidden";
    return {
      id,
      viewAngle: walk.viewAngle,
      headPosition: walk.headPosition,
      parts,
      cues: [],
    };
  }
  return null;
}

export function combineWalks(input: {
  walks: readonly (WalkResult | null)[];
  minimum: number;
  rangeNote?: string;
}): AgeResolution {
  const capped = input.walks.slice(0, 3);
  const reads = capped
    .map((walk, index) => photoReadFromWalk(String(index), walk))
    .filter((read): read is PhotoRead => read != null);
  const combined = combinePhotoReads(reads);
  if (!combined.age) {
    const retake = capped.find((walk) => walk?.kind === "retake");
    if (retake && retake.kind === "retake") return { kind: "retake", message: retake.message };
    const blocked = capped.find((walk) => walk && (walk.kind === "harvested" || walk.kind === "no_antlers" || walk.kind === "not_live" || walk.kind === "no_body"));
    if (blocked && (blocked.kind === "harvested" || blocked.kind === "no_antlers" || blocked.kind === "not_live" || blocked.kind === "no_body")) {
      return { kind: blocked.kind, message: blocked.message };
    }
    if (capped.some((walk) => walk?.kind === "no_deer")) return { kind: "no_deer" };
    return { kind: "stop" };
  }
  const body = hydrogenAgeBody({
    low: combined.age.low,
    high: combined.age.high,
    label: combined.age.label,
    isRange: combined.age.isRange,
    hunterCue: combined.hunterCue,
    reason: combined.reason,
    minimum: input.minimum,
    rangeNote: input.rangeNote,
  });
  const cues = combined.cues.map((cue) => ({
    name: cue.name ?? cue.featureId ?? "body",
    featureId: cue.featureId ?? cue.name ?? "body",
    displayName: cue.name ?? "Body",
    pattern: cue.text ?? "",
    text: cue.text ?? "",
    visible: cue.visible !== false,
  }));
  return {
    kind: "age",
    backup: false,
    result: {
      ...body,
      confidence: 0,
      overallConfidence: 0,
      cues,
      cueBullets: cues
        .filter((cue) => cue.visible && cue.text && cue.text !== "Not visible")
        .map((cue) => ({ area: cue.displayName, name: cue.name, text: cue.text, visible: true })),
      topCues: cues.filter((cue) => cue.visible && cue.text && cue.text !== "Not visible").map((cue) => cue.text),
      photoCount: combined.photoCount,
      cueSources: combined.sources,
      keptPhotoId: combined.keptPhotoId,
    },
  };
}

/** Live path. Pass readWalk in tests so this never calls a model. */
export async function resolveMultiPhotoAge(input: {
  images: string[];
  usage: TokenUsage;
  minimum: number;
  aging: AgingConfig;
  budget: ScanBudget;
  progress?: Parameters<typeof ageWithRouter>[0]["progress"];
  readWalk?: (image: string, index: number) => Promise<WalkResult | null>;
}): Promise<AgeResolution> {
  const images = input.images.slice(0, 3);
  const walks = await Promise.all(images.map(async (image, index) => {
    try {
      if (input.readWalk) return await input.readWalk(image, index);
      const caller = geminiCaller(image, input.usage, { timeoutMs: input.aging.callTimeoutMs, budget: input.budget });
      return await ageWithRouter({
        call: caller,
        settings: input.aging,
        progress: index === 0 ? input.progress : undefined,
      });
    } catch (error) {
      console.log(JSON.stringify({
        event: "multi_photo_skip",
        index,
        message: error instanceof Error ? error.message : "fail",
      }));
      return null;
    }
  }));
  return combineWalks({ walks, minimum: input.minimum, rangeNote: input.aging.rangeNote });
}
