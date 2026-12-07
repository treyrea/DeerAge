import React from "react";
import { ActivityIndicator, Image, Pressable, ScrollView, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import type { PaywallResultSummary } from "../lib/products";
import { paywallHeroHeight } from "../lib/exact-age-compare";
import { ageCallBadge, type TimelineStep } from "../lib/first-result-paywall";
import { proofCopy } from "../lib/challenge-share";
import { STORE_REVIEW_QUOTE } from "../lib/pack-deal";
import { MOMENT_VALUE_PROP, type PaywallPlanId } from "../lib/paywall-offer";
import { ExactAgeCompare } from "./ExactAgeCompare";
import { ProofLine } from "./ProofLine";
import { ScanTimelineView } from "./ScanTimeline";

export interface PaywallPlanCard {
  id: PaywallPlanId;
  title: string;
  detail: string;
  priceLabel: string;
  /** Smaller than priceLabel. Hidden when the store price could not be split. */
  eachScan?: string | null;
  trialLabel: string | null;
}

/**
 * The paywall the hunter sees. Prices are the store strings on each card.
 * The selected card's price is the amount that will be billed, so it is the largest price.
 */
export function PaywallOffer({
  topInset,
  bottomInset,
  quietDismiss,
  restoring,
  onClose,
  onRestore,
  summary,
  headline,
  firstResult,
  showMomentLine,
  showPlanNotes,
  timeline,
  seasonAvailable,
  subhead,
  fairUsePerDay,
  recordsOn,
  plans,
  selected,
  onSelect,
  loading,
  error,
  purchasing,
  onBuy,
  keepScanningLabel,
  onKeepScanning,
  disclosure,
  proofLine = "",
  proofFootnote = "",
  showExactAgeCompare = false,
}: {
  topInset: number;
  bottomInset: number;
  quietDismiss: boolean;
  restoring: boolean;
  onClose: () => void;
  onRestore: () => void;
  summary?: PaywallResultSummary | null;
  headline: string;
  firstResult: boolean;
  showMomentLine: boolean;
  showPlanNotes: boolean;
  timeline: { steps: TimelineStep[] } | null;
  seasonAvailable: boolean;
  subhead: string;
  fairUsePerDay: number;
  recordsOn: boolean;
  plans: PaywallPlanCard[];
  selected: PaywallPlanId;
  onSelect: (id: PaywallPlanId) => void;
  loading: boolean;
  error: string | null;
  purchasing: boolean;
  onBuy: () => void;
  keepScanningLabel?: string | null;
  onKeepScanning?: () => void;
  disclosure: string | null;
  proofLine?: string;
  proofFootnote?: string;
  /** Remote flag. Off leaves the paywall unchanged. */
  showExactAgeCompare?: boolean;
}) {
  const selectedPlan = plans.find((plan) => plan.id === selected) ?? null;
  const proof = proofCopy(proofLine, proofFootnote);
  const badge = summary ? ageCallBadge(summary.headline, summary.call) : "";
  const heroHeight = paywallHeroHeight(showExactAgeCompare, Boolean(summary?.imageUri));
  const planIcon: Record<PaywallPlanId, keyof typeof Ionicons.glyphMap> = {
    season: "calendar-outline",
    monthly: "repeat",
    pack: "aperture-outline",
  };
  return (
    <View style={{ flex: 1, backgroundColor: "#1a1f16" }}>
      <LinearGradient colors={["#2B3420", "#1a1f16"]} style={{ flex: 1, paddingTop: topInset }}>
        <View style={{ paddingHorizontal: 20, paddingVertical: 12, flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
          <Pressable testID="paywall-close" accessibilityLabel="Close" onPress={onClose} hitSlop={12} style={{ width: 44, height: 44, alignItems: "center", justifyContent: "center" }}>
            <Ionicons name="close" size={quietDismiss ? 20 : 28} color="#F5F5DC" />
          </Pressable>
          <Pressable onPress={onRestore} disabled={restoring} style={{ minHeight: 44, justifyContent: "center", paddingHorizontal: 8 }}>
            {restoring ? <ActivityIndicator color="#D4AF37" /> : <Text style={{ color: "#D4AF37", fontWeight: "700" }}>Restore</Text>}
          </Pressable>
        </View>
        <ScrollView
          testID="paywall-scroll"
          contentContainerStyle={{ padding: 20, paddingBottom: bottomInset + 28 }}
        >
          {summary?.imageUri ? (
            <View testID="paywall-hero" style={{ height: heroHeight, borderRadius: 16, overflow: "hidden", marginBottom: 14, backgroundColor: "#121410" }}>
              <Image source={{ uri: summary.imageUri }} style={{ width: "100%", height: heroHeight }} resizeMode="cover" />
              {badge ? (
                <View style={{ position: "absolute", left: 12, bottom: 12, backgroundColor: "rgba(18, 20, 16, 0.78)", borderRadius: 12, paddingHorizontal: 12, paddingVertical: 8 }}>
                  <Text style={{ color: "#F5F5DC", fontSize: 22, fontWeight: "800" }}>{badge}</Text>
                </View>
              ) : null}
            </View>
          ) : badge ? (
            <Text style={{ color: "#F5F5DC", fontSize: 22, fontWeight: "800", marginBottom: 12 }}>{badge}</Text>
          ) : null}

          <Text testID="paywall-headline" style={{ color: "#F5F5DC", fontSize: firstResult ? 26 : 28, fontWeight: "800" }}>{headline}</Text>
          {timeline ? (
            <View style={{ marginTop: 16 }}>
              <ScanTimelineView steps={timeline.steps} />
            </View>
          ) : null}
          {showMomentLine ? (
            <Text style={{ color: "#D4AF37", marginTop: 8, marginBottom: 18, lineHeight: 20 }}>{MOMENT_VALUE_PROP}</Text>
          ) : showPlanNotes ? (
            <>
              <Text style={{ color: seasonAvailable ? "#D4AF37" : "#E5D4B8", marginTop: 8, lineHeight: 20 }}>
                {seasonAvailable
                  ? "One payment covers the rest of the season. Monthly bills every month."
                  : (subhead || `Three free analyses are included. A plan is everyday use: ${fairUsePerDay} analyses a day, and the fair-use cap resets tomorrow.`)}
              </Text>
              {seasonAvailable ? (
                <Text style={{ color: "#E5D4B8", marginTop: 6, marginBottom: recordsOn ? 8 : 18, lineHeight: 20 }}>
                  {subhead || `A plan is everyday use: ${fairUsePerDay} analyses a day, and the fair-use cap resets tomorrow.`}
                </Text>
              ) : <View style={{ height: recordsOn ? 8 : 18 }} />}
            </>
          ) : null}
          {recordsOn ? (
            <Text style={{ color: "#E5D4B8", marginBottom: 18, lineHeight: 20 }}>
              A plan includes every pre-shot record. The most recent record stays free.
            </Text>
          ) : null}

          {proof ? (
            <ProofLine line={proof.line} footnote={proof.footnote} tone="shells" />
          ) : (
            <View testID="paywall-review" style={{ flexDirection: "row", alignItems: "center", marginBottom: 14, flexWrap: "wrap" }}>
              <Text style={{ color: "#D4AF37", fontSize: 14, marginRight: 6 }}>★★★★★</Text>
              <Text style={{ color: "#E5D4B8", fontSize: 14, lineHeight: 20 }}>
                {`"${STORE_REVIEW_QUOTE.split("!")[0]}!" — The Roachster`}
              </Text>
            </View>
          )}
          {showExactAgeCompare ? <ExactAgeCompare /> : null}

          {loading ? <ActivityIndicator color="#D4AF37" /> : null}

          {plans.map((plan) => {
            const isSelected = selected === plan.id;
            return (
              <Pressable
                key={plan.id}
                onPress={() => onSelect(plan.id)}
                style={{
                  borderRadius: 16,
                  padding: 16,
                  marginBottom: 12,
                  backgroundColor: isSelected ? "#3D4A2F" : "#24301c",
                  borderWidth: 2,
                  borderColor: isSelected ? "#D4AF37" : "#3D4A2F",
                }}
              >
                <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start" }}>
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 8, flex: 1, paddingRight: 8 }}>
                    <Ionicons name={planIcon[plan.id]} size={20} color="#D4AF37" />
                    <Text style={{ color: "#F5F5DC", fontSize: 18, fontWeight: "800", flex: 1 }}>{plan.title}</Text>
                  </View>
                  <Text style={{ color: "#D4AF37", fontSize: isSelected ? 22 : 16, fontWeight: "800" }}>{plan.priceLabel || "Unavailable"}</Text>
                </View>
                <Text style={{ color: "#E5D4B8", marginTop: 6, fontSize: 15, lineHeight: 20 }}>
                  {plan.eachScan ? `${plan.detail} · ${plan.eachScan}` : plan.detail}
                </Text>
                {plan.trialLabel ? <Text style={{ color: "#bbf7d0", marginTop: 6 }}>{plan.trialLabel}</Text> : null}
              </Pressable>
            );
          })}

          {error ? <Text style={{ color: "#fecaca", textAlign: "center", marginVertical: 8 }}>{error}</Text> : null}

          <Pressable
            onPress={onBuy}
            disabled={purchasing || loading}
            style={{ backgroundColor: "#D4AF37", borderRadius: 14, paddingVertical: 16, alignItems: "center", marginTop: 8 }}
          >
            {purchasing ? <ActivityIndicator color="#1a1f16" /> : (
              <Text style={{ color: "#1a1f16", fontWeight: "800", fontSize: 17 }}>
                {selectedPlan?.priceLabel ? `Continue with ${selectedPlan.title}` : "Plan unavailable"}
              </Text>
            )}
          </Pressable>

          {keepScanningLabel ? (
            <Pressable
              testID="paywall-keep-scanning"
              accessibilityRole="button"
              onPress={onKeepScanning}
              style={{ minHeight: 48, width: "100%", alignItems: "center", justifyContent: "center", marginTop: 4, paddingVertical: 12 }}
            >
              <Text style={{ color: "#E5D4B8", fontSize: 16, fontWeight: "400" }}>{keepScanningLabel}</Text>
            </Pressable>
          ) : null}

          {disclosure ? (
            <Text style={{ color: "#8B7355", fontSize: 12, lineHeight: 18, textAlign: "center", marginTop: 14 }}>
              {disclosure}
            </Text>
          ) : null}
        </ScrollView>
      </LinearGradient>
    </View>
  );
}
