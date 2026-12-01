/**
 * Quick Check Camera Screen - Single tap, instant SHOOTER/LET WALK decision
 * Optimized for speed in hunting scenarios (about a 6 second result)
 */

import React, { useState, useRef, useEffect } from "react";
import { Alert, View, Text, Pressable, ActivityIndicator, Dimensions } from "react-native";
import { ScanProgressCompact } from "../components/ScanProgressView";
import { useScanProgress } from "../state/scanProgress";
import { Camera, useCameraDevice, useCameraPermission } from "react-native-vision-camera";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { useNavigation } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import Slider from "@react-native-community/slider";
import { quickAgeCheck } from "../api/quick-age-check";
import { isAnalysisError } from "../api/errors";
import { FairUseLimitView } from "../components/FairUseLimit";
import { useDeerScoringStore } from "../state/deerScoringStore";
import { useNetworkStore } from "../state/networkStore";
import { useSubscriptionStore } from "../state/subscriptionStore";
import { softPulse } from "../lib/haptics";
import { BUTTON_GREEN, CREAM, GOLD, INK } from "../theme/contrast";
import { tapSquare } from "../theme/tap";
import { FramingGuide } from "../components/FramingGuide";
import { CameraAccessPrompt } from "../components/CameraAccessPrompt";
import { FirstScanNote } from "../components/FirstScanNote";
import { freeLimitParams } from "../lib/paywall-moment";
import { useHunterProfile } from "../state/hunterProfile";
import { useRemoteConfig } from "../state/remoteConfig";
import { useSubjectFill } from "../hooks/useSubjectFill";
import { useWindowBox } from "../hooks/useWindowBox";
import { isSubjectFillAvailable } from "../lib/subject-fill";
import { resultTimeBadge } from "../lib/result-time-badge";
import {
  BODY_BOX_LIFT,
  frameBodyGoodHintFromCopy,
  frameBodyHintFromCopy,
  guideFrameSize,
} from "../lib/frame-fill";

type NavigationProp = NativeStackNavigationProp<any>;

const { width, height } = Dimensions.get("window");

export const QuickCheckCameraScreen = () => {
  const navigation = useNavigation<NavigationProp>();
  const insets = useSafeAreaInsets();

  const cameraRef = useRef<Camera>(null);
  const { hasPermission } = useCameraPermission();
  const device = useCameraDevice("back");
  const [isActive, setIsActive] = useState(true);

  const [isCapturing, setIsCapturing] = useState(false);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const firstNoteHeld = useRef(false);
  const [zoom, setZoom] = useState(1);
  const [fairUse, setFairUse] = useState<{ message: string; limit: "daily" | "monthly" | null } | null>(null);

  const propertyRules = useDeerScoringStore((s) => s.propertyRules);
  const markFirstScanTipSeen = useHunterProfile((s) => s.markFirstScanTipSeen);
  const showFirstScan = useHunterProfile((s) => !s.firstScanTipSeen);
  const scansUsed = useSubscriptionStore((s) => s.lifetimeAnalysesUsed);
  const scanCredits = useSubscriptionStore((s) => s.scanCredits);
  const firstScanTip = showFirstScan && scansUsed === 0 && scanCredits === 0;
  const frameBodyHint = frameBodyHintFromCopy(useRemoteConfig((s) => s.copy.frameBodyHint));
  const frameBodyGoodHint = frameBodyGoodHintFromCopy(useRemoteConfig((s) => s.copy.frameBodyGoodHint));
  const previewLayout = useWindowBox();
  const guideLayout = useWindowBox();
  const canDetectFill = isSubjectFillAvailable();
  const bodyFilled = useSubjectFill({
    enabled: canDetectFill && !isCapturing && !isAnalyzing,
    cameraRef,
    preview: previewLayout.box,
    guide: guideLayout.box,
  });
  const guideSize = guideFrameSize(width);
  if (firstScanTip) firstNoteHeld.current = true;
  const holdFirstNote = firstScanTip || ((isCapturing || isAnalyzing) && firstNoteHeld.current);
  const showAimingChrome = !isCapturing && !isAnalyzing;

  // Get min and max zoom from device
  const minZoom = device?.minZoom ?? 1;
  const maxZoom = Math.min(device?.maxZoom ?? 10, 10);

  useEffect(() => {
    return () => {
      setIsActive(false);
    };
  }, []);

  // Single tap capture and analyze
  const handleQuickCapture = async () => {
    if (!cameraRef.current || isCapturing || isAnalyzing) return;

    const network = useNetworkStore.getState();
    if (!network.isConnected || network.isInternetReachable === false) {
      Alert.alert("You're offline", "Quick Check needs a connection. DeerAge sends the photo to estimate age.");
      return;
    }
    if (!useSubscriptionStore.getState().canStartAnalysis()) {
      navigation.navigate("TierPaywall", freeLimitParams());
      return;
    }

    setIsCapturing(true);
    markFirstScanTipSeen();
    softPulse();

    try {
      // Take single photo. The shutter stays silent.
      const photo = await cameraRef.current.takePhoto({
        flash: "off",
        enableShutterSound: false,
      });

      // Use the photo directly - the camera zoom already frames the subject
      const imageUri = `file://${photo.path}`;

      setIsCapturing(false);
      useScanProgress.getState().start("quick");
      setIsAnalyzing(true);

      // Run quick analysis (3-5 seconds)
      const result = await quickAgeCheck(imageUri, propertyRules.minimumShooterAge);

      useScanProgress.getState().finish();
      await new Promise((resolve) => setTimeout(resolve, 300));
      setIsAnalyzing(false);

      // Navigate to result screen
      navigation.replace("QuickCheckResult", {
        result,
        imageUri,
      });
    } catch (error) {
      setIsCapturing(false);
      setIsAnalyzing(false);
      const message = isAnalysisError(error) ? error.message : "Quick Check didn't finish. Check your connection and try again.";
      if (isAnalysisError(error) && error.code === "fair_use") {
        setFairUse({ message, limit: error.limit });
        softPulse();
        return;
      }
      console.error("Quick capture error:", error);
      softPulse();
      Alert.alert(isAnalysisError(error) && error.code === "quota" ? "Free analyses used" : isAnalysisError(error) && error.code === "not_configured" ? "Can't reach DeerAge" : "Quick Check failed", message, isAnalysisError(error) && error.code === "quota" ? [
        { text: "Not now", style: "cancel" },
        { text: "See plans", onPress: () => navigation.navigate("TierPaywall", freeLimitParams()) },
      ] : undefined);
    }
  };

  if (fairUse) {
    return (
      <FairUseLimitView
        message={fairUse.message}
        limit={fairUse.limit}
        onHome={() => navigation.popToTop()}
      />
    );
  }

  if (!hasPermission) {
    return <CameraAccessPrompt onClose={() => navigation.goBack()} />;
  }

  if (!device) {
    return (
      <View className="flex-1 bg-black" style={{ paddingTop: insets.top }}>
        <Pressable
          testID="camera-close"
          accessibilityLabel="Close"
          onPress={() => navigation.goBack()}
          hitSlop={8}
          style={[tapSquare, { marginLeft: 24, marginTop: 16 }]}
        >
          <Ionicons name="close" size={26} color="white" />
        </Pressable>
        <View className="flex-1 items-center justify-center">
          <Ionicons name="camera-outline" size={64} color="#666" />
          <Text className="text-white text-lg mt-4">No camera available</Text>
        </View>
      </View>
    );
  }

  return (
    <View className="flex-1 bg-black">
      {/* Camera View */}
      <View
        ref={previewLayout.ref}
        onLayout={previewLayout.onLayout}
        style={{ width, height }}
      >
      <Camera
        ref={cameraRef}
        style={{ width, height }}
        device={device}
        isActive={isActive && !isAnalyzing}
        photo={true}
        video={canDetectFill}
        zoom={zoom}
        onError={(error) => {
          console.error("Camera error:", error);
        }}
      />

      {/* Overlay UI */}
      <View
        className="absolute top-0 left-0 right-0 bottom-0"
        style={{ paddingTop: insets.top, paddingBottom: insets.bottom }}
        pointerEvents="box-none"
      >
        {/* Top Bar */}
        <View className="flex-row items-center justify-between px-6 py-4">
          <View style={{ width: 44 }} />

          <View className="px-4 py-2 rounded-full flex-row items-center" style={{ backgroundColor: GOLD }}>
            <Ionicons name="flash" size={16} color={INK} />
            <Text className="text-sm font-bold ml-2" style={{ color: INK }}>QUICK CHECK</Text>
          </View>

          <View style={{ width: 44 }} />
        </View>

        {/* The brackets stay in this column. Bottom chrome keeps its aiming
            height through the shutter and the wait, or this flex region grows
            and the box slips down. */}
        <View
          className="flex-1 items-center justify-center"
          pointerEvents="none"
          style={{ paddingBottom: height * BODY_BOX_LIFT }}
        >
          <FramingGuide
            width={guideSize.width}
            height={guideSize.height}
            filled={bodyFilled}
            hint={frameBodyHint}
            goodHint={frameBodyGoodHint}
            guideRef={guideLayout.ref}
            onGuideLayout={guideLayout.onLayout}
          />
        </View>
        {isAnalyzing ? (
          <View pointerEvents="none" style={{ position: "absolute", left: 0, right: 0, bottom: insets.bottom + 28, alignItems: "center" }}>
            <ScanProgressCompact fallbackMode="quick" />
          </View>
        ) : null}

        {/* Bottom Controls */}
        <View style={{ paddingBottom: insets.bottom + 16, paddingHorizontal: 24 }}>
          {holdFirstNote ? (
            <View style={{ opacity: showAimingChrome && firstScanTip ? 1 : 0 }} pointerEvents={showAimingChrome && firstScanTip ? "auto" : "none"}>
              <FirstScanNote onDismiss={markFirstScanTipSeen} />
            </View>
          ) : null}
          {/* Capture Button */}
          <View className="flex-row items-center justify-between mb-4">
            <Pressable
              testID="camera-close"
              accessibilityLabel="Close"
              onPress={() => navigation.goBack()}
              hitSlop={8}
              style={[tapSquare, { backgroundColor: "rgba(0,0,0,0.5)", borderRadius: 22 }]}
            >
              <Ionicons name="close" size={26} color="white" />
            </Pressable>
            <Pressable
              onPress={handleQuickCapture}
              disabled={isCapturing || isAnalyzing}
              className="items-center"
            >
              <View
                className="w-20 h-20 rounded-full items-center justify-center"
                style={{ backgroundColor: isAnalyzing ? "rgba(212, 175, 55, 0.3)" : "rgba(212, 175, 55, 0.45)" }}
              >
                <View
                  className="w-16 h-16 rounded-full items-center justify-center"
                  style={{ backgroundColor: isAnalyzing ? "#78716c" : GOLD }}
                >
                  {isCapturing ? (
                    <ActivityIndicator size="large" color={INK} />
                  ) : (
                    <Ionicons name="flash" size={32} color={INK} />
                  )}
                </View>
              </View>
              <Text className="text-white text-sm mt-2 font-semibold">
                {isCapturing ? "Capturing..." : isAnalyzing ? " " : "Quick Check"}
              </Text>
            </Pressable>
            <View style={{ width: 44 }} />
          </View>

          {/* Slider stays mounted while the shutter is down so the brackets do not drop. */}
          <View
            style={{ opacity: showAimingChrome ? 1 : 0 }}
            pointerEvents={showAimingChrome ? "auto" : "none"}
          >
            <View className="bg-black/60 rounded-xl p-3 mb-3">
              <View className="flex-row items-center">
                <Ionicons name="remove" size={20} color="white" />
                <Slider
                  style={{ flex: 1, height: 40, marginHorizontal: 8 }}
                  minimumValue={minZoom}
                  maximumValue={maxZoom}
                  value={zoom}
                  onValueChange={setZoom}
                  minimumTrackTintColor="#f59e0b"
                  maximumTrackTintColor="rgba(255,255,255,0.3)"
                  thumbTintColor="#ffffff"
                />
                <Ionicons name="add" size={20} color="white" />
                <View className="ml-2 bg-black/70 px-2 py-1 rounded min-w-[48px] items-center">
                  <Text className="text-white text-xs font-semibold">{zoom.toFixed(1)}x</Text>
                </View>
              </View>
            </View>
          </View>

          {/* Bottom info row. Same rule: hiding it must not shorten the column. */}
          <View style={{ opacity: showAimingChrome ? 1 : 0 }}>
            <View className="flex-row items-center justify-between">
              <View className="px-3 py-1.5 rounded-full flex-row items-center" style={{ backgroundColor: BUTTON_GREEN }}>
                <Ionicons name="timer" size={14} color={CREAM} />
                <Text className="text-xs font-semibold ml-1.5" style={{ color: CREAM }}>{resultTimeBadge("quick")}</Text>
              </View>
              <Text className="text-white/50 text-xs">
                Threshold: {propertyRules.minimumShooterAge}+ yrs
              </Text>
            </View>
          </View>
        </View>
      </View>
      </View>
    </View>
  );
};
