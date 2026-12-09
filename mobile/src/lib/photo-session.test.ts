import type { BooneAndCrockettScore, DeerScoringResult, ExplainableAgeEstimation } from "../types/deer-scoring";
import { calculateBooneAndCrockettScore, hasRealScore } from "../utils/boone-crockett-calculator";
import {
  ageCta,
  attachSessionCompanion,
  bodyAgeSummary,
  clearPhotoSession,
  companionFor,
  peerInSession,
  rackCta,
  rackScoreSummary,
} from "./photo-session";

const PHOTO = "file://trail-cam.jpg";
const OTHER = "file://other-buck.jpg";

function measuredScore(): BooneAndCrockettScore {
  return calculateBooneAndCrockettScore({
    rightMainBeam: { length: 22, side: "right" },
    leftMainBeam: { length: 21, side: "left" },
    abnormalPoints: [],
    rightCircumferences: { h1: 4 },
    leftCircumferences: { h1: 4 },
    insideSpread: 16,
    totalPoints: 8,
    leftSidePoints: 4,
    rightSidePoints: 4,
    totalAbnormalPoints: 0,
  });
}

function ageRead(): ExplainableAgeEstimation {
  return {
    estimatedAge: "3.5-4.5 years",
    estimatedAgeYears: 3.5,
    ageLabel: "3.5",
    overallConfidence: 50,
    meetsMinimumAge: false,
    minimumAgeThreshold: 4.5,
    shooterPassLabel: "LET WALK",
    shooterPassReason: "Under the minimum",
    detectedCues: [],
    bodyFeatureOverlays: [],
    netAgePush: 0,
    imageQuality: "fair",
    occlusionLevel: "minimal",
    viewAngle: "QUARTERING",
    bodyOnlyAge: 3.5,
  };
}

function result(mode: "age" | "score", uri: string, id: string): DeerScoringResult {
  return {
    analysisId: id,
    timestamp: new Date("2026-11-26T12:00:00Z"),
    analysisMode: mode,
    capturedFrames: [{ frameIndex: 0, imageUri: uri, detectedAntlers: true, confidence: "Med", partialOcclusion: false }],
    fusedFrameCount: 1,
    scale: { method: "hybrid", pixelsPerInch: 10, confidence: "Med" },
    age: { estimatedAge: "3.5-4.5 years", confidence: "Med", factors: { bodySize: "Med", antlerMass: "Med", beamDiameter: "Med", neckSize: "Med" } },
    processingTime: 1000,
    onDeviceProcessing: false,
    cloudRefinementUsed: true,
    distanceAdjusted: false,
    ...(mode === "score" ? { score: measuredScore(), scoreJobId: "job_score1234abcd" } : { explainableAge: ageRead() }),
  } as DeerScoringResult;
}

describe("same-photo score and age", () => {
  beforeEach(() => {
    clearPhotoSession();
  });

  it("keeps the rack score on the age that follows Score my rack", () => {
    attachSessionCompanion(result("score", PHOTO, "score-1"));
    const aged = attachSessionCompanion(result("age", PHOTO, "age-1")).result;
    expect(hasRealScore(aged.score)).toBe(true);
    expect(aged.linkedAnalysisIds).toEqual(["score-1"]);
    expect(rackCta({
      imageUri: PHOTO,
      antlers: "YES",
      score: aged.score,
    })).toBe("show-score");
    expect(rackScoreSummary(aged.score)).toMatch(/^Rack score /);
    expect(peerInSession("age", [PHOTO])?.analysisId).toBe("score-1");
  });

  it("keeps the photo range on the age that follows the score", () => {
    const scored = result("score", PHOTO, "score-range");
    scored.scoreRange = { low: 183, high: 207 };
    attachSessionCompanion(scored);
    const aged = attachSessionCompanion(result("age", PHOTO, "age-range")).result;
    expect(aged.scoreRange).toEqual({ low: 183, high: 207 });
    expect(rackScoreSummary(aged.score, aged.scoreRange)).toBe("Rack score 183–207\"");
    const older = result("score", OTHER, "score-old");
    expect(rackScoreSummary(older.score, older.scoreRange)).toMatch(/^Rack score \d/);
  });

  it("keeps the body age on the score that follows Age my deer", () => {
    attachSessionCompanion(result("age", PHOTO, "age-1"));
    const scored = attachSessionCompanion(result("score", PHOTO, "score-1")).result;
    expect(ageCta(scored.explainableAge)).toBe("show-age");
    expect(bodyAgeSummary(scored.explainableAge)).toBe("Body age 3.5");
    expect(scored.explainableAge?.bodyOnlyAge).toBe(3.5);
    expect(scored.linkedAnalysisIds).toEqual(["age-1"]);
    expect(peerInSession("score", [PHOTO])?.analysisId).toBe("age-1");
  });

  it("still offers the other read when this photo has not had it", () => {
    const aged = attachSessionCompanion(result("age", PHOTO, "age-1")).result;
    expect(aged.score).toBeUndefined();
    expect(rackCta({ imageUri: PHOTO, antlers: "YES", score: aged.score })).toBe("offer-score");
    expect(rackCta({ imageUri: PHOTO, antlers: "NO", score: aged.score })).toBe("hide");
    const scored = result("score", OTHER, "score-other");
    expect(ageCta(scored.explainableAge)).toBe("offer-age");
  });

  it("does not attach a score from a different photo", () => {
    attachSessionCompanion(result("score", OTHER, "score-other"));
    const aged = attachSessionCompanion(result("age", PHOTO, "age-1")).result;
    expect(hasRealScore(aged.score)).toBe(false);
    expect(companionFor(result("age", PHOTO, "age-2")).score).toBeUndefined();
  });

  it("links a follow-up that uses one frame from the scored burst", () => {
    const burst = result("score", PHOTO, "score-burst");
    burst.capturedFrames = [
      burst.capturedFrames[0],
      { frameIndex: 1, imageUri: "file://burst-2.jpg", detectedAntlers: true, confidence: "Med", partialOcclusion: false },
    ];
    attachSessionCompanion(burst);
    const aged = attachSessionCompanion(result("age", "file://burst-2.jpg", "age-sharp")).result;
    expect(hasRealScore(aged.score)).toBe(true);
  });
});
