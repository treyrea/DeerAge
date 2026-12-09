/**
 * Mounts the real Results screen for a screenshot.
 * The photo URL is passed in. It is not imported, so it stays out of the app bundle.
 */

import "react-native-gesture-handler";
import "react-native-reanimated";
import React, { useState } from "react";
import { NavigationContainer } from "@react-navigation/native";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { ResultsScreen } from "../screens/ResultsScreen";
import { useDeerScoringStore } from "../state/deerScoringStore";
import { useSubscriptionStore } from "../state/subscriptionStore";
import { calculateBooneAndCrockettScore } from "../utils/boone-crockett-calculator";
import type { AntlerMeasurements, DeerScoringResult } from "../types/deer-scoring";

const Stack = createNativeStackNavigator();

function side(length: number, which: "left" | "right") {
  return { length, side: which };
}

function measurements(): AntlerMeasurements {
  return {
    rightMainBeam: { length: 26, side: "right" },
    leftMainBeam: { length: 24, side: "left" },
    rightG1: side(6.5, "right"),
    leftG1: side(6.5, "left"),
    rightG2: side(14, "right"),
    leftG2: side(14, "left"),
    rightG3: side(12, "right"),
    leftG3: side(12, "left"),
    rightG4: side(9, "right"),
    leftG4: side(9, "left"),
    rightG5: side(5, "right"),
    leftG5: side(5, "left"),
    rightCircumferences: { h1: 5, h2: 4.5, h3: 4, h4: 3.5 },
    leftCircumferences: { h1: 5, h2: 4.5, h3: 4, h4: 3.5 },
    insideSpread: 18,
    abnormalPoints: [],
    totalPoints: 12,
    leftSidePoints: 6,
    rightSidePoints: 6,
    totalAbnormalPoints: 0,
  };
}

function resultFor(photo: string): DeerScoringResult {
  return {
    analysisId: "preview-double-g4",
    timestamp: new Date("2026-12-08T15:00:00Z"),
    analysisMode: "score",
    capturedFrames: [{
      frameIndex: 0,
      imageUri: photo,
      detectedAntlers: true,
      confidence: "High",
      partialOcclusion: false,
    }],
    fusedFrameCount: 1,
    angleCount: 1,
    score: calculateBooneAndCrockettScore(measurements()),
    scoreRange: { low: 183, high: 207 },
    pointCount: {
      angle: "broadside_left",
      left: "clear",
      right: "hidden",
      seen: 6,
      leftSeen: 6,
      rightSeen: 0,
      range: { min: 10, max: 12 },
      note: "Broadside view: far side estimated.",
    },
    scale: { method: "hybrid", pixelsPerInch: 12, confidence: "Med" },
    age: {
      estimatedAge: "4.5-5.5 years",
      confidence: "Med",
      factors: { bodySize: "Med", antlerMass: "Med", beamDiameter: "Med", neckSize: "Med" },
    },
    processingTime: 1200,
    onDeviceProcessing: false,
    cloudRefinementUsed: true,
    distanceAdjusted: false,
  };
}

function Blank() {
  return null;
}

/** The shipped Results screen, with a Double G4 read already in the store. */
export function ResultsScorePreview({ photo }: { photo: string }) {
  const [ready] = useState(() => {
    useDeerScoringStore.setState({
      currentResult: resultFor(photo),
      isProcessing: false,
      error: null,
      errorCode: null,
    });
    useSubscriptionStore.setState({ entitled: true, firstResultPaywallSeen: true, pendingPaywall: false });
    return true;
  });
  if (!ready) return null;
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <NavigationContainer>
        <Stack.Navigator screenOptions={{ headerShown: false }}>
          <Stack.Screen name="Results" component={ResultsScreen} />
          <Stack.Screen name="HomeMain" component={Blank} />
          <Stack.Screen name="TierPaywall" component={Blank} />
          <Stack.Screen name="OfflineAgeGuide" component={Blank} />
          <Stack.Screen name="AddAngles" component={Blank} />
        </Stack.Navigator>
      </NavigationContainer>
    </GestureHandlerRootView>
  );
}
