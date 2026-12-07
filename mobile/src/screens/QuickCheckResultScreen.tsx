/**
 * Quick Check Screen - Fast SHOOT/LET WALK result display
 * TPWD-Compliant - Designed for split-second decisions in the field
 */

import React from "react";
import { View, Text, Pressable, Image, Dimensions, ScrollView } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { useNavigation, useRoute } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { LinearGradient } from "expo-linear-gradient";
import type { QuickAgeResult } from "../api/quick-age-check";
import { useDeerScoringStore } from "../state/deerScoringStore";
import { useResultFollowUp } from "../hooks/useResultFollowUp";
import { useHeardAboutResultLeave } from "../hooks/useHeardAboutResultLeave";
import { HeardAboutCard } from "../components/HeardAboutCard";
import type { ReviewSubject } from "../lib/reviewPrompt";
import { formatAgeClass } from "../utils/age-class";
import { showPreShotRecord } from "../lib/lease-rules";
import { useSubscriptionStore } from "../state/subscriptionStore";
import { FieldCallCard } from "../components/FieldCallCard";
import { cuesForLean } from "../lib/range-lean-cues";
import { PreShotBar } from "../components/PreShotBar";
import { WrongCallCard } from "../components/WrongCallCard";
import { RegionHeadsUp, RegionOptionalPrompt } from "../components/HuntRegionSheet";
import { FreeScansLeft } from "../components/FreeScansLeft";
import { LowPackPrompt } from "../components/LowPackPrompt";
import { useMomentPaywall } from "../hooks/useMomentPaywall";
import { paywallMoment } from "../lib/paywall-moment";
import { LeaseManagerButton, shareRead as shareResult } from "../components/LeaseManagerButton";
import { ChallengeShare } from "../components/ChallengeShare";
import { BodyCueMethod } from "../components/BodyCueMethod";
import { showFreeRetake } from "../lib/pose-why";
import { activeHunt, useHunterProfile } from "../state/hunterProfile";
import type { ShotDraft } from "../types/shot-record";
import { bulletsFrom, fieldRead, normalizeFieldCall } from "../utils/field-call";
import { pointsAdvisory } from "../lib/points-rule";
import { PointsRuleNote } from "../components/PointsRuleNote";
import { notLiveTips, quickCheckRejectionTitle } from "../utils/not-live";
import { rejectionTips, SCAN_NOT_USED, scanWasRefunded } from "../utils/rejection-guidance";
import { beginScanFollowUp } from "../lib/scan-follow-up";
import { useRemoteConfig } from "../state/remoteConfig";
import { softPulse } from "../lib/haptics";
import { ResultLead } from "../components/ResultLead";
import { methodChipFindings, regionRows, withDescribeCues } from "../utils/body-cues";
import { INK, SECONDARY } from "../theme/contrast";
import { tapSquare } from "../theme/tap";

type NavigationProp = NativeStackNavigationProp<any>;

const { width: SCREEN_WIDTH } = Dimensions.get("window");

export const QuickCheckResultScreen = () => {
  const navigation = useNavigation<NavigationProp>();
  const route = useRoute();
  const insets = useSafeAreaInsets();

  const { result, imageUri } = route.params as {
    result: QuickAgeResult;
    imageUri: string;
  };

  const setAnalysisMode = useDeerScoringStore((s) => s.setAnalysisMode);
  const addFrame = useDeerScoringStore((s) => s.addFrame);
  const startCapture = useDeerScoringStore((s) => s.startCapture);
  const processFrames = useDeerScoringStore((s) => s.processFrames);

  const isShoot = result.decision === "SHOOT";
  // A result with no age is a failed read. Show the retake screen, never the lease minimum as an age.
  const missingAge = result.isValidImage !== false && (typeof result.ageYears !== "number" || !(result.ageYears > 0));
  const isInvalidImage = result.isValidImage === false || missingAge;
  const ageClassLabel = formatAgeClass(result.estimatedAgeClass);
  const leaseMinimum = useDeerScoringStore((s) => s.propertyRules.minimumShooterAge);
  const minimumPoints = useDeerScoringStore((s) => s.propertyRules.minimumPoints);
  const pendingPaywall = useSubscriptionStore((s) => s.pendingPaywall);
  const entitled = useSubscriptionStore((s) => s.entitled);
  const scanCredits = useSubscriptionStore((s) => s.scanCredits);
  const freeRetake = showFreeRetake({ entitled, scanCredits });
  const moment = !isInvalidImage
    ? paywallMoment({
      imageUri,
      ageLabel: formatAgeClass(result.estimatedAgeClass),
      call: result.fieldCall || (result.decision === "SHOOT" ? "SHOOTER" : "LET WALK"),
      confidence: result.confidence,
    })
    : null;
  const momentPaywall = useMomentPaywall(moment);
  const paywallUp = pendingPaywall || momentPaywall.covering;
  const reviewSubject: ReviewSubject = {
    moment: "scan",
    resultId: result.shotReceipt?.id ?? imageUri,
    fieldCall: result.fieldCall || (isInvalidImage ? null : result.decision === "SHOOT" ? "SHOOTER" : "LET WALK"),
    confidence: result.confidence,
    imageQuality: result.imageQuality,
    outcome: isInvalidImage
      ? (result.invalidImageReason ?? "error")
      : paywallUp
        ? "paywall"
        : result.betterAngle || null,
  };
  const followUp = useResultFollowUp(!isInvalidImage && !paywallUp, reviewSubject);
  useHeardAboutResultLeave(!isInvalidImage);
  const shootOrPass = useRemoteConfig((s) => s.flags.shootOrPass);
  const recordFlag = useRemoteConfig((s) => s.flags.preShotRecord);
  const leaseRules = useHunterProfile((s) => s.leaseRules);
  const recordsOn = showPreShotRecord(leaseRules, recordFlag);
  const readAt = React.useMemo(() => new Date().toLocaleString(), []);

  React.useEffect(() => {
    softPulse();
  }, [isShoot, isInvalidImage]);

  const handleFullAnalysis = () => {
    followUp.markRescan();
    beginScanFollowUp(result.scanJobId);
    softPulse();
    // Set up for full age analysis with the same image
    setAnalysisMode("age");
    startCapture();
    addFrame({ imageUri, frameIndex: 0, detectedAntlers: false, confidence: "Low", partialOcclusion: false });
    processFrames();
    navigation.replace("Processing");
  };

  const handleNewCheck = () => {
    followUp.markRescan();
    softPulse();
    navigation.replace("QuickCheckCamera");
  };

  const handleHome = () => {
    softPulse();
    // Pop all screens and go back to HomeMain
    navigation.popToTop();
  };

  // Handle invalid image case
  if (isInvalidImage) {
    const invalidTitle = quickCheckRejectionTitle({
      missingAge,
      reason: result.invalidImageReason,
      message: result.invalidImageMessage,
    });
    const harvestedTips = missingAge ? null : notLiveTips(result.invalidImageMessage);
    return (
      <View style={{ flex: 1, backgroundColor: "#1a1a1a" }}>
        <LinearGradient
          colors={["#78350f", "#451a03", "#1a1a1a"]}
          style={{ flex: 1, paddingTop: insets.top, paddingBottom: insets.bottom }}
        >
          {/* Close button */}
          <View style={{ position: "absolute", top: insets.top + 8, right: 16, zIndex: 10 }}>
            <Pressable
              onPress={handleHome}
              accessibilityLabel="Close"
              style={tapSquare}
              hitSlop={8}
            >
              <Ionicons name="close" size={28} color="white" />
            </Pressable>
          </View>

          <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingHorizontal: 24, paddingTop: 52, paddingBottom: 16 }}>
            <Image
              source={{ uri: imageUri }}
              style={{ width: "100%", height: Math.min(SCREEN_WIDTH * 0.9, 360), borderRadius: 16, backgroundColor: "#000" }}
              resizeMode="contain"
            />
          <View className="items-center px-2 mt-6">
            {/* Warning Icon */}
            <View
              className="w-32 h-32 rounded-full items-center justify-center mb-6"
              style={{ backgroundColor: "rgba(251, 191, 36, 0.3)" }}
            >
              <Ionicons name="warning" size={80} color="#fbbf24" />
            </View>

            {/* Invalid Image Title */}
            <Text className="text-3xl font-black mb-2 text-amber-400">
              {invalidTitle}
            </Text>

            {/* Explanation */}
            <Text className="text-white/80 text-lg text-center px-4 mb-4">
              {missingAge
                ? "DeerAge couldn't read this photo. Try again in a moment."
                : result.invalidImageMessage || "This image cannot be analyzed for deer aging."}
            </Text>

            {/* Tips */}
            {(() => {
              const retryTips = harvestedTips ?? rejectionTips(result.invalidImageReason, result.invalidImageMessage);
              const refunded = scanWasRefunded(result.invalidImageReason) || missingAge;
              if (retryTips.length === 0 && !refunded) return null;
              return (
                <View className="bg-white/10 rounded-xl p-4 mb-8 mx-4">
                  {retryTips.length > 0 ? <Text className="text-amber-400 font-semibold mb-2">Try this next:</Text> : null}
                  {retryTips.map((tip) => (
                    <Text key={tip} className="text-white/70 text-sm mb-1">• {tip}</Text>
                  ))}
                  {refunded ? (
                    <Text className="text-white text-sm mt-2">{SCAN_NOT_USED}</Text>
                  ) : null}
                </View>
              );
            })()}

          </View>
          </ScrollView>

          {/* Action Buttons */}
          <View style={{ paddingHorizontal: 24, paddingBottom: 16 }}>
            <Pressable
              onPress={handleNewCheck}
              style={({ pressed }) => ({
                backgroundColor: pressed ? "#e5a922" : "#fbbf24",
                borderRadius: 12,
                paddingVertical: 16,
                alignItems: "center",
                marginBottom: 12,
                opacity: pressed ? 0.9 : 1,
              })}
            >
              <View style={{ flexDirection: "row", alignItems: "center" }}>
                <Ionicons name="camera" size={20} color="#1a1a1a" />
                <Text style={{ color: "#1a1a1a", fontWeight: "bold", marginLeft: 8 }}>Try Another Photo</Text>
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

  // Age class display (NOT exact age - TPWD compliant)
  // Format key feature for display
  const keyFeatureDisplay = result.keyFeature === "neck_brisket"
    ? "Neck-Brisket"
    : result.keyFeature === "chest_hindquarter"
    ? "Chest Depth"
    : result.keyFeature === "leg_body"
    ? "Leg Proportion"
    : "";
  // Checked above: a missing age already returned the retake screen.
  const ageYears = result.ageYears as number;
  const callWord = result.fieldCall || (result.decision === "SHOOT" ? "SHOOTER" : "LET WALK");
  const quickRead = fieldRead(ageYears, result.confidence, leaseMinimum);
  const quickNote = (shootOrPass ? result.fieldCallNote : undefined) || quickRead.fieldCallNote;
  const pointsLine = pointsAdvisory({
    rule: minimumPoints,
    verdict: normalizeFieldCall(callWord) ?? quickRead.fieldCall,
    minimumAge: leaseMinimum,
    countedPoints: null,
    verdictNote: quickNote,
  });
  const cueLines = bulletsFrom(result.cueBullets, result.topCues ?? (result.explanation ? [result.explanation] : []));
  const describeSource = [
    result.explanation,
    ...(result.topCues ?? []),
    ...cueLines.map((cue) => cue.text),
  ].filter((line): line is string => typeof line === "string" && line.trim().length > 0).join("\n");
  const overlays = withDescribeCues(result.overlays ?? [], describeSource);

  const answerNote = {
    ageClass: ageClassLabel,
    call: result.fieldCall || (result.decision === "SHOOT" ? "SHOOTER" : "LET WALK"),
    minimum: leaseMinimum,
    region: activeHunt(useHunterProfile.getState()).label,
    time: readAt,
    receiptId: result.shotReceipt?.id,
    photoUri: imageUri,
  };

  const shareRead = () => {
    void shareResult(answerNote, "anyone").then((sent) => {
      if (sent) followUp.noteSavedOrShared("share");
    }).catch(() => undefined);
  };

  return (
    <View style={{ flex: 1, backgroundColor: "#2B3420" }}>
      <LinearGradient
        colors={["#2B3420", "#1a1f16"]}
        style={{ flex: 1, paddingTop: insets.top, paddingBottom: insets.bottom }}
      >
        <Pressable accessibilityLabel="Close" onPress={handleHome} hitSlop={8} style={[tapSquare, { marginLeft: 8 }]}>
          <Ionicons name="close" size={28} color="white" />
        </Pressable>

        <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingHorizontal: 24, paddingBottom: 16 }}>
          <ResultLead
            imageUri={imageUri}
            call={callWord}
            ageLabel={ageClassLabel}
            callColor={callWord === "SHOOTER" ? "#D4AF37" : "#F5F5DC"}
            overlays={overlays}
            cues={cueLines}
          />
          <BodyCueMethod
            findings={methodChipFindings(regionRows(overlays))}
            onPress={() => navigation.navigate("OfflineAgeGuide")}
          />
          {shootOrPass ? (
            <FieldCallCard
              ageYears={ageYears}
              confidence={result.confidence}
              minimum={leaseMinimum}
              fieldCall={normalizeFieldCall(result.fieldCall)}
              note={result.fieldCallNote}
              bodyOnlyAge={result.bodyOnlyAge}
              betterAngle={result.betterAngle}
              viewAngle={result.viewAngle}
              headPosition={result.headPosition}
              onRetake={handleNewCheck}
              onAddAngle={() => navigation.navigate("MultiPhoto", {
                uris: [imageUri],
                known: result.ageLabel ? [{
                  imageUri,
                  ageLabel: result.ageLabel,
                  callLabel: result.fieldCall || (result.decision === "SHOOT" ? "SHOOTER" : "LET WALK"),
                  read: {
                    ageLabel: result.ageLabel,
                    isRange: result.isRange === true,
                    low: result.ageYears ?? 0,
                    high: result.ageYears ?? 0,
                    cues: [],
                  },
                }] : [],
              })}
              freeRetake={freeRetake}
              ageLabel={result.ageLabel}
              isRange={result.isRange}
              reportedCues={cuesForLean({ cueBullets: result.cueBullets, topCues: result.topCues, overlays: result.overlays })}
              hideCall
              hideAge
            />
          ) : (
            <FieldCallCard
              ageYears={ageYears}
              confidence={result.confidence}
              minimum={leaseMinimum}
              viewAngle={result.viewAngle}
              headPosition={result.headPosition}
              onRetake={handleNewCheck}
              onAddAngle={() => navigation.navigate("MultiPhoto", {
                uris: [imageUri],
                known: result.ageLabel ? [{
                  imageUri,
                  ageLabel: result.ageLabel,
                  callLabel: result.fieldCall || (result.decision === "SHOOT" ? "SHOOTER" : "LET WALK"),
                  read: {
                    ageLabel: result.ageLabel,
                    isRange: result.isRange === true,
                    low: result.ageYears ?? 0,
                    high: result.ageYears ?? 0,
                    cues: [],
                  },
                }] : [],
              })}
              freeRetake={freeRetake}
              ageLabel={result.ageLabel}
              isRange={result.isRange}
              reportedCues={cuesForLean({ cueBullets: result.cueBullets, topCues: result.topCues, overlays: result.overlays })}
              hideCall
              hideAge
            />
          )}
          <ChallengeShare
            photoUri={imageUri}
            answer={answerNote}
            onShared={(kind) => followUp.noteSavedOrShared(kind)}
          />
          <FreeScansLeft />
          <LowPackPrompt onOpen={() => navigation.navigate("TierPaywall", { reason: "low_pack", resultSummary: moment ?? undefined })} />
          <PointsRuleNote line={pointsLine} />
          {keyFeatureDisplay ? (
            <Text style={{ color: SECONDARY, fontSize: 13, marginBottom: 8 }}>{keyFeatureDisplay}</Text>
          ) : null}
          <Text style={{ color: SECONDARY, fontSize: 12, marginBottom: 8 }}>{result.disclaimer}</Text>

          <View style={{ flexDirection: "row", alignItems: "center", flexWrap: "wrap", minHeight: 44 }}>
            {result.canAnalyzeFurther ? (
              <Pressable onPress={handleFullAnalysis} style={{ minHeight: 44, justifyContent: "center", marginRight: 18 }}>
                <Text style={{ color: "#E5D4B8", fontSize: 15 }}>Get full age analysis</Text>
              </Pressable>
            ) : null}
            <Pressable onPress={shareRead} style={{ minHeight: 44, justifyContent: "center", marginRight: 18 }}>
              <Text style={{ color: "#F5F5DC", fontSize: 15, fontWeight: "700" }}>Share</Text>
            </Pressable>
            {pendingPaywall ? (
              <Pressable onPress={() => navigation.navigate("TierPaywall", { reason: "free_limit", placement: "quota", resultSummary: moment ?? undefined })} style={{ minHeight: 44, justifyContent: "center" }}>
                <Text style={{ color: SECONDARY, fontSize: 15 }}>See plans</Text>
              </Pressable>
            ) : null}
          </View>

          {recordsOn ? (
            <PreShotBar
              compact
              draft={{
                localId: result.shotReceipt?.id ?? `quick-${imageUri}`,
                mode: "quick",
                photoUris: [imageUri],
                receipt: result.shotReceipt ?? null,
                ageClass: result.shotReceipt?.summary.ageClass || ageClassLabel,
                ageRange: result.shotReceipt?.summary.ageRange || result.estimatedAgeClass,
                confidence: result.confidence,
                leaseMinimum,
                fieldCall: result.fieldCall || (result.decision === "SHOOT" ? "SHOOTER" : "LET WALK"),
                fieldCallNote: result.fieldCallNote || "",
                cues: result.cueBullets?.map((cue) => `${cue.area}: ${cue.text}`) ?? result.topCues ?? [],
                huntLabel: activeHunt(useHunterProfile.getState()).label,
                fastAge: result.fastAge,
                mainAge: result.mainAge,
                bodyOnlyAge: result.bodyOnlyAge,
              } satisfies ShotDraft}
              onNeedPlan={() => navigation.navigate("TierPaywall", { reason: "records" })}
              onKept={() => followUp.noteSavedOrShared("save")}
            />
          ) : null}
          <WrongCallCard
            scanId={result.shotReceipt?.id ?? `quick-${imageUri}`}
            fieldCall={result.fieldCall || (result.decision === "SHOOT" ? "SHOOTER" : "LET WALK")}
            photos={[imageUri]}
            snapshot={{
              fieldCall: result.fieldCall,
              ageYears: result.ageYears,
              fastAge: result.fastAge,
              mainAge: result.mainAge,
              bodyOnlyAge: result.bodyOnlyAge,
              leaseMinimum,
            }}
          />
          <RegionOptionalPrompt />
          <RegionHeadsUp />
          {leaseRules ? (
            <LeaseManagerButton
              ageClass={ageClassLabel}
              call={result.fieldCall || (result.decision === "SHOOT" ? "SHOOTER" : "LET WALK")}
              minimum={leaseMinimum}
              region={activeHunt(useHunterProfile.getState()).label}
              time={readAt}
              receiptId={result.shotReceipt?.id}
              photoUri={imageUri}
              onShared={() => followUp.noteSavedOrShared("share")}
            />
          ) : null}
          <HeardAboutCard
            placement="result"
            paywallUp={paywallUp}
            ratingRequestedHere={followUp.ratingRequested}
            ratingSettled={followUp.ratingSettled}
            resetKey={result.shotReceipt?.id ?? imageUri}
          />
        </ScrollView>

        <View style={{ flexDirection: "row", gap: 12, paddingHorizontal: 16, paddingTop: 8, paddingBottom: 8 }}>
          <Pressable
            onPress={handleNewCheck}
            style={{ flex: 1, minHeight: 56, borderRadius: 14, borderWidth: 1.5, borderColor: "#3A3832", alignItems: "center", justifyContent: "center" }}
          >
            <Text style={{ color: "#F5F5DC", fontSize: 17, fontWeight: "700" }}>Scan again</Text>
          </Pressable>
          <Pressable
            onPress={handleHome}
            style={{ flex: 1, minHeight: 56, borderRadius: 14, backgroundColor: "#D4AF37", alignItems: "center", justifyContent: "center" }}
          >
            <Text style={{ color: INK, fontSize: 17, fontWeight: "700" }}>Done</Text>
          </Pressable>
        </View>
      </LinearGradient>
    </View>
  );
};
