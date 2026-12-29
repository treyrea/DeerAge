/**
 * Age result for a blind. The verdict is the whole decision.
 * Why and More stay collapsed until he asks.
 */

import React, { useEffect, useState } from "react";
import { Modal, Pressable, ScrollView, StatusBar, Text, TextInput, View, useWindowDimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { useNavigation } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { keptFromResult } from "../lib/own-reads";
import { softPulse } from "../lib/haptics";
import { ResultLead } from "../components/ResultLead";
import { extraBodyNotes, methodChipFindings, regionRows, withDescribeCues } from "../utils/body-cues";
import { tapSquare } from "../theme/tap";
import { GoldLink, GoldOutlineButton, RetakeButton, TextLink } from "../components/ResultActions";
import { leanLine } from "../lib/lean-line";
import { peerInSession, rackCta, rackScoreSummary, suppressNextHistorySave, takeHistorySaveSuppression } from "../lib/photo-session";
import { prepareRackScore } from "../lib/score-this-rack";
import { beginScanFollowUp } from "../lib/scan-follow-up";
import { useDeerScoringStore } from "../state/deerScoringStore";
import type { ExplainableAgeEstimation } from "../types/deer-scoring";
import { useResultFollowUp } from "../hooks/useResultFollowUp";
import { useHeardAboutResultLeave } from "../hooks/useHeardAboutResultLeave";
import type { ReviewSubject } from "../lib/reviewPrompt";
import { PreShotBar } from "../components/PreShotBar";
import { WrongCallCard } from "../components/WrongCallCard";
import { FreeScansLeft } from "../components/FreeScansLeft";
import { LowPackPrompt } from "../components/LowPackPrompt";
import { useMomentPaywall } from "../hooks/useMomentPaywall";
import { paywallMoment } from "../lib/paywall-moment";
import { BEST_POSE_LABEL, hasPoseProblem, poseRead, showFreeRetake } from "../lib/pose-why";
import { hidesRackInches } from "../lib/angle-quality";
import { BodyCueMethod } from "../components/BodyCueMethod";
import { LeaseManagerButton, type LeaseNote } from "../components/LeaseManagerButton";
import { ChallengeShare } from "../components/ChallengeShare";
import { activeHunt, huntConfirmedToday, useHunterProfile } from "../state/hunterProfile";
import { RealAgeRow } from "../components/RealAgeRow";
import { optionalStandLocation } from "../state/shotRecordStore";
import { useRemoteConfig } from "../state/remoteConfig";
import { showPreShotRecord } from "../lib/lease-rules";
import { useSubscriptionStore } from "../state/subscriptionStore";
import { shownAge } from "../utils/age-class";
import { OwnReadsList } from "../components/OwnReadsList";
import { PhotoStrip, photoLetter } from "../components/PhotoStrip";
import { SaveBuckView } from "../components/SaveBuckView";
import { agedHero, type StoredRead } from "../lib/hit-list";
import type { MethodChipId } from "../utils/body-cues";
import { useHitList } from "../state/hitListStore";
import { PhotoViewer } from "../components/PhotoViewer";
import { ErrorModal } from "../components/ErrorModal";
import {
  BLIND,
  FIELD_READ_NOTE,
  SET_MINIMUM_PROMPT,
  bodyRead,
  formatMinimum,
  minimumIsSet,
  verdictColor,
  verdictKind,
  verdictWord,
} from "../utils/blind-verdict";
import { RecoveryScreen } from "../components/RecoveryScreen";
import { PointsRuleNote } from "../components/PointsRuleNote";
import { pointsAdvisory } from "../lib/points-rule";
import { EmailBuckReport } from "../components/EmailBuckReport";
import { rackScoreHeadline } from "../lib/score-estimate";

type NavigationProp = NativeStackNavigationProp<any>;

export const AgeResultScreen = () => {
  const navigation = useNavigation<NavigationProp>();
  const insets = useSafeAreaInsets();
  const { height: windowHeight } = useWindowDimensions();

  const currentResult = useDeerScoringStore((s) => s.currentResult);
  const clearCurrentResult = useDeerScoringStore((s) => s.clearCurrentResult);
  const saveToHistory = useDeerScoringStore((s) => s.saveToHistory);
  const updateHistory = useDeerScoringStore((s) => s.updateHistory);
  const setAnalysisMode = useDeerScoringStore((s) => s.setAnalysisMode);
  const minimumPoints = useDeerScoringStore((s) => s.propertyRules.minimumPoints);
  const [hasSaved, setHasSaved] = useState(false);
  const [photoOpen, setPhotoOpen] = useState(false);
  const [showSave, setShowSave] = useState(false);
  const [pickedPhoto, setPickedPhoto] = useState<number | null>(null);
  const bucks = useHitList((s) => s.bucks);
  const createBuck = useHitList((s) => s.createBuck);
  const saveToBuck = useHitList((s) => s.saveToBuck);
  const [showWhy, setShowWhy] = useState(false);
  const [showModelCard, setShowModelCard] = useState(false);
  const [showNotesModal, setShowNotesModal] = useState(false);
  const [showSuccessModal, setShowSuccessModal] = useState(false);
  const [manualNotes, setManualNotes] = useState("");
  const [gpsLocation, setGpsLocation] = useState<{ latitude: number; longitude: number } | null>(null);
  const explainable = currentResult?.explainableAge;
  const ageClassLabel = shownAge(explainable?.ageLabel, explainable?.estimatedAge ?? explainable?.estimatedAgeYears);
  const shootOrPass = useRemoteConfig((s) => s.flags.shootOrPass);
  const recordFlag = useRemoteConfig((s) => s.flags.preShotRecord);
  const copy = useRemoteConfig((s) => s.copy);
  const leaseRules = useHunterProfile((s) => s.leaseRules);
  const pendingPaywall = useSubscriptionStore((s) => s.pendingPaywall);
  const entitled = useSubscriptionStore((s) => s.entitled);
  const scanCredits = useSubscriptionStore((s) => s.scanCredits);
  const freeRetake = showFreeRetake({ entitled, scanCredits });
  const recordsOn = showPreShotRecord(leaseRules, recordFlag);
  const moment = explainable
    ? paywallMoment({
      imageUri: currentResult?.capturedFrames?.[0]?.imageUri,
      ageLabel: ageClassLabel,
      call: explainable.fieldCall || "",
      confidence: explainable.overallConfidence,
    })
    : null;
  const momentPaywall = useMomentPaywall(moment);
  const paywallUp = pendingPaywall || momentPaywall.covering;
  const reviewSubject: ReviewSubject | null = explainable ? {
    moment: "scan",
    resultId: currentResult?.analysisId ?? null,
    fieldCall: explainable.fieldCall,
    confidence: explainable.overallConfidence,
    imageQuality: explainable.imageQuality,
    isRange: explainable.isRange,
    outcome: paywallUp ? "paywall" : explainable.betterAngle || null,
  } : null;
  const followUp = useResultFollowUp(Boolean(explainable) && !paywallUp, reviewSubject);
  useHeardAboutResultLeave(Boolean(explainable));

  useEffect(() => {
    if (takeHistorySaveSuppression()) {
      setHasSaved(true);
      return;
    }
    if (currentResult && !hasSaved) {
      const timer = setTimeout(async () => {
        try {
          const location = await optionalStandLocation();
          if (location) {
            setGpsLocation(location);
            await saveToHistory({ ...currentResult, gpsLocation: location });
          } else {
            await saveToHistory(currentResult);
          }
        } catch {
          await saveToHistory(currentResult);
        }
        setHasSaved(true);
      }, 0);
      return () => clearTimeout(timer);
    }
  }, [currentResult, hasSaved, saveToHistory]);

  const showable = Boolean(currentResult?.explainableAge);
  // Leave only while this screen is on top. A retake clears the result and
  // opens Processing. Replacing the route from a covered screen sends that
  // Processing screen home. A result with no age is the same blank screen:
  // returning null paints nothing, and Android shows the white window.
  useEffect(() => {
    if (showable || !navigation.isFocused()) return;
    navigation.replace("HomeMain");
  }, [showable, navigation]);

  useEffect(() => {
    if (!currentResult?.analysisId) return;
    softPulse();
  }, [currentResult?.analysisId]);

  if (!currentResult?.explainableAge) {
    return <RecoveryScreen onHome={() => navigation.navigate("HomeMain")} />;
  }

  const explainableAge = currentResult.explainableAge;
  const frames = currentResult.capturedFrames ?? [];
  const ownReads = currentResult.ownReads ?? [];
  const listed = ownReads.length > 1;
  const imageUri = frames[0]?.imageUri;
  const rackAction = rackCta({
    imageUri,
    antlers: explainableAge.antlers,
    stop: explainableAge.stop,
    score: currentResult.score,
  });
  const scoreSummary = hidesRackInches(currentResult.angleQuality)
    ? (currentResult.score ? "View rack result" : null)
    : rackScoreSummary(currentResult.score, currentResult.scoreRange);
  const read = bodyRead({
    lookFor: explainableAge.lookFor,
    hunterCue: explainableAge.hunterCue,
    reasons: explainableAge.reasons,
    cueBullets: explainableAge.cueBullets,
    detectedCues: explainableAge.detectedCues,
  });
  const kind = verdictKind({
    fieldCall: explainableAge.fieldCall,
    meetsMinimum: explainableAge.meetsMinimumAge,
    imageQuality: explainableAge.imageQuality,
    minimum: explainableAge.minimumAgeThreshold,
    shootOrPass,
  });
  const word = verdictWord(kind, {
    take: copy?.verdictTake,
    walk: copy?.verdictWalk,
    look: copy?.verdictLook,
  });
  const heroCall = shootOrPass === false ? "" : (explainableAge.fieldCall || word || "").trim();
  const photoTip = explainableAge.photoTips?.find((tip) => tip.trim())?.trim()
    || explainableAge.betterAngle?.trim()
    || "";
  const surface = (kind === "look" ? photoTip || read.lookFor : read.lookFor).trim();
  const clues = read.clues.filter((line) => line.trim().toLowerCase() !== surface.toLowerCase());
  const describeSource = [
    explainableAge.lookFor,
    explainableAge.hunterCue,
    ...(explainableAge.reasons ?? []),
    ...(explainableAge.cueBullets ?? []).map((bullet) => bullet.text),
  ].filter((line): line is string => typeof line === "string" && line.trim().length > 0).join("\n");
  const overlays = withDescribeCues(explainableAge.bodyFeatureOverlays ?? [], describeSource);
  const bodyNotes = extraBodyNotes(clues, overlays);
  const moreRows = regionRows(overlays).slice(3);
  const hasMinimum = minimumIsSet(explainableAge.minimumAgeThreshold);
  const leanText = leanLine(surface);
  const poorAngle = hasPoseProblem({ viewAngle: explainableAge.viewAngle, headPosition: explainableAge.headPosition });
  const pose = poseRead({
    viewAngle: explainableAge.viewAngle,
    headPosition: explainableAge.headPosition,
    confidence: explainableAge.overallConfidence,
    ageLabel: explainableAge.ageLabel,
    isRange: explainableAge.isRange,
  });
  // Keeps the verdict, the lean line, the Why row and the slot above the pinned buttons.
  const photoCap = Math.max(220, Math.min(320, windowHeight - 560));
  const note = copy?.verdictNote?.trim() || FIELD_READ_NOTE;
  const minimumPrompt = copy?.setMinimumPrompt?.trim() || SET_MINIMUM_PROMPT;
  const pointsLine = pointsAdvisory({
    rule: minimumPoints,
    verdict: kind === "take" ? "SHOOTER" : null,
    minimumAge: explainableAge.minimumAgeThreshold ?? 0,
    countedPoints: null,
    ageAlreadyShown: true,
  });
  const hunt = activeHunt(useHunterProfile.getState());

  const leave = (next: "home" | "scan") => {
    softPulse();
    setHasSaved(false);
    if (next === "scan") {
      setAnalysisMode("age");
      if (huntConfirmedToday(useHunterProfile.getState())) navigation.navigate("Camera");
      else navigation.navigate("ModeSelect", { mode: "age" });
    } else {
      navigation.navigate("HomeMain");
    }
    clearCurrentResult();
  };

  const readNote: LeaseNote = {
    ageClass: ageClassLabel,
    call: explainableAge.fieldCall || explainableAge.shooterPassLabel,
    minimum: explainableAge.minimumAgeThreshold,
    region: hunt.label,
    time: new Date(currentResult.timestamp).toLocaleString(),
    receiptId: currentResult.shotReceipt?.id,
    photoUri: imageUri,
  };

  const openSettings = () => {
    const parent = navigation.getParent();
    if (parent) parent.navigate("Settings");
    else navigation.navigate("Settings");
  };

  const openScore = () => {
    const peer = peerInSession("age", frames.map((frame) => frame.imageUri));
    if (!peer) return;
    softPulse();
    suppressNextHistorySave();
    setAnalysisMode("score");
    useDeerScoringStore.setState({ currentResult: peer });
    navigation.navigate("Results");
  };

  const runRack = async () => {
    followUp.markRescan();
    beginScanFollowUp(explainableAge.scanJobId);
    const start = await prepareRackScore(frames);
    if (!start) return;
    const processPromise = start();
    navigation.navigate("Processing");
    try {
      await processPromise;
    } catch {
      // The processing screen shows the failure.
    }
  };

  const saveNotes = () => {
    updateHistory({
      ...currentResult,
      manualNotes,
      gpsLocation: gpsLocation || undefined,
    });
    setShowNotesModal(false);
    setShowSuccessModal(true);
  };

  const sighting = () => ({
    uris: frames.map((frame) => frame.imageUri).filter(Boolean),
    seenAt: Date.now(),
    read: readOf(explainableAge),
  });

  const keepOnBuck = async (id: string) => {
    if (listed) {
      for (const item of ownReads) {
        const ok = await saveToBuck(id, { uris: [item.imageUri], seenAt: Date.now(), read: item.read });
        if (!ok) return;
      }
      softPulse();
      setShowSave(false);
      return;
    }
    const ok = await saveToBuck(id, sighting());
    if (!ok) return;
    softPulse();
    setShowSave(false);
  };

  const keepOnNewBuck = async (name: string) => {
    if (listed) {
      const [first, ...rest] = ownReads;
      if (!first) return;
      const id = await createBuck(name, { uris: [first.imageUri], seenAt: Date.now(), read: first.read });
      if (!id) return;
      for (const item of rest) {
        const ok = await saveToBuck(id, { uris: [item.imageUri], seenAt: Date.now(), read: item.read });
        if (!ok) return;
      }
      softPulse();
      setShowSave(false);
      return;
    }
    const id = await createBuck(name, sighting());
    if (!id) return;
    softPulse();
    setShowSave(false);
  };

  const sources = explainableAge.cueSources ?? [];
  const cueKey = (id: string): MethodChipId | null => {
    const name = id.toLowerCase();
    if (name.includes("neck")) return "neck";
    if (name.includes("chest")) return "chest";
    if (name.includes("belly") || name.includes("waist") || name.includes("flank")) return "belly";
    if (name.includes("leg")) return "legs";
    return null;
  };
  const photoLetters = sources.reduce<Partial<Record<MethodChipId, string>>>((acc, source) => {
    const parsed = Number(source.photoId);
    const key = source.cue === "neck" || source.cue === "chest" || source.cue === "belly" || source.cue === "legs" ? source.cue : null;
    if (key && source.visible !== false && Number.isFinite(parsed)) acc[key] = photoLetter(parsed);
    return acc;
  }, {});
  const cueCounts = new Map<number, number>();
  for (const letter of Object.values(photoLetters)) {
    const index = letter.charCodeAt(0) - 65;
    if (index >= 0) cueCounts.set(index, (cueCounts.get(index) ?? 0) + 1);
  }
  let bestPhoto = 0;
  let mostCues = -1;
  for (const [index, count] of cueCounts) {
    if (count > mostCues) {
      mostCues = count;
      bestPhoto = index;
    }
  }
  const selectedPhoto = pickedPhoto ?? bestPhoto;
  const selectedLetter = photoLetter(selectedPhoto);
  const heroUri = frames[selectedPhoto]?.imageUri ?? imageUri;
  const heroOverlays = sources.length === 0
    ? overlays
    : overlays.filter((row) => {
      const key = cueKey(row.featureId || row.name || "");
      if (!key) return false;
      return photoLetters[key] === selectedLetter;
    });
  const chipRows = sources.length > 0
    ? sources.map((source) => {
      const cue = explainableAge.detectedCues.find((item) => (item.featureId || item.name) === source.cue);
      return {
        featureId: source.cue,
        cue: source.visible ? (cue?.detectedPattern || cue?.explanation || "") : "Not visible",
        visible: source.visible,
      };
    })
    : regionRows(overlays);

  return (
    <View style={{ flex: 1, backgroundColor: BLIND.bg, paddingTop: insets.top }}>
      <StatusBar barStyle="light-content" />
      <View style={{ paddingHorizontal: 8 }}>
        <Pressable
          testID="age-close"
          accessibilityLabel="Close"
          onPress={() => leave("home")}
          hitSlop={8}
          style={tapSquare}
        >
          <Ionicons name="close" size={26} color={BLIND.muted} />
        </Pressable>
      </View>

      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 24 }}
      >
        {listed ? (
          <>
            <OwnReadsList
              reads={ownReads.map((item) => ({
                imageUri: item.imageUri,
                ageLabel: item.ageLabel,
                callLabel: item.callLabel,
                dateLabel: "Today",
              }))}
            />
            <Text style={{ color: BLIND.muted, fontSize: 13, fontWeight: "700", marginTop: 8 }}>Each photo keeps its own read.</Text>
          </>
        ) : heroUri ? (
          <ResultLead
            imageUri={heroUri}
            call={heroCall || undefined}
            ageLabel={ageClassLabel}
            callTestID="age-verdict"
            callColor={verdictColor(kind)}
            overlays={heroOverlays}
            photoCap={photoCap}
            onPressPhoto={() => {
              softPulse();
              setPhotoOpen(true);
            }}
          />
        ) : heroCall ? (
          <Text
            testID="age-verdict"
            adjustsFontSizeToFit
            minimumFontScale={0.65}
            numberOfLines={1}
            style={{ color: verdictColor(kind), fontSize: 42, fontWeight: "800", letterSpacing: 0.3, textAlign: "center" }}
          >
            {heroCall}
          </Text>
        ) : null}
        {listed || frames.length < 2 ? null : (
          <PhotoStrip
            photos={frames.map((frame, index) => ({ uri: frame.imageUri, letter: photoLetter(index) }))}
            selected={selectedLetter}
            onSelect={(letter) => setPickedPhoto(letter.charCodeAt(0) - 65)}
            ink={BLIND.ink}
          />
        )}

        {imageUri ? null : (
          <View>
            <Text style={{ color: BLIND.ink, fontSize: 28, fontWeight: "800" }}>{ageClassLabel}</Text>
            <Text style={{ color: BLIND.muted, fontSize: 13 }}>Age</Text>
          </View>
        )}
        {leanText ? (
          <Text
            testID="age-lean-line"
            numberOfLines={2}
            style={{ color: BLIND.ink, fontSize: 17, lineHeight: 23, marginTop: 4, paddingHorizontal: 16 }}
          >
            {leanText}
          </Text>
        ) : null}
        <FreeScansLeft />
        <LowPackPrompt onOpen={() => navigation.navigate("TierPaywall", { reason: "low_pack", resultSummary: moment ?? undefined })} />
        <EmailBuckReport
          resultId={currentResult.analysisId}
          ageRange={ageClassLabel}
          scoreRange={
            hidesRackInches(currentResult.angleQuality)
              ? undefined
              : rackScoreHeadline({ scoreRange: currentResult.scoreRange, fallbackInches: null }).text || undefined
          }
          traits={[
            surface,
            ...moreRows.map((row) => `${row.name}${row.cue && row.cue.toLowerCase() !== row.name.toLowerCase() ? ` · ${row.cue}` : ""}`),
            ...bodyNotes,
          ].filter((line) => line.trim()).slice(0, 8)}
          dateLabel={new Date(currentResult.timestamp).toLocaleDateString()}
          region={hunt.label === "home" ? "" : hunt.label}
          photoUri={imageUri}
          ink={BLIND.ink}
          muted={BLIND.muted}
          card="#2A2822"
          field="#3A3832"
        />

        <Pressable
          testID="age-why"
          accessibilityRole="button"
          accessibilityState={{ expanded: showWhy }}
          onPress={() => setShowWhy((open) => !open)}
          style={{ minHeight: 52, marginTop: 12, flexDirection: "row", alignItems: "center", justifyContent: "space-between", borderTopWidth: 1, borderTopColor: BLIND.line, borderBottomWidth: showWhy ? 0 : 1, borderBottomColor: BLIND.line }}
        >
          <Text style={{ color: BLIND.ink, fontSize: 17, fontWeight: "700" }}>Why this age</Text>
          <Ionicons name={showWhy ? "chevron-up" : "chevron-down"} size={22} color={BLIND.muted} />
        </Pressable>
        {showWhy ? (
          <View testID="age-why-body" style={{ paddingBottom: 12, borderBottomWidth: 1, borderBottomColor: BLIND.line }}>
            {listed ? null : <BodyCueMethod
              ink={BLIND.ink}
              findings={methodChipFindings(chipRows)}
              photoLetters={photoLetters}
              onPress={() => navigation.navigate("OfflineAgeGuide")}
            />}
            {surface && !/^lean(?:s|ing)?\s+(?:toward|towards|to)\s+\d/i.test(surface) ? (
              <Text testID="age-look-for" style={{ color: BLIND.ink, fontSize: 16, lineHeight: 23, marginTop: 12 }}>
                {surface}
              </Text>
            ) : null}
            {moreRows.map((row) => (
              <Text key={row.featureId} style={{ color: BLIND.ink, fontSize: 16, lineHeight: 23, marginTop: 12 }}>
                {`${row.number}. ${row.name}${row.cue && row.cue.toLowerCase() !== row.name.toLowerCase() ? ` · ${row.cue}` : ""}`}
              </Text>
            ))}
            {bodyNotes.map((line) => (
              <Text key={line} style={{ color: BLIND.ink, fontSize: 16, lineHeight: 23, marginTop: 12 }}>{line}</Text>
            ))}
            {!surface && bodyNotes.length === 0 && moreRows.length === 0 ? (
              <Text style={{ color: BLIND.muted, fontSize: 16, lineHeight: 23, marginTop: 12 }}>
                No other body note on this photo.
              </Text>
            ) : null}

            {hasMinimum && !explainableAge.fieldCallNote?.trim() ? (
              <View style={{ flexDirection: "row", alignItems: "center", flexWrap: "wrap", marginTop: 14, gap: 10 }}>
                <View style={{ borderRadius: 15, paddingHorizontal: 12, paddingVertical: 5, backgroundColor: "#2A2418" }}>
                  <Text style={{ color: BLIND.walk, fontSize: 15, fontWeight: "800" }}>
                    {`Minimum ${formatMinimum(explainableAge.minimumAgeThreshold)}`}
                  </Text>
                </View>
              </View>
            ) : !hasMinimum ? (
              <Pressable testID="age-set-minimum" onPress={openSettings} style={{ marginTop: 10, minHeight: 44, justifyContent: "center" }}>
                <Text style={{ color: BLIND.walk, fontSize: 16, lineHeight: 22 }}>{minimumPrompt}</Text>
              </Pressable>
            ) : null}
            {hasMinimum && explainableAge.fieldCallNote?.trim() ? (
              <Text style={{ color: BLIND.ink, fontSize: 16, lineHeight: 23, marginTop: 8 }}>{explainableAge.fieldCallNote.trim()}</Text>
            ) : null}
            <PointsRuleNote line={pointsLine} color={BLIND.ink} />

            {pose ? (
              <View testID="age-low-confidence" style={{ marginTop: 14 }}>
                <Text style={{ color: BLIND.muted, fontSize: 13, fontWeight: "700", marginBottom: 6 }}>Photo angle</Text>
                {[...pose.marks, ...(pose.confidence ? [pose.confidence] : [])].map((mark) => (
                  <View key={mark.id} style={{ flexDirection: "row", marginTop: 4 }}>
                    <Text style={{ color: BLIND.muted, fontSize: 15, lineHeight: 21, fontWeight: "700", width: 96 }}>
                      {mark.id === "confidence" ? "Confidence" : mark.id === "range" ? "Range" : "This photo"}
                    </Text>
                    <Text style={{ color: BLIND.ink, fontSize: 16, lineHeight: 21, flex: 1 }}>{mark.label}</Text>
                  </View>
                ))}
                <View style={{ flexDirection: "row", marginTop: 4 }}>
                  <Text style={{ color: BLIND.muted, fontSize: 15, lineHeight: 21, fontWeight: "700", width: 96 }}>Best angle</Text>
                  <Text style={{ color: BLIND.ink, fontSize: 16, lineHeight: 21, flex: 1 }}>{BEST_POSE_LABEL.replace(/^Best:\s*/i, "").replace(/^./, (c) => c.toUpperCase())}</Text>
                </View>
              </View>
            ) : null}

            {recordsOn ? (
              <PreShotBar
                compact
                draft={{
                  localId: currentResult.analysisId,
                  mode: "age",
                  photoUris: frames.map((frame) => frame.imageUri),
                  receipt: currentResult.shotReceipt ?? null,
                  ageClass: currentResult.shotReceipt?.summary.ageClass || ageClassLabel,
                  ageRange: currentResult.shotReceipt?.summary.ageRange || explainableAge.estimatedAge,
                  confidence: explainableAge.overallConfidence,
                  leaseMinimum: explainableAge.minimumAgeThreshold,
                  fieldCall: explainableAge.fieldCall || "",
                  fieldCallNote: explainableAge.fieldCallNote || "",
                  cues: clues,
                  huntLabel: hunt.label,
                  fastAge: explainableAge.fastAge,
                  mainAge: explainableAge.mainAge,
                  bodyOnlyAge: explainableAge.bodyOnlyAge,
                }}
                onNeedPlan={() => navigation.navigate("TierPaywall", { reason: "records" })}
                onKept={() => followUp.noteSavedOrShared("save")}
              />
            ) : null}

            <View style={{ marginTop: 14, flexDirection: "row", flexWrap: "wrap", columnGap: 20 }}>
              <TextLink testID="age-add-notes" label={manualNotes ? "Notes" : "Add notes"} onPress={() => setShowNotesModal(true)} />
              <TextLink testID="age-how-this-works" label="How this works" onPress={() => setShowModelCard(true)} />
              {pose && frames.length < 3 && imageUri ? (
                <TextLink
                  testID="pose-add-angle"
                  label="Add another angle"
                  onPress={() => navigation.navigate("MultiPhoto", {
                    uris: [...new Set([...ownReads.map((item) => item.imageUri), ...frames.map((frame) => frame.imageUri)].filter(Boolean))].slice(0, 3),
                    known: keptFromResult(currentResult),
                  })}
                />
              ) : null}
            </View>
            {leaseRules ? (
              <View style={{ marginTop: 4 }}>
                <LeaseManagerButton {...readNote} onShared={() => followUp.noteSavedOrShared("share")} />
              </View>
            ) : null}
            <RealAgeRow jobId={explainableAge.scanJobId} color={BLIND.ink} />
            <View style={{ marginTop: 4 }}>
              <WrongCallCard
                scanId={currentResult.analysisId}
                fieldCall={explainableAge.fieldCall || ""}
                minimum={explainableAge.minimumAgeThreshold}
                photos={frames.map((frame) => frame.imageUri)}
                snapshot={{
                  fieldCall: explainableAge.fieldCall,
                  ageYears: explainableAge.estimatedAgeYears,
                  fastAge: explainableAge.fastAge,
                  mainAge: explainableAge.mainAge,
                  bodyOnlyAge: explainableAge.bodyOnlyAge,
                  leaseMinimum: explainableAge.minimumAgeThreshold,
                }}
              />
            </View>
            <Text style={{ color: BLIND.muted, fontSize: 13, lineHeight: 18, marginTop: 12 }}>{note}</Text>
          </View>
        ) : null}

        {poorAngle ? (
          <>
            <RetakeButton free={freeRetake} onPress={() => leave("scan")} />
            {rackAction === "offer-score" ? (
              <GoldLink testID="age-score-rack" label="Score this rack" onPress={() => { void runRack(); }} />
            ) : null}
            {rackAction === "show-score" && scoreSummary ? (
              <GoldLink testID="age-view-score" label={scoreSummary} onPress={openScore} />
            ) : null}
          </>
        ) : (
          <>
            {rackAction === "offer-score" ? (
              <GoldOutlineButton testID="age-score-rack" label="Score this rack" onPress={() => { void runRack(); }} />
            ) : null}
            {rackAction === "show-score" && scoreSummary ? (
              <GoldOutlineButton testID="age-view-score" label={scoreSummary} onPress={openScore} />
            ) : null}
          </>
        )}
        {pendingPaywall ? (
          <Pressable
            onPress={() => navigation.navigate("TierPaywall", { reason: "free_limit", placement: "quota", resultSummary: moment ?? undefined })}
            style={{ minHeight: 44, justifyContent: "center", marginTop: 8 }}
          >
            <Text style={{ color: BLIND.muted, fontSize: 15 }}>See plans</Text>
          </Pressable>
        ) : null}
      </ScrollView>

      <View style={{ paddingHorizontal: 16, paddingTop: 8, paddingBottom: insets.bottom + 12, backgroundColor: BLIND.bg }}>
        <View style={{ flexDirection: "row", gap: 12, marginBottom: 12 }}>
          <Pressable
            testID="save-to-buck"
            accessibilityRole="button"
            accessibilityLabel="Save to a buck"
            onPress={() => setShowSave(true)}
            style={{ flex: 1, minHeight: 52, borderRadius: 14, borderWidth: 1.5, borderColor: "#3A3832", alignItems: "center", justifyContent: "center" }}
          >
            <Text style={{ color: BLIND.button, fontSize: 17, fontWeight: "800" }}>Save to a buck</Text>
          </Pressable>
          <ChallengeShare
            compact
            photoUri={imageUri}
            answer={readNote}
            onShared={(kind) => followUp.noteSavedOrShared(kind)}
          />
        </View>
        <View style={{ flexDirection: "row", gap: 12 }}>
          <Pressable
            testID="age-scan-again"
            onPress={() => leave("scan")}
            style={{ flex: 1, minHeight: 60, borderRadius: 14, borderWidth: 1.5, borderColor: "#3A3832", backgroundColor: "#1C1B17", alignItems: "center", justifyContent: "center" }}
          >
            <Text style={{ color: BLIND.ink, fontSize: 18, fontWeight: "700" }}>Scan again</Text>
          </Pressable>
          <Pressable
            testID="age-done"
            onPress={() => leave("home")}
            style={{ flex: 1, minHeight: 60, borderRadius: 14, backgroundColor: BLIND.button, alignItems: "center", justifyContent: "center" }}
          >
            <Text style={{ color: BLIND.buttonInk, fontSize: 18, fontWeight: "700" }}>Done</Text>
          </Pressable>
        </View>
      </View>

      <Modal visible={showModelCard} transparent animationType="slide" onRequestClose={() => setShowModelCard(false)}>
        <View style={{ flex: 1, justifyContent: "flex-end", backgroundColor: "rgba(0,0,0,0.7)" }}>
          <View style={{ backgroundColor: "#1C1B17", borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 24, maxHeight: "80%" }}>
            <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 16 }}>
              <Text style={{ color: BLIND.ink, fontSize: 20, fontWeight: "700", flex: 1 }}>How this works</Text>
              <Pressable accessibilityLabel="Close" onPress={() => setShowModelCard(false)} hitSlop={8} style={tapSquare}>
                <Ionicons name="close" size={26} color={BLIND.muted} />
              </Pressable>
            </View>
            <ScrollView>
              <ModelBlock title="How it works" body="The read compares the buck's body in the photo with age cues hunters and biologists use: chest, neck, belly, and legs. It is a field read from that photo." />
              <ModelBlock title="What it is not" body="It is not a jawbone age, and it is not a finding about a lease rule or a fine. The harvest decision stays with the hunter." />
              <ModelBlock title="A better photo" body={"A side view, in daylight, with the whole body in the frame.\nBrush, darkness, and a head-down buck make the read weaker."} />
            </ScrollView>
            <Pressable onPress={() => setShowModelCard(false)} style={{ borderRadius: 14, minHeight: 52, alignItems: "center", justifyContent: "center", backgroundColor: "#2C2A24", marginTop: 12 }}>
              <Text style={{ color: BLIND.ink, fontWeight: "700" }}>Close</Text>
            </Pressable>
          </View>
        </View>
      </Modal>

      <Modal visible={showNotesModal} transparent animationType="slide" onRequestClose={() => setShowNotesModal(false)}>
        <View style={{ flex: 1, justifyContent: "flex-end", backgroundColor: "rgba(0,0,0,0.7)" }}>
          <View style={{ backgroundColor: "#1C1B17", borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 24 }}>
            <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 16 }}>
              <Text style={{ color: BLIND.ink, fontSize: 20, fontWeight: "700" }}>Notes</Text>
              <Pressable accessibilityLabel="Close" onPress={() => setShowNotesModal(false)} hitSlop={8} style={tapSquare}>
                <Ionicons name="close" size={26} color={BLIND.muted} />
              </Pressable>
            </View>
            <Text style={{ color: BLIND.muted, marginBottom: 8 }}>
              {gpsLocation ? `${gpsLocation.latitude.toFixed(5)}, ${gpsLocation.longitude.toFixed(5)}` : "No stand location on this read"}
            </Text>
            <TextInput
              value={manualNotes}
              onChangeText={setManualNotes}
              placeholder="Wind, distance, what he was doing"
              placeholderTextColor="#6F6A60"
              multiline
              style={{ backgroundColor: "#2C2A24", color: BLIND.ink, borderRadius: 12, padding: 14, minHeight: 100, textAlignVertical: "top" }}
            />
            <Pressable onPress={saveNotes} style={{ marginTop: 14, minHeight: 52, borderRadius: 14, backgroundColor: BLIND.button, alignItems: "center", justifyContent: "center" }}>
              <Text style={{ color: BLIND.buttonInk, fontWeight: "700" }}>Save notes</Text>
            </Pressable>
          </View>
        </View>
      </Modal>

      <ErrorModal
        visible={showSuccessModal}
        title="Notes saved"
        message="Your notes are on this analysis."
        type="success"
        onDismiss={() => setShowSuccessModal(false)}
        confirmText="OK"
      />
      {heroUri ? <PhotoViewer visible={photoOpen} imageUri={heroUri} onClose={() => setPhotoOpen(false)} /> : null}
      <Modal visible={showSave} animationType="slide" onRequestClose={() => setShowSave(false)}>
        <View style={{ flex: 1, backgroundColor: BLIND.bg, paddingTop: insets.top, paddingBottom: insets.bottom + 12, paddingHorizontal: 16 }}>
          <View style={{ flexDirection: "row", alignItems: "center", minHeight: 44, marginBottom: 8 }}>
            <Pressable accessibilityLabel="Close" onPress={() => setShowSave(false)} hitSlop={8} style={tapSquare}>
              <Ionicons name="chevron-back" size={26} color={BLIND.ink} />
            </Pressable>
            <Text style={{ color: BLIND.ink, fontSize: 20, fontWeight: "800", marginLeft: 4 }}>Save to a buck</Text>
          </View>
          <SaveBuckView
            photo={listed ? ownReads[0]?.imageUri ?? "" : imageUri ?? ""}
            ageLabel={listed ? ownReads[0]?.ageLabel ?? ageClassLabel : ageClassLabel}
            call={listed ? ownReads[0]?.callLabel || "BORDERLINE" : heroCall || "BORDERLINE"}
            note={listed ? "Each photo keeps its own age." : undefined}
            bucks={bucks.map((buck) => ({ id: buck.id, name: buck.name, photo: agedHero(buck) }))}
            onPick={(id) => { void keepOnBuck(id); }}
            onCreate={(name) => { void keepOnNewBuck(name); }}
          />
        </View>
      </Modal>
    </View>
  );
};

function readOf(explainable: ExplainableAgeEstimation): StoredRead {
  const label = explainable.ageLabel?.trim() || String(explainable.estimatedAgeYears);
  const pair = label.match(/(\d+(?:\.\d+)?)\s*[–-]\s*(\d+(?:\.\d+)?)/);
  const low = pair ? Number(pair[1]) : explainable.estimatedAgeYears;
  const high = pair ? Number(pair[2]) : low;
  return {
    ageLabel: label,
    isRange: Boolean(pair) || explainable.isRange === true,
    low,
    high,
    viewAngle: explainable.viewAngle,
    headPosition: explainable.headPosition,
    cues: explainable.detectedCues.map((cue) => ({
      name: cue.featureId || cue.name,
      featureId: cue.featureId || cue.name,
      text: cue.detectedPattern || cue.explanation,
      visible: cue.visible,
    })),
    hunterCue: explainable.hunterCue,
    reason: explainable.reasons?.[0],
  };
}

function ModelBlock({ title, body }: { title: string; body: string }) {
  return (
    <View style={{ marginBottom: 16 }}>
      <Text style={{ color: BLIND.walk, fontSize: 16, fontWeight: "700", marginBottom: 6 }}>{title}</Text>
      <Text style={{ color: BLIND.ink, fontSize: 15, lineHeight: 22 }}>{body}</Text>
    </View>
  );
}
