/**
 * One deer photo can be scored and then aged, or the other way around.
 * The second result keeps the first read so the page shows it instead of
 * offering the same job again.
 */

import type { BooneAndCrockettScore, DeerScoringResult, ExplainableAgeEstimation } from "../types/deer-scoring";
import { rackScoreHeadline } from "./score-estimate";
import { formatScore, hasRealScore, NOT_SCORED } from "../utils/boone-crockett-calculator";
import { offerRackScore } from "./score-angles";

export function frameUris(result: { capturedFrames?: { imageUri?: string | null }[] | null }): string[] {
  const uris: string[] = [];
  for (const frame of result.capturedFrames ?? []) {
    if (typeof frame.imageUri === "string" && frame.imageUri.length > 0 && !uris.includes(frame.imageUri)) {
      uris.push(frame.imageUri);
    }
  }
  return uris;
}

export function photosOverlap(left: readonly string[], right: readonly string[]): boolean {
  if (left.length === 0 || right.length === 0) return false;
  const known = new Set(left);
  return right.some((uri) => known.has(uri));
}

export type RackCta = "show-score" | "offer-score" | "hide";
export type AgeCta = "show-age" | "offer-age";

export function rackCta(input: {
  imageUri?: string | null;
  antlers?: string | null;
  stop?: string | null;
  score?: BooneAndCrockettScore | null;
}): RackCta {
  if (hasRealScore(input.score)) return "show-score";
  if (input.imageUri && offerRackScore({ antlers: input.antlers, stop: input.stop })) return "offer-score";
  return "hide";
}

export function ageCta(age: ExplainableAgeEstimation | null | undefined): AgeCta {
  if (age && (age.ageLabel?.trim() || age.estimatedAge?.trim())) return "show-age";
  return "offer-age";
}

export function bodyAgeSummary(age: { ageLabel?: string | null; estimatedAge?: string | null } | null | undefined): string | null {
  const label = age?.ageLabel?.trim() || age?.estimatedAge?.trim();
  if (!label) return null;
  return `Body age ${label}`;
}

export function rackScoreSummary(
  score: BooneAndCrockettScore | null | undefined,
  scoreRange?: unknown,
): string | null {
  if (!hasRealScore(score) || !score) return null;
  const range = rackScoreHeadline({ scoreRange, fallbackInches: null });
  if (range.ranged) return `Rack score ${range.text}"`;
  const net = score.recommendedCategory === "Non-Typical" ? score.netNonTypical : score.netTypical;
  const primary = formatScore(net);
  const text = primary === NOT_SCORED ? formatScore(score.grossTypical) : primary;
  if (text === NOT_SCORED) return "Rack score";
  return `Rack score ${text}"`;
}

function linkedIds(current: string[] | undefined, id: string): string[] {
  const ids = current ? [...current] : [];
  if (!ids.includes(id)) ids.push(id);
  return ids;
}

export function withSessionCompanion(result: DeerScoringResult, peer: DeerScoringResult | null): DeerScoringResult {
  if (!peer || peer.analysisId === result.analysisId) return result;
  if (!photosOverlap(frameUris(result), frameUris(peer))) return result;
  if (result.analysisMode === "age" && peer.analysisMode === "score" && hasRealScore(peer.score)) {
    return {
      ...result,
      score: peer.score,
      scoreRange: peer.scoreRange,
      pointCount: peer.pointCount,
      angleQuality: peer.angleQuality,
      angleReason: peer.angleReason,
      explainableRackScore: peer.explainableRackScore,
      scoreJobId: peer.scoreJobId,
      angleCount: peer.angleCount,
      linkedAnalysisIds: linkedIds(result.linkedAnalysisIds, peer.analysisId),
    };
  }
  if (result.analysisMode === "score" && peer.analysisMode === "age" && peer.explainableAge) {
    return {
      ...result,
      explainableAge: peer.explainableAge,
      linkedAnalysisIds: linkedIds(result.linkedAnalysisIds, peer.analysisId),
    };
  }
  return result;
}

export function companionHistoryPatch(peer: DeerScoringResult): Partial<DeerScoringResult> {
  const patch: Partial<DeerScoringResult> = {};
  if (peer.score && hasRealScore(peer.score)) patch.score = peer.score;
  if (peer.scoreRange) patch.scoreRange = peer.scoreRange;
  if (peer.pointCount) patch.pointCount = peer.pointCount;
  if (peer.angleQuality) patch.angleQuality = peer.angleQuality;
  if (peer.angleReason) patch.angleReason = peer.angleReason;
  if (peer.explainableAge) patch.explainableAge = peer.explainableAge;
  if (peer.explainableRackScore) patch.explainableRackScore = peer.explainableRackScore;
  if (peer.scoreJobId) patch.scoreJobId = peer.scoreJobId;
  if (peer.angleCount != null) patch.angleCount = peer.angleCount;
  if (peer.linkedAnalysisIds && peer.linkedAnalysisIds.length > 0) patch.linkedAnalysisIds = peer.linkedAnalysisIds;
  return patch;
}

interface PhotoSession {
  uris: string[];
  score: DeerScoringResult | null;
  age: DeerScoringResult | null;
}

let session: PhotoSession | null = null;
let suppressHistorySave = false;

export function clearPhotoSession(): void {
  session = null;
  suppressHistorySave = false;
}

export function suppressNextHistorySave(): void {
  suppressHistorySave = true;
}

export function takeHistorySaveSuppression(): boolean {
  const skip = suppressHistorySave;
  suppressHistorySave = false;
  return skip;
}

function remember(result: DeerScoringResult): void {
  const uris = frameUris(result);
  if (!session || !photosOverlap(session.uris, uris)) {
    session = {
      uris,
      score: result.analysisMode === "score" ? result : null,
      age: result.analysisMode === "age" ? result : null,
    };
    return;
  }
  const merged = [...session.uris];
  for (const uri of uris) {
    if (!merged.includes(uri)) merged.push(uri);
  }
  session = {
    uris: merged,
    score: result.analysisMode === "score" ? result : session.score,
    age: result.analysisMode === "age" ? result : session.age,
  };
}

export function peerInSession(mode: "age" | "score", uris: readonly string[]): DeerScoringResult | null {
  if (!session || !photosOverlap(session.uris, uris)) return null;
  return mode === "age" ? session.score : session.age;
}

/** Fold the other read onto this result and keep both for the rest of the session. */
export function attachSessionCompanion(result: DeerScoringResult): {
  result: DeerScoringResult;
  peer: DeerScoringResult | null;
} {
  const peer = peerInSession(result.analysisMode, frameUris(result));
  const merged = withSessionCompanion(result, peer);
  const linkedPeer = peer ? withSessionCompanion(peer, merged) : null;
  remember(merged);
  if (linkedPeer) remember(linkedPeer);
  return { result: merged, peer: linkedPeer };
}

/** Same link as attachSessionCompanion, without replacing the in-memory photos. */
export function companionFor(result: DeerScoringResult): DeerScoringResult {
  return withSessionCompanion(result, peerInSession(result.analysisMode, frameUris(result)));
}
