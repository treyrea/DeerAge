/**
 * Processing Screen - Shows analysis progress and results
 * Includes graceful error handling with helpful tips
 */

import React, { useEffect, useMemo } from "react";
import { View, Text, ScrollView, Pressable, Image, Dimensions, StatusBar } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { useDeerScoringStore } from "../state/deerScoringStore";
import { useNavigation } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { LinearGradient } from "expo-linear-gradient";
import { softPulse } from "../lib/haptics";
import { useRemoteConfig } from "../state/remoteConfig";
import { BLIND, NO_DEER_TIP, NO_DEER_TITLE, verdictWord } from "../utils/blind-verdict";
import { isNotLiveRejection, notLiveTips, rejectionTitle } from "../utils/not-live";
import { rejectionTips, SCAN_NOT_USED, scanWasRefunded } from "../utils/rejection-guidance";
import { type AnalysisErrorCode, messageForCode } from "../api/errors";
import { shouldAdvanceToResult } from "../lib/result-navigation";
import { freeLimitParams } from "../lib/paywall-moment";
import { FairUseLimitView } from "../components/FairUseLimit";
import { ScanProgressView } from "../components/ScanProgressView";
import { useScanProgress } from "../state/scanProgress";
import { useSubscriptionStore } from "../state/subscriptionStore";
import { shouldShowTrackingPrompt, useTrackingPrompt } from "../hooks/useTrackingPrompt";
import { quotaPassLine } from "../lib/paywall-offer";

type NavigationProp = NativeStackNavigationProp<any>;

const { width: SCREEN_WIDTH } = Dimensions.get("window");

type ErrorCategory = AnalysisErrorCode;

const getErrorDisplayInfo = (category: ErrorCategory, analysisMode: "age" | "score", annualPass = false) => {
  const base = (title: string, subtitle: string, tips: string[], icon: string, iconColor: string, bgColors: [string, string, string]) => ({
    icon, iconColor, bgColors, title, subtitle, tips,
  });
  if (category === "not_deer") {
    return base("NOT A DEER", messageForCode("not_deer"), ["Use a photo of a deer", "Keep the whole animal in the frame"], "paw", "#f59e0b", ["#78350f", "#451a03", "#1a1a1a"]);
  }
  if (category === "no_body") {
    return base(analysisMode === "age" ? "NEED THE WHOLE BODY" : "CAN'T SEE THE RACK", messageForCode("no_body"), ["Step back so the legs, belly, and back are in frame"], "body", "#f59e0b", ["#78350f", "#451a03", "#1a1a1a"]);
  }
  if (category === "no_antlers") {
    return base("NO ANTLERS VISIBLE", messageForCode("no_antlers"), rejectionTips("no_antlers"), "alert-circle", "#f59e0b", ["#78350f", "#451a03", "#1a1a1a"]);
  }
  if (category === "poor_quality") {
    return base("PHOTO IS HARD TO READ", messageForCode("poor_quality"), ["Use daylight and hold still"], "image", "#f59e0b", ["#78350f", "#451a03", "#1a1a1a"]);
  }
  if (category === "retake") {
    return base("Try another photo", messageForCode("retake"), [], "camera", "#D4AF37", ["#2B3420", "#1a1f16", "#1a1a1a"]);
  }
  if (category === "not_configured") {
    return base("CAN'T REACH DEERAGE", messageForCode("not_configured"), ["Your signal is fine; this is an app setup problem", "Close DeerAge fully, reopen it, and try again"], "construct", "#f59e0b", ["#78350f", "#451a03", "#1a1a1a"]);
  }
  if (category === "network") {
    return base(analysisMode === "age" ? "AGE MODE IS OFFLINE" : "YOU'RE OFFLINE", messageForCode("network"), ["DeerAge needs a connection to estimate age", "The field guide on Home works without a signal"], "cloud-offline", "#f87171", ["#7f1d1d", "#450a0a", "#1a1a1a"]);
  }
  if (category === "timeout") {
    return base("TOOK TOO LONG", messageForCode("timeout"), ["Try one clearer photo"], "time", "#f59e0b", ["#78350f", "#451a03", "#1a1a1a"]);
  }
  if (category === "rate_limited") {
    return base("TOO MANY REQUESTS", messageForCode("rate_limited"), ["Wait a few seconds, then try again"], "hourglass", "#f59e0b", ["#78350f", "#451a03", "#1a1a1a"]);
  }
  if (category === "fair_use") {
    return base("DAILY LIMIT REACHED", messageForCode("fair_use"), [], "calendar", "#D4AF37", ["#3D4A2F", "#1a1f16", "#1a1a1a"]);
  }
  if (category === "busy") {
    return base("DEERAGE IS BUSY", messageForCode("busy"), ["Wait a little while and try the same photo again"], "hourglass", "#f59e0b", ["#78350f", "#451a03", "#1a1a1a"]);
  }
  if (category === "quota") {
    return base("FREE ANALYSES USED", messageForCode("quota"), [quotaPassLine(annualPass)], "lock-closed", "#D4AF37", ["#3D4A2F", "#1a1f16", "#1a1a1a"]);
  }
  if (category === "zero_frames") {
    return base("NO FRAMES CAPTURED", messageForCode("zero_frames"), ["Hold the phone steady through the burst"], "camera", "#f59e0b", ["#78350f", "#451a03", "#1a1a1a"]);
  }
  return base("ANALYSIS FAILED", messageForCode("unknown"), ["Try another photo", "Check that you have a signal"], "alert-circle", "#ef4444", ["#7f1d1d", "#450a0a", "#1a1a1a"]);
};

export const ProcessingScreen = () => {
  const navigation = useNavigation<NavigationProp>();
  const insets = useSafeAreaInsets();

  const isProcessing = useDeerScoringStore((s) => s.isProcessing);
  const currentResult = useDeerScoringStore((s) => s.currentResult);
  const error = useDeerScoringStore((s) => s.error);
  const errorCode = useDeerScoringStore((s) => s.errorCode);
  const errorLimit = useDeerScoringStore((s) => s.errorLimit);
  const errorTip = useDeerScoringStore((s) => s.errorTip);
  const capturedFrames = useDeerScoringStore((s) => s.capturedFrames);
  const analysisMode = useDeerScoringStore((s) => s.analysisMode);
  const provisional = useDeerScoringStore((s) => s.provisional);
  const clearCurrentResult = useDeerScoringStore((s) => s.clearCurrentResult);
  const setAnalysisMode = useDeerScoringStore((s) => s.setAnalysisMode);
  const verdictLook = useRemoteConfig((s) => s.copy.verdictLook);
  const noDeerTitle = useRemoteConfig((s) => s.copy.noDeerTitle);
  const noDeerTip = useRemoteConfig((s) => s.copy.noDeerTip);
  const pendingPaywall = useSubscriptionStore((s) => s.pendingPaywall);
  const annualPassOn = useRemoteConfig((s) => s.flags.annualPass) === true;
  // A finished error (no deer, a TV, a rejection) is a result screen. Do not
  // wait for a successful age or a paywall summary, and do not ask while still processing.
  useTrackingPrompt(shouldShowTrackingPrompt(Boolean(error), pendingPaywall));

  // Get the image URI for error display
  const imageUri = capturedFrames[0]?.imageUri;

  // Categorize and get display info for error
  const errorInfo = useMemo(() => {
    if (!error && !errorCode) return null;
    const category: ErrorCategory = errorCode ?? "unknown";
    const display = getErrorDisplayInfo(category, analysisMode, annualPassOn);
    const notLive = isNotLiveRejection(category, error);
    const jawbone = notLive ? notLiveTips(error) : null;
    const guided = jawbone ?? rejectionTips(category, error);
    const notLiveColors: [string, string, string] = ["#78350f", "#451a03", "#1a1a1a"];
    return {
      category,
      ...display,
      title: rejectionTitle(category, error, display.title),
      subtitle: error || display.subtitle,
      tips: guided.length > 0 ? guided : display.tips,
      refunded: scanWasRefunded(category) || notLive,
      icon: notLive ? "paw" : display.icon,
      iconColor: notLive ? "#f59e0b" : display.iconColor,
      bgColors: notLive ? notLiveColors : display.bgColors,
    };
  }, [annualPassOn, error, errorCode, analysisMode]);

  // Haptic feedback on error
  useEffect(() => {
    if (!error) return;
    softPulse();
  }, [error]);

  // The result screen gives the one soft pulse. This screen only finishes the bar.
  useEffect(() => {
    // A stop (need a better look, no deer, no body) sets the error and must stay
    // on this screen. A previous result left in memory used to open the result
    // 350ms later, on its own, and that screen then rendered blank.
    if (!shouldAdvanceToResult({ isProcessing, hasResult: Boolean(currentResult), hasError: Boolean(error) })) return undefined;
    useScanProgress.getState().finish();
    const timer = setTimeout(() => {
      navigation.replace(analysisMode === "age" ? "AgeResults" : "Results");
    }, 350);
    return () => clearTimeout(timer);
  }, [isProcessing, currentResult, error, analysisMode, navigation]);

  // Modified safety check - don't redirect if we just had an error
  useEffect(() => {
    console.log("[Processing] Safety check - isProcessing:", isProcessing, "currentResult:", !!currentResult, "error:", error, "frameCount:", capturedFrames.length);

    // Don't redirect if there's an error or if we had an error recently
    // The error screen handles its own navigation after showing tips
    if (!isProcessing && !currentResult && !error && capturedFrames.length === 0) {
      console.log("[Processing] Safety check - clean state, user probably pressed back");
      // Only redirect if we're in a truly clean state (no recent errors)
      // Removed auto-redirect to let error screen show properly
    }
  }, [isProcessing, currentResult, error, capturedFrames]);

  const handleRetry = () => {
    clearCurrentResult();
    // Pop back to home, then user can start fresh
    navigation.popToTop();
  };

  const handleHome = () => {
    clearCurrentResult();
    // Pop all screens and go back to HomeMain
    navigation.popToTop();
  };

  const scanAgain = () => {
    setAnalysisMode(analysisMode);
    clearCurrentResult();
    navigation.popToTop();
    navigation.navigate("ModeSelect", { mode: analysisMode });
  };

  // A mount or a harvested deer is retake on Age, which would otherwise say
  // "NEED A BETTER LOOK". That photo is not a zoom problem.
  const needsAnotherLook = Boolean(
    errorInfo && analysisMode === "age" && !isNotLiveRejection(errorCode, error) && (
      errorInfo.category === "retake"
      || errorInfo.category === "poor_quality"
      || errorInfo.category === "unreadable"
      || errorInfo.category === "no_body"
    ),
  );

  if (error && errorCode === "fair_use") {
    return <FairUseLimitView message={error} limit={errorLimit} onHome={handleHome} />;
  }

  if (error && errorCode === "no_deer") {
    const title = noDeerTitle.trim() || error || NO_DEER_TITLE;
    const tip = noDeerTip.trim() || errorTip || NO_DEER_TIP;
    return (
      <View style={{ flex: 1, backgroundColor: BLIND.bg, paddingTop: insets.top, paddingBottom: insets.bottom }}>
        <StatusBar barStyle="light-content" />
        <ScrollView contentContainerStyle={{ flexGrow: 1, justifyContent: "center", paddingHorizontal: 28, paddingBottom: 16 }}>
          <Text style={{ color: BLIND.ink, fontSize: 32, fontWeight: "700", textAlign: "center" }}>{title}</Text>
          <Text style={{ color: BLIND.muted, fontSize: 17, lineHeight: 24, marginTop: 14, textAlign: "center" }}>{tip}</Text>
          <Text style={{ color: BLIND.ink, fontSize: 16, lineHeight: 22, marginTop: 16, textAlign: "center" }}>{SCAN_NOT_USED}</Text>
        </ScrollView>
        <View style={{ paddingHorizontal: 16, paddingBottom: 12 }}>
          <Pressable
            testID="no-deer-try-again"
            onPress={scanAgain}
            style={{ minHeight: 60, borderRadius: 14, backgroundColor: BLIND.button, alignItems: "center", justifyContent: "center" }}
          >
            <Text style={{ color: BLIND.buttonInk, fontSize: 18, fontWeight: "700" }}>Try again</Text>
          </Pressable>
          <Pressable
            testID="no-deer-done"
            onPress={handleHome}
            style={{ minHeight: 52, alignItems: "center", justifyContent: "center" }}
          >
            <Text style={{ color: BLIND.muted, fontSize: 17 }}>Done</Text>
          </Pressable>
        </View>
      </View>
    );
  }

  // Error UI - Graceful with tips (similar to QuickCheckResultScreen)
  if (error && errorInfo && needsAnotherLook) {
    const title = verdictWord("look", { look: verdictLook });
    return (
      <View style={{ flex: 1, backgroundColor: BLIND.bg, paddingTop: insets.top, paddingBottom: insets.bottom }}>
        <StatusBar barStyle="light-content" />
        <View style={{ paddingHorizontal: 8 }}>
          <Pressable onPress={handleHome} hitSlop={8} style={{ width: 44, height: 44, alignItems: "center", justifyContent: "center", alignSelf: "flex-start" }}>
            <Ionicons name="close" size={26} color={BLIND.muted} />
          </Pressable>
        </View>
        <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 16 }}>
          <Text
            adjustsFontSizeToFit
            minimumFontScale={0.65}
            numberOfLines={1}
            style={{ color: BLIND.look, fontSize: 40, fontWeight: "800", textAlign: "center" }}
          >
            {title}
          </Text>
          <Text style={{ color: BLIND.ink, fontSize: 17, lineHeight: 24, marginTop: 16, textAlign: "center" }}>
            {errorInfo.subtitle}
          </Text>
          {errorInfo.tips.length > 0 ? (
            <View style={{ marginTop: 16 }}>
              {errorInfo.tips.map((tip) => (
                <Text key={tip} style={{ color: BLIND.muted, fontSize: 16, lineHeight: 22, textAlign: "center", marginTop: 6 }}>{tip}</Text>
              ))}
            </View>
          ) : null}
          {errorInfo.refunded ? (
            <Text style={{ color: BLIND.ink, fontSize: 16, lineHeight: 22, marginTop: 14, textAlign: "center" }}>{SCAN_NOT_USED}</Text>
          ) : null}
          {imageUri ? (
            <Image source={{ uri: imageUri }} style={{ width: 72, height: 72, borderRadius: 12, alignSelf: "center", marginTop: 16 }} />
          ) : null}
        </ScrollView>
        <View style={{ flexDirection: "row", gap: 12, paddingHorizontal: 16, paddingTop: 8, paddingBottom: 12 }}>
          <Pressable onPress={scanAgain} style={{ flex: 1, minHeight: 60, borderRadius: 14, borderWidth: 1.5, borderColor: "#3A3832", alignItems: "center", justifyContent: "center" }}>
            <Text style={{ color: BLIND.ink, fontSize: 18, fontWeight: "700" }}>Scan again</Text>
          </Pressable>
          <Pressable testID="retake-done" onPress={handleHome} style={{ flex: 1, minHeight: 60, borderRadius: 14, backgroundColor: BLIND.button, alignItems: "center", justifyContent: "center" }}>
            <Text style={{ color: BLIND.buttonInk, fontSize: 18, fontWeight: "700" }}>Done</Text>
          </Pressable>
        </View>
      </View>
    );
  }

  if (error && errorInfo) {
    return (
      <View style={{ flex: 1, backgroundColor: "#1a1a1a" }}>
        <LinearGradient
          colors={errorInfo.bgColors}
          style={{ flex: 1, paddingTop: insets.top, paddingBottom: insets.bottom }}
        >
          {/* Close button */}
          <View style={{ position: "absolute", top: insets.top + 8, right: 16, zIndex: 10 }}>
            <Pressable
              onPress={handleHome}
              style={{ width: 44, height: 44, alignItems: "center", justifyContent: "center" }}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            >
              <Ionicons name="close" size={28} color="white" />
            </Pressable>
          </View>

          <ScrollView
            contentContainerStyle={{ flexGrow: 1, justifyContent: "center", paddingHorizontal: 24 }}
            showsVerticalScrollIndicator={false}
          >
            {/* Error Icon */}
            <View className="items-center">
              <View
                className="w-28 h-28 rounded-full items-center justify-center mb-5"
                style={{ backgroundColor: `${errorInfo.iconColor}30` }}
              >
                <Ionicons name={errorInfo.icon as keyof typeof Ionicons.glyphMap} size={64} color={errorInfo.iconColor} />
              </View>

              {/* Error Title */}
              <Text
                className="text-2xl font-black mb-2 text-center"
                style={{ color: errorInfo.iconColor }}
              >
                {errorInfo.title}
              </Text>

              {/* Error Subtitle */}
              <Text className="text-white/80 text-base text-center px-4 mb-5">
                {errorInfo.subtitle}
              </Text>

              {/* Image Thumbnail (if available) */}
              {imageUri && (
                <View
                  className="rounded-xl overflow-hidden mb-5 bg-black"
                  style={{ width: SCREEN_WIDTH * 0.35, height: SCREEN_WIDTH * 0.35 }}
                >
                  <Image
                    source={{ uri: imageUri }}
                    style={{ width: "100%", height: "100%" }}
                    resizeMode="contain"
                  />
                </View>
              )}

              {errorInfo.tips.length > 0 ? (
              <View className="bg-white/10 rounded-xl p-4 mb-6 w-full">
                <View className="flex-row items-center mb-3">
                  <Ionicons name="bulb" size={18} color={errorInfo.iconColor} />
                  <Text className="text-white font-semibold ml-2">Tips for better results:</Text>
                </View>
                {errorInfo.tips.map((tip) => (
                  <View key={tip} className="flex-row items-start mb-2">
                    <Text className="text-white/70 mr-2">•</Text>
                    <Text className="text-white/70 text-sm flex-1">{tip}</Text>
                  </View>
                ))}
                {errorInfo.refunded ? (
                  <Text className="text-white text-sm mt-2">{SCAN_NOT_USED}</Text>
                ) : null}
              </View>
              ) : errorInfo.refunded ? (
                <Text className="text-white text-sm mb-6">{SCAN_NOT_USED}</Text>
              ) : null}
            </View>
          </ScrollView>

          {/* Action Buttons */}
          <View style={{ paddingHorizontal: 24, paddingBottom: 16 }}>
            {errorInfo.category === "quota" ? (
              <Pressable
                onPress={() => navigation.navigate("TierPaywall", freeLimitParams())}
                style={{ backgroundColor: "#D4AF37", borderRadius: 12, paddingVertical: 16, alignItems: "center", marginBottom: 12 }}
              >
                <Text style={{ color: "#1a1f16", fontWeight: "bold" }}>See plans</Text>
              </Pressable>
            ) : null}
            <Pressable
              onPress={handleRetry}
              style={({ pressed }) => ({
                backgroundColor: pressed ? "#e5a922" : errorInfo.iconColor,
                borderRadius: 12,
                paddingVertical: 16,
                alignItems: "center",
                marginBottom: 12,
                opacity: pressed ? 0.9 : 1,
              })}
            >
              <View style={{ flexDirection: "row", alignItems: "center" }}>
                <Ionicons name="camera" size={20} color="#1a1a1a" />
                <Text style={{ color: "#1a1a1a", fontWeight: "bold", marginLeft: 8 }}>
                  {errorInfo.category === "retake" ? "Take another photo" : "Try Another Photo"}
                </Text>
              </View>
            </Pressable>

            <Pressable
              onPress={handleHome}
              style={({ pressed }) => ({
                borderRadius: 12,
                paddingVertical: 12,
                alignItems: "center",
                opacity: pressed ? 0.6 : 1,
              })}
            >
              <Text style={{ color: "rgba(255,255,255,0.6)" }}>Back to Home</Text>
            </Pressable>
          </View>
        </LinearGradient>
      </View>
    );
  }

  // Waiting: his photo, one bar, one line, honest time left.
  return (
    <View style={{ flex: 1, backgroundColor: BLIND.bg, paddingTop: insets.top, paddingBottom: insets.bottom }}>
      <StatusBar barStyle="light-content" />
      <View style={{ flex: 1, justifyContent: "center", paddingHorizontal: 24 }}>
        <ScanProgressView
          imageUri={imageUri}
          fallbackMode={analysisMode === "age" ? "age" : "score"}
          photoWidth={Math.min(SCREEN_WIDTH - 48, 420)}
        />
        {analysisMode === "age" && provisional?.fieldCall === "LET WALK" ? (
          <Text style={{ color: BLIND.walk, fontSize: 15, marginTop: 8, alignSelf: "center", width: Math.min(SCREEN_WIDTH - 48, 420) }}>
            {provisional.note || "Early read: let him walk."}
          </Text>
        ) : null}
      </View>
    </View>
  );
};
