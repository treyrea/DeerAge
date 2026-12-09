/**
 * Web frames for the confidence screenshots.
 * Loaded only when EXPO_PUBLIC_CONFIDENCE_PREVIEW=1.
 * Uses the same components the age, paywall, and rack screens render.
 */

import React, { useEffect, useState } from "react";
import { Image, Pressable, ScrollView, Text, View } from "react-native";
import { SafeAreaProvider, useSafeAreaInsets } from "react-native-safe-area-context";
import { PaywallOffer } from "../components/PaywallOffer";
import { ResultLead } from "../components/ResultLead";
import { BodyCueMethod } from "../components/BodyCueMethod";
import { PoseWhy } from "../components/PoseWhy";
import { RangeLeanCoach } from "../components/RangeLeanCoach";
import type { ReportedCue } from "../lib/range-lean-cues";
import { hasPoseProblem, poseRead } from "../lib/pose-why";
import { normalizePreviewRead, previewAlbum, previewCoachOpen, previewPhoto, previewRead, previewReadUrl, type PreviewRead } from "./preview-input";
import { methodChipFindings, regionRows } from "../utils/body-cues";
import { RackSoftRow } from "../components/RackSoftRow";
import { ageCallBadge, keepScanningLabel, scanTimeline } from "../lib/first-result-paywall";
import { exactAgeCompareOn } from "../lib/exact-age-compare";
import { SEASON_PASS_DETAIL, paywallDisclosure } from "../lib/paywall-offer";
import { rackScoreHeadline, rackSoftRead } from "../lib/score-estimate";
import { ScoreEstimateNote } from "../components/ScoreEstimateNote";
import { useRemoteConfig } from "../state/remoteConfig";
import { liveConfig } from "./live-config";
import { BLIND } from "../utils/blind-verdict";
import { featureFrame } from "./FeatureFrames";
import { ResultsScorePreview } from "./ResultsScorePreview";
import type { BodyFeatureOverlay } from "../types/deer-scoring";

const BUCK = require("../../assets/sample-buck.jpg") as number;
const REMAINING_FREE = 2;

function part(featureId: string, name: string, x: number, y: number, finding?: string): BodyFeatureOverlay {
  return {
    featureId,
    name,
    boundingBox: { x: x - 8, y: y - 8, width: 16, height: 16 },
    label: finding ? `${name}: ${finding}` : name,
    confidence: 70,
    anchor: { x, y },
    ...(finding ? { shortCue: finding } : {}),
  };
}

/** Percents of sample-buck.jpg. anchor-set-d: spaced neck, chest, belly, front leg. */
const SAMPLE_OVERLAYS: BodyFeatureOverlay[] = [
  part("neck", "Neck", 58, 44, "thick"),
  part("chest", "Chest", 70, 52, "deep"),
  part("belly", "Belly", 76, 66),
  part("legs", "Legs", 62, 80, "long"),
];

const PART_NAME: Record<string, string> = { neck: "Neck", chest: "Chest", belly: "Belly", legs: "Legs" };
const PART_ANCHOR: Record<string, { x: number; y: number }> = {
  neck: { x: 58, y: 44 },
  chest: { x: 70, y: 52 },
  belly: { x: 76, y: 66 },
  legs: { x: 62, y: 80 },
};

function cueWords(_partId: string, finding?: string): string | undefined {
  if (!finding?.trim()) return undefined;
  return finding.replace(/^the\s+[\w\s]{0,48}?\b(is|appears|looks)\s+/i, "").replace(/^the\s+/i, "");
}

function overlaysFor(read: PreviewRead | null): BodyFeatureOverlay[] {
  if (!read?.findings?.length) return SAMPLE_OVERLAYS;
  return read.findings.filter((finding) => finding.visible !== false).map((finding) => {
    const id = finding.part.trim().toLowerCase();
    const spot = PART_ANCHOR[id] ?? { x: 50, y: 50 };
    return part(id, PART_NAME[id] ?? finding.part, finding.x ?? spot.x, finding.y ?? spot.y, cueWords(id, finding.text));
  });
}

function cuesFor(read: PreviewRead | null): ReportedCue[] {
  if (read?.cues?.length) return read.cues;
  return (read?.findings ?? []).map((finding) => ({
    name: finding.part,
    featureId: finding.part,
    text: finding.text,
    visible: finding.visible,
  }));
}

function buckUri(): string {
  const asset = BUCK as unknown;
  if (typeof asset === "string") return asset;
  if (asset && typeof asset === "object" && "uri" in asset && typeof (asset as { uri?: unknown }).uri === "string") {
    return (asset as { uri: string }).uri;
  }
  const resolve = (Image as unknown as { resolveAssetSource?: (source: number) => { uri?: string } | undefined }).resolveAssetSource;
  const resolved = typeof resolve === "function" ? resolve(BUCK) : undefined;
  return resolved?.uri ?? "";
}

function frameName(): string {
  if (typeof window === "undefined") return "result";
  return new URLSearchParams(window.location.search).get("frame") || "result";
}

const PHONE = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 47, left: 0, right: 0, bottom: 34 },
};

function ResultFrame({ variant, read, photo }: { variant: "exact" | "range" | "range-angle"; read: PreviewRead | null; photo: string }) {
  const insets = useSafeAreaInsets();
  const ageLabel = read?.age?.trim() || (variant === "exact" ? "3.5" : "3.5–4.5");
  const range = read ? (typeof read.isRange === "boolean" ? read.isRange : /[–-]/.test(ageLabel)) : variant !== "exact";
  const viewAngle = read ? (read.pose?.viewAngle ?? "BROADSIDE") : "BROADSIDE";
  const headPosition = read ? (read.pose?.headPosition ?? "UP") : variant === "range" ? "UP" : "DOWN_FEEDING";
  const sure = read ? (typeof read.sure === "number" ? read.sure : null) : 58;
  const weak = Boolean(poseRead({ viewAngle, headPosition, confidence: sure, ageLabel, isRange: range }));
  const overlays = overlaysFor(read);
  const call = read?.call?.trim() || "SHOOTER";
  return (
    <View testID="confidence-preview-ready" style={{ flex: 1, backgroundColor: BLIND.bg, paddingTop: insets.top }}>
      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 8 }}>
        <ResultLead
          imageUri={photo}
          call={call}
          ageLabel={ageLabel}
          callColor={call === "LET WALK" ? BLIND.walk : call === "BORDERLINE" ? BLIND.ink : BLIND.take}
          overlays={overlays}
          photoWidth={read?.photoSize?.width}
          photoHeight={read?.photoSize?.height}
          photoCap={weak ? 220 : range ? 120 : 460}
        />
        <BodyCueMethod
          ink={BLIND.ink}
          findings={methodChipFindings(read?.findings?.length
            ? read.findings.map((finding) => ({
              featureId: finding.part,
              name: PART_NAME[finding.part] ?? finding.part,
              cue: finding.text,
              visible: finding.visible,
            }))
            : regionRows(overlays))}
          onPress={() => undefined}
        />
        <RangeLeanCoach
          ageLabel={ageLabel}
          isRange={range}
          cues={cuesFor(read)}
          viewAngle={viewAngle}
          headPosition={headPosition}
          ink={BLIND.ink}
          muted={BLIND.muted}
          line={BLIND.line}
          tight={previewCoachOpen() ? false : hasPoseProblem({ viewAngle, headPosition })}
        />
        {weak ? (
          <PoseWhy
            viewAngle={viewAngle}
            headPosition={headPosition}
            confidence={sure}
            ageLabel={ageLabel}
            isRange={range}
            freeRetake={read?.freeRetake !== false}
            onRetake={() => undefined}
            ink={BLIND.ink}
            accent={BLIND.walk}
          />
        ) : null}
      </ScrollView>
      <View style={{ paddingHorizontal: 16, paddingTop: 8, paddingBottom: insets.bottom + 12, backgroundColor: BLIND.bg }}>
        <View style={{ flexDirection: "row", gap: 12 }}>
          <Pressable style={{ flex: 1, minHeight: 60, borderRadius: 14, borderWidth: 1.5, borderColor: "#3A3832", backgroundColor: "#1C1B17", alignItems: "center", justifyContent: "center" }}>
            <Text style={{ color: BLIND.ink, fontSize: 18, fontWeight: "700" }}>Scan again</Text>
          </Pressable>
          <Pressable style={{ flex: 1, minHeight: 60, borderRadius: 14, backgroundColor: BLIND.button, alignItems: "center", justifyContent: "center" }}>
            <Text style={{ color: BLIND.buttonInk, fontSize: 18, fontWeight: "700" }}>Done</Text>
          </Pressable>
        </View>
      </View>
    </View>
  );
}

function RackFrame({ read, photo }: { read: PreviewRead | null; photo: string }) {
  const insets = useSafeAreaInsets();
  const rack = read?.rack;
  const min = rack?.min;
  const max = rack?.max;
  const headline = rackScoreHeadline({
    scoreRange: typeof min === "number" && typeof max === "number" ? { low: min, high: max } : null,
    fallbackInches: rack?.score ?? (typeof min === "number" && typeof max === "number" ? (min + max) / 2 : 142.5),
  });
  const soft = rack?.quality === "fair" || rack?.quality === "poor" || !read
    ? rackSoftRead({
      measurementQuality: rack?.quality === "poor" ? "poor" : "fair",
      angleQuality: rack?.angle ?? "angled",
      headPosition: read?.pose?.headPosition ?? (read ? null : "DOWN_FEEDING"),
      net: typeof min === "number" && typeof max === "number" ? { min, max } : read ? null : { min: 135, max: 150 },
    })
    : null;
  return (
    <View testID="confidence-preview-ready" style={{ flex: 1, backgroundColor: "#2B3420", paddingTop: insets.top }}>
      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingHorizontal: 24, paddingBottom: 16 }}>
        <View style={{ height: 300, borderRadius: 16, overflow: "hidden", backgroundColor: "#121410", marginBottom: 16 }}>
          <Image source={{ uri: photo }} blurRadius={18} style={{ position: "absolute", left: 0, top: 0, width: "100%", height: 300 }} resizeMode="cover" />
          <Image source={{ uri: photo }} style={{ width: "100%", height: 300 }} resizeMode="contain" />
        </View>
        <Text style={{ color: "#E5D4B8", fontSize: 14 }}>Rack Score (Boone & Crockett)</Text>
        <View style={{ flexDirection: "row", alignItems: "flex-end", marginTop: 4 }}>
          <Text
            style={{ color: "#FFFFFF", fontSize: 32, fontWeight: "800", flexShrink: 1 }}
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.6}
          >
            {headline.text}
          </Text>
          <Text style={{ color: "#E5D4B8", fontSize: 18, marginLeft: 8, marginBottom: 2 }}>inches</Text>
        </View>
        <ScoreEstimateNote viewpoints={1} color="#F5F5DC" />
        <RackSoftRow read={soft} />
      </ScrollView>
      <View style={{ flexDirection: "row", gap: 12, paddingHorizontal: 16, paddingTop: 8, paddingBottom: insets.bottom + 12 }}>
        <Pressable style={{ flex: 1, minHeight: 52, borderRadius: 14, backgroundColor: "#8B7355", alignItems: "center", justifyContent: "center" }}>
          <Text style={{ color: "#F5F5DC", fontWeight: "700" }}>Recount</Text>
        </Pressable>
        <Pressable style={{ flex: 1, minHeight: 52, borderRadius: 14, backgroundColor: "#3D4A2F", alignItems: "center", justifyContent: "center" }}>
          <Text style={{ color: "#F5F5DC", fontWeight: "800" }}>Score Another Deer</Text>
        </Pressable>
      </View>
    </View>
  );
}

function PaywallFrame({ read, photo }: { read: PreviewRead | null; photo: string }) {
  const proofLine = useRemoteConfig((s) => s.copy.proofLine);
  const proofFootnote = useRemoteConfig((s) => s.copy.proofFootnote);
  const showExact = exactAgeCompareOn(useRemoteConfig((s) => s.flags.showExactAgeCompare));
  const age = read?.age?.trim() || "3.5";
  const call = read?.call?.trim() || "SHOOTER";
  const known = ageCallBadge(age, call);
  return (
    <PaywallOffer
      topInset={47}
      bottomInset={34}
      quietDismiss
      restoring={false}
      onClose={() => undefined}
      onRestore={() => undefined}
      summary={{ imageUri: photo, headline: age, call }}
      headline="You know this buck"
      firstResult
      showMomentLine={false}
      showPlanNotes={false}
      timeline={scanTimeline({ remainingFree: REMAINING_FREE, known })}
      seasonAvailable
      subhead=""
      fairUsePerDay={10}
      recordsOn={false}
      plans={[{
        id: "season",
        title: "Season Pass",
        detail: SEASON_PASS_DETAIL,
        priceLabel: "$19.99",
        trialLabel: null,
      }]}
      selected="season"
      onSelect={() => undefined}
      loading={false}
      error={null}
      purchasing={false}
      onBuy={() => undefined}
      keepScanningLabel={keepScanningLabel(REMAINING_FREE)}
      onKeepScanning={() => undefined}
      disclosure={paywallDisclosure("season")}
      proofLine={proofLine}
      proofFootnote={proofFootnote}
      showExactAgeCompare={showExact}
    />
  );
}

export function ConfidencePreviewApp() {
  const frame = frameName();
  const inline = previewRead();
  const [fetched, setFetched] = useState<PreviewRead | null>(null);
  const readUrl = previewReadUrl();
  useEffect(() => {
    if (!readUrl) return undefined;
    let live = true;
    void fetch(readUrl)
      .then((response) => response.json())
      .then((body: unknown) => {
        if (live) setFetched(normalizePreviewRead(body));
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [readUrl]);
  const read = fetched ?? inline;
  const photo = previewPhoto(buckUri());
  const [ready] = useState(() => {
    useRemoteConfig.getState().applyPayload(liveConfig);
    return true;
  });

  useEffect(() => {
    let live = true;
    void fetch("https://deerage-api.vercel.app/api/config")
      .then((response) => response.json())
      .then((body: Record<string, unknown>) => {
        if (live && body && body.ok !== false) useRemoteConfig.getState().applyPayload(body);
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, []);

  if (!ready || (readUrl && !read)) return <View testID="confidence-preview-loading" style={{ flex: 1, backgroundColor: "#121410" }} />;

  const featured = featureFrame(frame, previewAlbum(photo), read);
  const body = frame === "results"
    ? <ResultsScorePreview photo={photo} />
    : featured
    ?? (frame === "paywall"
      ? <PaywallFrame read={read} photo={photo} />
      : frame === "rack"
        ? <RackFrame read={read} photo={photo} />
        : <ResultFrame variant={frame === "range" ? "range" : frame === "range-angle" ? "range-angle" : "exact"} read={read} photo={photo} />);
  return (
    <SafeAreaProvider initialMetrics={PHONE}>
      <View style={{ width: 390, height: 844, overflow: "hidden" }}>{body}</View>
    </SafeAreaProvider>
  );
}
