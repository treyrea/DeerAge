/**
 * Deer Scoring State Management with Zustand
 * Includes distance capture integration for improved accuracy
 */

import { create } from "zustand";
import { useScanProgress } from "./scanProgress";
import { persist, createJSONStorage } from "zustand/middleware";
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as FileSystem from 'expo-file-system/legacy';
import {
  DeerScoringResult,
  DeerAnalysisFrame,
  AgeEstimation,
  ExplainableAgeEstimation,
  PropertyRules,
} from "../types/deer-scoring";
import { fuseMultiFrameMeasurements, generateExplainableRackScoring, lastProxyAgeYears, lastProxyAngleQuality, lastProxyAngleReason, lastProxyGrossScore, lastProxyPointCount, lastProxyScale, lastProxyScoreRange, lastScoreJobId, lastShotReceipt } from "../api/deer-analysis";
import { consumeScanFollowUp, peekScanFollowUp } from "../lib/scan-follow-up";
import { angleScoreMatches, consumeAngleScore, distinctAngleCount, peekAngleScore } from "../lib/score-angles";
import { createAgeResult } from "../lib/age-result";
import { attachSessionCompanion, companionFor, companionHistoryPatch } from "../lib/photo-session";
import { formatAgeClass } from "../utils/age-class";
import { calculateBooneAndCrockettScore, hasAntlerMeasurements, hasRealScore, scoreFromServerGross } from "../utils/boone-crockett-calculator";
import {
  estimateScaleFromMultiView,
  estimateDeerAge,
} from "../utils/scale-and-age-estimation";
import { analyzeExplainableAge } from "../api/explainable-age-analysis";
import { pickSharpestFrame } from "../lib/sharpest-frame";
import { MULTI_PHOTO_COMBINE_ENABLED } from "../../../shared/multi-photo";
import { consumeKeptReads, consumeMultiPhoto } from "../lib/multi-photo-session";
import { ownReadFromAge } from "../lib/own-reads";
import { AnalysisError, type AnalysisErrorCode, type FairUseLimit } from "../api/errors";
import { useSubscriptionStore } from "./subscriptionStore";
import { useNetworkStore } from "./networkStore";
import { useDistanceStore } from "./distanceStore";
import { computeDistanceAdjustment, calculateOverallConfidence } from "../utils/distance-adjustment";
import { reportedAgeConfidence } from "../lib/low-confidence-retake";
import { migratePropertyRules } from "../lib/points-rule";

// Directory for storing deer images permanently
const DEER_IMAGES_DIR = `${FileSystem.documentDirectory}deer_images/`;

/**
 * Ensure the deer images directory exists
 */
const ensureDirectoryExists = async () => {
  const dirInfo = await FileSystem.getInfoAsync(DEER_IMAGES_DIR);
  if (!dirInfo.exists) {
    await FileSystem.makeDirectoryAsync(DEER_IMAGES_DIR, { intermediates: true });
  }
};

/**
 * Copy image to permanent storage and return new URI
 */
const copyImageToPermanentStorage = async (sourceUri: string, analysisId: string): Promise<string> => {
  await ensureDirectoryExists();
  const filename = `${analysisId}_${Date.now()}.jpg`;
  const destUri = `${DEER_IMAGES_DIR}${filename}`;

  try {
    await FileSystem.copyAsync({
      from: sourceUri,
      to: destUri,
    });
    return destUri;
  } catch (error) {
    console.error("Failed to copy image:", error);
    return sourceUri; // Return original if copy fails
  }
};

interface DeerScoringState {
  // State
  isCapturing: boolean;
  isProcessing: boolean;
  capturedFrames: DeerAnalysisFrame[];
  currentResult: DeerScoringResult | null;
  error: string | null;
  errorCode: AnalysisErrorCode | null;
  errorTip: string | null;
  errorLimit: FairUseLimit | null;
  /** The answering server will spend a pack credit past this cap. The app does not sell a pack from this error. */
  errorCreditsBypass: boolean;
  provisional: { fieldCall: string; note: string; ageClass: string } | null;
  history: DeerScoringResult[];
  analysisMode: "age" | "score";

  // Property Rules (settings)
  propertyRules: PropertyRules;

  // Email collection tracking
  userEmail: string | null;
  analysisCount: number;
  hasSeenEmailPrompt: boolean;
  emailPromptDismissedCount: number;

  // Actions
  setAnalysisMode: (mode: "age" | "score") => void;
  setPropertyRules: (rules: Partial<PropertyRules>) => void;
  setUserEmail: (email: string) => void;
  markEmailPromptSeen: () => void;
  dismissEmailPrompt: () => void;
  startCapture: () => void;
  addFrame: (frame: DeerAnalysisFrame) => void;
  stopCapture: () => void;
  processFrames: () => Promise<void>;
  clearCurrentResult: () => void;
  saveToHistory: (result: DeerScoringResult) => Promise<void>;
  updateHistory: (result: DeerScoringResult) => void;
  patchHistory: (analysisId: string, patch: Partial<DeerScoringResult>) => void;
  deleteFromHistory: (analysisId: string) => Promise<void>;
  clearHistory: () => Promise<void>;
  reset: () => void;
}

let analysisInFlight = false;

function publishLinkedResult(
  set: (partial: Partial<DeerScoringState>) => void,
  get: () => DeerScoringState,
  result: DeerScoringResult,
): void {
  const { result: linked, peer } = attachSessionCompanion(result);
  if (peer) {
    const patch = companionHistoryPatch(peer);
    if (Object.keys(patch).length > 0) get().patchHistory(peer.analysisId, patch);
  }
  set({ currentResult: linked, isProcessing: false });
}

export const useDeerScoringStore = create<DeerScoringState>()(
  persist(
    (set, get) => ({
  // Initial state
  isCapturing: false,
  isProcessing: false,
  capturedFrames: [],
  currentResult: null,
  error: null,
  errorCode: null,
  errorTip: null,
  errorLimit: null,
  errorCreditsBypass: false,
  provisional: null,
  history: [],
  analysisMode: "score" as "age" | "score",
  propertyRules: {
    minimumShooterAge: 4.5,
    minimumPoints: null,
    species: "whitetail",
    isRutSeason: false,
    region: undefined,
  },

  // Email collection tracking
  userEmail: null,
  analysisCount: 0,
  hasSeenEmailPrompt: false,
  emailPromptDismissedCount: 0,

  // Set analysis mode
  setAnalysisMode: (mode: "age" | "score") => {
    set({ analysisMode: mode });
  },

  // Set property rules
  setPropertyRules: (rules: Partial<PropertyRules>) => {
    const { propertyRules } = get();
    set({ propertyRules: { ...propertyRules, ...rules } });
  },

  // Email collection actions
  setUserEmail: (email: string) => {
    set({ userEmail: email });
  },

  markEmailPromptSeen: () => {
    set({ hasSeenEmailPrompt: true });
  },

  dismissEmailPrompt: () => {
    const { emailPromptDismissedCount } = get();
    set({ emailPromptDismissedCount: emailPromptDismissedCount + 1 });
  },

  // Start capturing frames
  startCapture: () => {
    set({
      isCapturing: true,
      capturedFrames: [],
      error: null,
      errorCode: null,
      errorTip: null,
      errorLimit: null,
      errorCreditsBypass: false,
      currentResult: null,
    });
  },

  // Add a captured frame
  addFrame: (frame: DeerAnalysisFrame) => {
    const { capturedFrames } = get();
    set({
      capturedFrames: [...capturedFrames, frame],
    });
  },

  // Stop capturing
  stopCapture: () => {
    set({ isCapturing: false });
  },

  // Process all captured frames. A second call while one scan is running does not start another.
  processFrames: async () => {
    if (analysisInFlight) return;
    analysisInFlight = true;
    const multiPhoto = consumeMultiPhoto();
    const keptReads = consumeKeptReads();
    try {
    console.log("[Store] processFrames called");

    // Set processing state immediately (synchronously) before any async operations
    set({ isProcessing: true, error: null, errorCode: null, errorTip: null, errorLimit: null, errorCreditsBypass: false });

    const { capturedFrames, analysisMode, propertyRules } = get();
    useScanProgress.getState().start(analysisMode === "age" ? "age" : "score");

    console.log("[Store] Frame count:", capturedFrames.length, "Mode:", analysisMode);

    if (capturedFrames.length === 0) {
      consumeScanFollowUp();
      set({
        error: "The burst didn't capture any frames. Hold the phone steady and try again.",
        errorCode: "zero_frames",
        errorTip: null,
        errorLimit: null,
        errorCreditsBypass: false,
        isProcessing: false,
        currentResult: null,
      });
      return;
    }

    const network = useNetworkStore.getState();
    if (!network.isConnected || network.isInternetReachable === false) {
      consumeScanFollowUp();
      set({
        error: analysisMode === "age"
          ? "Age mode is offline. DeerAge needs a connection to estimate age."
          : "You're offline. DeerAge needs a connection to score the rack.",
        errorCode: "network",
        errorTip: null,
        errorLimit: null,
        errorCreditsBypass: false,
        isProcessing: false,
        currentResult: null,
      });
      return;
    }

    const queuedFollowUp = peekAngleScore();
    const followUpMatches = angleScoreMatches(queuedFollowUp, capturedFrames);
    const followUpOf = (followUpMatches ? queuedFollowUp?.rescoreOf : null) || peekScanFollowUp();
    if (!followUpOf && !useSubscriptionStore.getState().canStartAnalysis()) {
      consumeScanFollowUp();
      set({
        error: "You've used your 3 free analyses.",
        errorCode: "quota",
        errorTip: null,
        errorLimit: null,
        errorCreditsBypass: false,
        isProcessing: false,
        currentResult: null,
      });
      return;
    }

    try {
      const startTime = Date.now();

      // FOR AGE MODE: Use explainable age analysis
      if (analysisMode === "age") {
        const distanceState = useDistanceStore.getState();
        const pendingDistanceAge = distanceState.pendingDistance;
        const pendingZoomMetaAge = distanceState.pendingZoomMeta;

        const combine = multiPhoto && MULTI_PHOTO_COMBINE_ENABLED;
        const separate = multiPhoto && !MULTI_PHOTO_COMBINE_ENABLED;
        const ageFrame = combine || separate ? capturedFrames[0] : ((await pickSharpestFrame(capturedFrames)) ?? capturedFrames[0]);
        const ageFrames = combine || separate ? capturedFrames.slice(0, 3) : [ageFrame];

        let explainableAge: ExplainableAgeEstimation | undefined;
        let ownReads: DeerScoringResult["ownReads"];
        if (separate) {
          const fresh = [];
          let followUp = consumeScanFollowUp();
          for (const frame of ageFrames) {
            if (!frame.imageUri) continue;
            if (fresh.length > 0 && !useSubscriptionStore.getState().canStartAnalysis()) break;
            try {
              const age = await analyzeExplainableAge(
                frame.imageUri,
                propertyRules.minimumShooterAge,
                propertyRules,
                [],
                followUp,
              );
              followUp = null;
              fresh.push(ownReadFromAge(frame.imageUri, age));
              explainableAge = age;
            } catch (error) {
              if (fresh.length === 0) throw error;
              break;
            }
          }
          if (!explainableAge) {
            throw new Error("DeerAge couldn't finish this photo. Try it once more.");
          }
          const seen = new Set(fresh.map((item) => item.imageUri));
          ownReads = [...fresh, ...keptReads.filter((item) => item.imageUri && !seen.has(item.imageUri))];
        } else {
          explainableAge = await analyzeExplainableAge(
            ageFrame.imageUri,
            propertyRules.minimumShooterAge,
            propertyRules,
            combine ? ageFrames.slice(1).map((frame) => frame.imageUri) : [],
            consumeScanFollowUp(),
          );
        }

        const distanceInfoForScale = pendingDistanceAge ? {
          distanceYards: pendingDistanceAge.distanceYards,
          confidence: pendingDistanceAge.confidence,
        } : undefined;
        const scale = lastProxyScale && lastProxyScale.pixelsPerInch > 0
          ? lastProxyScale
          : estimateScaleFromMultiView(ageFrames, distanceInfoForScale);

        const processingTime = Date.now() - startTime;

        // Compute distance adjustment for age mode (using variables declared earlier)
        const distanceAdjustmentAge = computeDistanceAdjustment(
          pendingDistanceAge?.distanceYards,
          pendingDistanceAge?.confidence,
          pendingZoomMetaAge ?? undefined
        );

        // Calculate adjusted confidence based on explainable age confidence
        const reportedAge = reportedAgeConfidence(explainableAge?.overallConfidence);
        const analysisConfidenceAge = reportedAge == null
          ? undefined
          : calculateOverallConfidence(reportedAge / 100, distanceAdjustmentAge) / 100;

        const result: DeerScoringResult = createAgeResult({
          analysisId: `deer-age-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
          timestamp: new Date(),
          capturedFrames: ageFrames,
          scale,
          explainableAge,
          processingTime,
          distanceMeasurement: pendingDistanceAge ? {
            distanceYards: pendingDistanceAge.distanceYards,
            source: pendingDistanceAge.source,
            confidence: pendingDistanceAge.confidence,
            timestamp: pendingDistanceAge.timestamp,
            notes: pendingDistanceAge.notes,
          } : undefined,
          zoomMeta: pendingZoomMetaAge ?? undefined,
          analysisConfidence: analysisConfidenceAge,
          distanceAdjusted: !!pendingDistanceAge,
          shotReceipt: lastShotReceipt,
          ownReads,
        });

        // Record telemetry
        distanceState.recordTelemetry({
          analysisId: result.analysisId,
          hasDistance: !!pendingDistanceAge,
          distanceYards: pendingDistanceAge?.distanceYards,
          source: pendingDistanceAge?.source,
          confidence: pendingDistanceAge?.confidence,
          timestamp: new Date().toISOString(),
        });

        // Clear pending distance
        distanceState.clearPendingDistance();

        publishLinkedResult(set, get, result);
        return;
      }

      // FOR SCORE MODE: Use existing antler scoring logic
      // Get pending distance from distance store FIRST so we can use it for scale estimation
      const distanceState = useDistanceStore.getState();
      const pendingDistance = distanceState.pendingDistance;
      const pendingZoomMeta = distanceState.pendingZoomMeta;

      // Pass distance info to scale estimation for improved confidence
      const distanceInfoForScale = pendingDistance ? {
        distanceYards: pendingDistance.distanceYards,
        confidence: pendingDistance.confidence,
      } : undefined;

      // Step 1: Estimate scale from multi-view (or single frame) with distance info
      const fallbackScale = estimateScaleFromMultiView(capturedFrames, distanceInfoForScale);

      // Step 2: Fuse measurements from the sampled frames on the proxy.
      // A follow-up with named angles sends those stills, not the whole burst.
      const queued = consumeAngleScore();
      const angleScore = angleScoreMatches(queued, capturedFrames) ? queued : null;
      const scoreFollowUp = angleScore?.rescoreOf || consumeScanFollowUp();
      const scoreFrames: DeerAnalysisFrame[] = angleScore
        ? angleScore.shots.map((shot, index) => ({
          frameIndex: index,
          imageUri: shot.imageUri,
          angleLabel: shot.angleLabel,
          detectedAntlers: true,
          confidence: "Med",
          partialOcclusion: false,
        }))
        : capturedFrames;
      let measurements = await fuseMultiFrameMeasurements(
        scoreFrames,
        fallbackScale,
        propertyRules.minimumShooterAge,
        scoreFollowUp || angleScore
          ? {
            ...(angleScore ? { labels: angleScore.shots.map((shot) => shot.angleLabel) } : {}),
            rescoreOf: scoreFollowUp,
          }
          : undefined,
      );
      const scale = lastProxyScale && lastProxyScale.pixelsPerInch > 0 ? lastProxyScale : fallbackScale;

      // Step 3: Calculate B&C score. A gross with no tines is the server's score, not 0.
      let score = calculateBooneAndCrockettScore(measurements);
      if (lastProxyGrossScore != null && lastProxyGrossScore > 0) {
        score = scoreFromServerGross(score, lastProxyGrossScore);
      }

      const cloudRefinementUsed = true;

      // Step 5: Explain a real rack. Do not narrate an all-zero score.
      const explainableRackScore = hasRealScore(score) && hasAntlerMeasurements(measurements)
        ? generateExplainableRackScoring(score, measurements)
        : undefined;

      const age = lastProxyAgeYears
        ? {
            estimatedAge: formatAgeClass(lastProxyAgeYears).endsWith("+")
              ? "5.5+ years" as const
              : `${formatAgeClass(lastProxyAgeYears).replace("–", "-")} years` as AgeEstimation["estimatedAge"],
            confidence: score.overallConfidence,
            factors: {
              bodySize: "Med" as const,
              antlerMass: "Med" as const,
              beamDiameter: "Med" as const,
              neckSize: "Med" as const,
            },
          }
        : estimateDeerAge(measurements);

      // Step 7: Count frames used - use total captured frames since we don't update detectedAntlers flag
      const fusedFrameCount = scoreFrames.length;

      const processingTime = Date.now() - startTime;

      // Compute distance adjustment (using variables declared earlier)
      const distanceAdjustment = computeDistanceAdjustment(
        pendingDistance?.distanceYards,
        pendingDistance?.confidence,
        pendingZoomMeta ?? undefined
      );

      // Calculate adjusted confidence
      const baseConfidence = score.overallConfidence === "High" ? 0.9 : score.overallConfidence === "Med" ? 0.7 : 0.5;
      const analysisConfidence = calculateOverallConfidence(baseConfidence, distanceAdjustment) / 100;

      // Create result with distance data
      const result: DeerScoringResult = {
        analysisId: `deer-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
        timestamp: new Date(),
        analysisMode: "score",
        capturedFrames: scoreFrames,
        fusedFrameCount,
        angleCount: distinctAngleCount(scoreFrames.map((frame) => frame.angleLabel)),
        scoreJobId: lastScoreJobId ?? undefined,
        score,
        scoreRange: lastProxyScoreRange ?? undefined,
        pointCount: lastProxyPointCount ?? undefined,
        angleQuality: lastProxyAngleQuality ?? undefined,
        angleReason: lastProxyAngleReason ?? undefined,
        scale,
        age,
        explainableRackScore, // New: explainable rack scoring data
        processingTime,
        onDeviceProcessing: !cloudRefinementUsed,
        cloudRefinementUsed,
        // Distance data
        distanceMeasurement: pendingDistance ? {
          distanceYards: pendingDistance.distanceYards,
          source: pendingDistance.source,
          confidence: pendingDistance.confidence,
          timestamp: pendingDistance.timestamp,
          notes: pendingDistance.notes,
        } : undefined,
        zoomMeta: pendingZoomMeta ?? undefined,
        analysisConfidence,
        distanceAdjusted: !!pendingDistance,
        shotReceipt: lastShotReceipt,
      };

      // Record telemetry
      distanceState.recordTelemetry({
        analysisId: result.analysisId,
        hasDistance: !!pendingDistance,
        distanceYards: pendingDistance?.distanceYards,
        source: pendingDistance?.source,
        confidence: pendingDistance?.confidence,
        timestamp: new Date().toISOString(),
      });

      // Clear pending distance
      distanceState.clearPendingDistance();

      publishLinkedResult(set, get, result);
    } catch (error) {
      const analysisError = error instanceof AnalysisError ? error : null;
      const errorMessage = analysisError?.message
        || (error instanceof Error ? error.message : "Failed to analyze image. Please try again.");
      set({
        error: errorMessage,
        errorCode: analysisError?.code ?? "unknown",
        errorTip: analysisError?.tip || null,
        errorLimit: analysisError?.limit ?? null,
        errorCreditsBypass: analysisError?.creditsBypass === true,
        isProcessing: false,
        currentResult: null,
      });
    }
    } finally {
      analysisInFlight = false;
    }
  },

  // Clear current result
  clearCurrentResult: () => {
    set({ currentResult: null, capturedFrames: [], error: null, errorCode: null, errorTip: null, errorLimit: null, errorCreditsBypass: false });
  },

  // Save result to history
  saveToHistory: async (result: DeerScoringResult) => {
    const linked = companionFor(result);
    const { history, analysisCount } = get();
    const existingIndex = history.findIndex((item) => item.analysisId === linked.analysisId);
    if (existingIndex !== -1) {
      const existing = history[existingIndex];
      const next = [...history];
      next[existingIndex] = {
        ...existing,
        ...linked,
        capturedFrames: existing.capturedFrames.length > 0 ? existing.capturedFrames : linked.capturedFrames,
      };
      set({ history: next });
      return;
    }

    // Copy the first frame's image to permanent storage
    let savedResult = linked;
    if (linked.capturedFrames.length > 0) {
      try {
        const firstFrame = linked.capturedFrames[0];
        const permanentUri = await copyImageToPermanentStorage(firstFrame.imageUri, linked.analysisId);

        // Update the result with permanent image URI
        savedResult = {
          ...linked,
          capturedFrames: [
            { ...firstFrame, imageUri: permanentUri },
            ...linked.capturedFrames.slice(1),
          ],
        };
      } catch (error) {
        console.error("Failed to save image to permanent storage:", error);
      }
    }

    set({
      history: [savedResult, ...history].slice(0, 50), // Keep last 50 results
      analysisCount: analysisCount + 1, // Increment analysis count for email prompt logic
    });
  },

  // Update existing history entry (for manual overrides)
  updateHistory: (result: DeerScoringResult) => {
    const { history } = get();
    const index = history.findIndex(h => h.analysisId === result.analysisId);

    if (index !== -1) {
      const updatedHistory = [...history];
      updatedHistory[index] = result;
      set({ history: updatedHistory });
    }
  },

  patchHistory: (analysisId: string, patch: Partial<DeerScoringResult>) => {
    const { history } = get();
    const index = history.findIndex((item) => item.analysisId === analysisId);
    if (index === -1) return;
    const next = [...history];
    next[index] = { ...next[index], ...patch };
    set({ history: next });
  },

  // Delete from history
  deleteFromHistory: async (analysisId: string) => {
    const { history } = get();
    const item = history.find(h => h.analysisId === analysisId);

    // Delete images from storage
    if (item) {
      for (const frame of item.capturedFrames) {
        if (frame.imageUri.startsWith(DEER_IMAGES_DIR)) {
          try {
            await FileSystem.deleteAsync(frame.imageUri, { idempotent: true });
          } catch (error) {
            console.error("Failed to delete image:", error);
          }
        }
      }
    }

    set({
      history: history.filter(h => h.analysisId !== analysisId),
    });
  },

  // Clear all history
  clearHistory: async () => {
    const { history } = get();

    // Delete all images
    for (const item of history) {
      for (const frame of item.capturedFrames) {
        if (frame.imageUri.startsWith(DEER_IMAGES_DIR)) {
          try {
            await FileSystem.deleteAsync(frame.imageUri, { idempotent: true });
          } catch (error) {
            console.error("Failed to delete image:", error);
          }
        }
      }
    }

    set({ history: [] });
  },

  // Reset everything
  reset: () => {
    set({
      isCapturing: false,
      isProcessing: false,
      capturedFrames: [],
      currentResult: null,
      error: null,
      errorCode: null,
      errorTip: null,
      errorLimit: null,
      errorCreditsBypass: false,
    });
  },
    }),
    {
      name: "deer-scoring-storage",
      storage: createJSONStorage(() => AsyncStorage),
      merge: (persisted, current) => {
        const saved = (persisted && typeof persisted === "object" ? persisted : {}) as Partial<DeerScoringState>;
        return {
          ...current,
          ...saved,
          propertyRules: migratePropertyRules(saved.propertyRules, current.propertyRules),
        };
      },
      partialize: (state) => ({
        history: state.history,
        propertyRules: state.propertyRules,
        userEmail: state.userEmail,
        analysisCount: state.analysisCount,
        hasSeenEmailPrompt: state.hasSeenEmailPrompt,
        emailPromptDismissedCount: state.emailPromptDismissedCount,
      }),
      onRehydrateStorage: () => (state) => {
        // Deduplicate history by analysisId when loading from storage
        if (state?.history) {
          const seen = new Set<string>();
          const deduplicatedHistory = state.history.filter((item) => {
            if (seen.has(item.analysisId)) {
              return false; // Skip duplicate
            }
            seen.add(item.analysisId);
            return true;
          });

          // Update state if duplicates were found
          if (deduplicatedHistory.length !== state.history.length) {
            state.history = deduplicatedHistory;
          }
        }
      },
    }
  )
);
