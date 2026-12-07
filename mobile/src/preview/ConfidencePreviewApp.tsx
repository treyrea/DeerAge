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
import { RackSoftRow } from "../components/RackSoftRow";
import { ageCallBadge, keepScanningLabel, scanTimeline } from "../lib/first-result-paywall";
import { exactAgeCompareOn } from "../lib/exact-age-compare";
import { SEASON_PASS_DETAIL, paywallDisclosure } from "../lib/paywall-offer";
import { rackSoftRead } from "../lib/score-estimate";
import { ScoreEstimateNote } from "../components/ScoreEstimateNote";
import { useRemoteConfig } from "../state/remoteConfig";
import { liveConfig } from "./live-config";
import { BLIND } from "../utils/blind-verdict";
import type { BodyFeatureOverlay } from "../types/deer-scoring";

const BUCK = require("../../assets/sample-buck.jpg") as number;
const REMAINING_FREE = 2;

function part(featureId: string, name: string, x: number, y: number): BodyFeatureOverlay {
  return {
    featureId,
    name,
    boundingBox: { x: x - 8, y: y - 8, width: 16, height: 16 },
    label: name,
    confidence: 70,
    anchor: { x, y },
  };
}

/** Percents of sample-buck.jpg. anchor-set-c: neck, chest, belly, front leg. */
const SAMPLE_OVERLAYS: BodyFeatureOverlay[] = [
  part("neck", "Neck", 61, 48),
  part("chest", "Chest", 68, 55),
  part("belly", "Belly", 66, 64),
  part("legs", "Legs", 63, 78),
];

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

function frameName(): "result" | "paywall" | "rack" {
  if (typeof window === "undefined") return "result";
  const value = new URLSearchParams(window.location.search).get("frame");
  if (value === "paywall" || value === "rack") return value;
  return "result";
}

const PHONE = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 47, left: 0, right: 0, bottom: 34 },
};

function ResultFrame() {
  const insets = useSafeAreaInsets();
  const uri = buckUri();
  return (
    <View style={{ flex: 1, backgroundColor: BLIND.bg, paddingTop: insets.top }}>
      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 16 }}>
        <ResultLead
          imageUri={uri}
          call="SHOOTER"
          ageLabel="3.5"
          callColor={BLIND.take}
          overlays={SAMPLE_OVERLAYS}
        />
        <BodyCueMethod ink={BLIND.ink} onPress={() => undefined} />
        <PoseWhy
          viewAngle="BROADSIDE"
          headPosition="DOWN_FEEDING"
          confidence={58}
          freeRetake
          onRetake={() => undefined}
          ink={BLIND.ink}
          accent={BLIND.walk}
        />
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

function RackFrame() {
  const insets = useSafeAreaInsets();
  const uri = buckUri();
  const read = rackSoftRead({
    measurementQuality: "fair",
    angleQuality: "angled",
    headPosition: "DOWN_FEEDING",
    net: { min: 135, max: 150 },
  });
  return (
    <View style={{ flex: 1, backgroundColor: "#2B3420", paddingTop: insets.top }}>
      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingHorizontal: 24, paddingBottom: 16 }}>
        <View style={{ borderRadius: 16, overflow: "hidden", backgroundColor: "#121410", marginBottom: 16 }}>
          <Image source={{ uri }} style={{ width: "100%", height: 220 }} resizeMode="contain" />
        </View>
        <Text style={{ color: "#E5D4B8", fontSize: 14 }}>Rack Score (Boone & Crockett)</Text>
        <View style={{ flexDirection: "row", alignItems: "flex-end", marginTop: 4 }}>
          <Text style={{ color: "#FFFFFF", fontSize: 32, fontWeight: "800" }}>142.5</Text>
          <Text style={{ color: "#E5D4B8", fontSize: 18, marginLeft: 8, marginBottom: 2 }}>inches</Text>
        </View>
        <ScoreEstimateNote viewpoints={1} color="#F5F5DC" />
        <RackSoftRow read={read} />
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

function PaywallFrame() {
  const proofLine = useRemoteConfig((s) => s.copy.proofLine);
  const proofFootnote = useRemoteConfig((s) => s.copy.proofFootnote);
  const showExact = exactAgeCompareOn(useRemoteConfig((s) => s.flags.showExactAgeCompare));
  const known = ageCallBadge("3.5", "SHOOTER");
  return (
    <PaywallOffer
      topInset={47}
      bottomInset={34}
      quietDismiss
      restoring={false}
      onClose={() => undefined}
      onRestore={() => undefined}
      summary={{ imageUri: buckUri(), headline: "3.5", call: "SHOOTER" }}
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

  if (!ready) return <View style={{ flex: 1, backgroundColor: "#121410" }} />;

  const body = frame === "paywall" ? <PaywallFrame /> : frame === "rack" ? <RackFrame /> : <ResultFrame />;
  return (
    <SafeAreaProvider initialMetrics={PHONE}>
      <View style={{ width: 390, height: 844, overflow: "hidden" }}>{body}</View>
    </SafeAreaProvider>
  );
}
