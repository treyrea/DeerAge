/**
 * Age My Deer and "age this deer" after a rack score must send the same read.
 * The rack score, tine list, and gross stay off the request. A prior job id
 * is only the free follow-up waiver. It is not part of the age cache, so the
 * second path reuses the first body age for this photo.
 */

import { MULTI_PHOTO_COMBINE_ENABLED } from "../../../shared/multi-photo";
import type { ExplainableAgeEstimation } from "../types/deer-scoring";

export interface AgeAnalysisRequest {
  mode: "age";
  imageUris: string[];
  minimumShooterAge: number;
  species: string;
  rescoreOf?: string;
}

export function ageAnalysisRequest(input: {
  imageUri: string;
  extraImageUris?: string[] | null;
  minimumShooterAge: number;
  species: string;
  rescoreOf?: string | null;
  /** Present on the score-then-age path. Ignored so it cannot change the read. */
  rack?: unknown;
}): AgeAnalysisRequest {
  const extras = MULTI_PHOTO_COMBINE_ENABLED
    ? (input.extraImageUris ?? []).filter((uri) => uri && uri !== input.imageUri)
    : [];
  const request: AgeAnalysisRequest = {
    mode: "age",
    imageUris: [input.imageUri, ...extras].slice(0, 3),
    minimumShooterAge: input.minimumShooterAge,
    species: input.species,
  };
  if (input.rescoreOf) request.rescoreOf = input.rescoreOf;
  return request;
}

export function ageCacheKey(input: {
  imageUri: string;
  extraImageUris?: string[] | null;
  fingerprint?: string | null;
  minimumShooterAge: number;
  species: string;
}): string {
  const image = input.fingerprint && input.fingerprint.length > 0 ? input.fingerprint : input.imageUri;
  const extras = MULTI_PHOTO_COMBINE_ENABLED
    ? (input.extraImageUris ?? []).filter((uri) => uri && uri !== input.imageUri).join("\0")
    : "";
  return [image, extras, String(input.minimumShooterAge), input.species].join("\0");
}

const ages = new Map<string, ExplainableAgeEstimation>();

export function recallCachedAge(key: string): ExplainableAgeEstimation | null {
  return ages.get(key) ?? null;
}

export function rememberCachedAge(key: string, age: ExplainableAgeEstimation): void {
  ages.set(key, age);
}

export function clearAgeCache(): void {
  ages.clear();
}
