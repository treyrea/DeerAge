import { MULTI_PHOTO_COMBINE_ENABLED } from "../../../shared/multi-photo";
import type { ExplainableAgeEstimation } from "../types/deer-scoring";
import {
  ageAnalysisRequest,
  ageCacheKey,
  clearAgeCache,
  recallCachedAge,
  rememberCachedAge,
} from "./age-request";

const age = {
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
  bodyOnlyAge: 3.5,
  viewAngle: "QUARTERING",
} as ExplainableAgeEstimation;

describe("age request identity", () => {
  beforeEach(() => {
    clearAgeCache();
  });

  it("sends the same age request from Age my deer and from Score my rack", () => {
    const direct = ageAnalysisRequest({
      imageUri: "file://trail-cam.jpg",
      minimumShooterAge: 4.5,
      species: "whitetail",
      rescoreOf: null,
    });
    const afterScore = ageAnalysisRequest({
      imageUri: "file://trail-cam.jpg",
      minimumShooterAge: 4.5,
      species: "whitetail",
      rescoreOf: null,
      rack: { gross: 142, beams: { left: 22, right: 21 }, tines: { left: { g1: 4 } } },
    });
    expect(afterScore).toEqual(direct);
    expect(afterScore).toEqual({
      mode: "age",
      imageUris: ["file://trail-cam.jpg"],
      minimumShooterAge: 4.5,
      species: "whitetail",
    });
    expect(JSON.stringify(afterScore)).not.toContain("gross");
    expect(JSON.stringify(afterScore)).not.toContain("beams");
    expect(JSON.stringify(afterScore)).not.toContain("rescoreOf");
  });

  it("reuses the cached body age for the same photo in this session", () => {
    const key = ageCacheKey({
      imageUri: "file://picker-a.jpg",
      fingerprint: "sha256-same-pixels",
      minimumShooterAge: 4.5,
      species: "whitetail",
    });
    const again = ageCacheKey({
      imageUri: "file://picker-b.jpg",
      fingerprint: "sha256-same-pixels",
      minimumShooterAge: 4.5,
      species: "whitetail",
    });
    expect(again).toBe(key);
    expect(recallCachedAge(key)).toBeNull();
    rememberCachedAge(key, age);
    expect(recallCachedAge(again)).toBe(age);
    expect(recallCachedAge(again)?.bodyOnlyAge).toBe(3.5);
    expect(recallCachedAge(again)?.ageLabel).toBe("3.5");
    const otherDeer = ageCacheKey({
      imageUri: "file://other.jpg",
      fingerprint: "sha256-other",
      minimumShooterAge: 4.5,
      species: "whitetail",
    });
    expect(recallCachedAge(otherDeer)).toBeNull();
  });

  it("sends one photo while combining is off", () => {
    expect(MULTI_PHOTO_COMBINE_ENABLED).toBe(false);
    const request = ageAnalysisRequest({
      imageUri: "file://trail-cam.jpg",
      extraImageUris: ["file://other-angle.jpg"],
      minimumShooterAge: 4.5,
      species: "whitetail",
    });
    expect(request.imageUris).toEqual(["file://trail-cam.jpg"]);
  });

  it("does not reuse an age after the lease minimum changes", () => {
    const first = ageCacheKey({ imageUri: "file://deer.jpg", minimumShooterAge: 3.5, species: "whitetail" });
    const next = ageCacheKey({ imageUri: "file://deer.jpg", minimumShooterAge: 4.5, species: "whitetail" });
    rememberCachedAge(first, age);
    expect(recallCachedAge(next)).toBeNull();
  });
});
