import React, { useState } from "react";
import { ActivityIndicator, Image, Pressable, ScrollView, Text, useWindowDimensions, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import type { PaywallResultSummary } from "../lib/products";
import { paywallHeroHeight } from "../lib/exact-age-compare";
import { ageCallBadge, type TimelineStep } from "../lib/first-result-paywall";
import { STORE_REVIEW_QUOTE } from "../lib/pack-deal";
import { MOMENT_VALUE_PROP, paywallPlanNote, type PaywallPlanId } from "../lib/paywall-offer";
import { CREAM, GOLD, SECONDARY } from "../theme/contrast";
import { AgeTargets } from "./AgeTargets";
import { ScanTimelineView } from "./ScanTimeline";

/** Visible label. The full sentence stays on the accessibility label. */
export const PRE_SHOT_RECORDS_LABEL = "Pre-shot records included";
export const PRE_SHOT_RECORDS_ACCESSIBILITY = "A plan includes every pre-shot record. The most recent record stays free.";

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
  dismissLabel,
  summary,
  headline,
  firstResult,
  showMomentLine,
  showPlanNotes,
  timeline,
  seasonAvailable,
  annualPass,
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
}: {
  topInset: number;
  bottomInset: number;
  quietDismiss: boolean;
  restoring: boolean;
  onClose: () => void;
  onRestore: () => void;
  /** One-tap dismiss beside the close icon. Omitted on the other paywalls. */
  dismissLabel?: string | null;
  summary?: PaywallResultSummary | null;
  headline: string;
  firstResult: boolean;
  showMomentLine: boolean;
  showPlanNotes: boolean;
  timeline: { steps: TimelineStep[] } | null;
  seasonAvailable: boolean;
  /** True when the primary card is Annual Pass. Missing keeps Season Pass copy. */
  annualPass?: boolean;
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
  /** Accepted so older callers still compile. The targets replaced this chip. */
  proofLine?: string;
  proofFootnote?: string;
  /** Accepted so older callers still compile. The targets replaced the bars. */
  showExactAgeCompare?: boolean;
}) {
  const selectedPlan = plans.find((plan) => plan.id === selected) ?? null;
  const badge = summary ? ageCallBadge(summary.headline, summary.call) : "";
  const windowHeight = useWindowDimensions().height;
  const compact = windowHeight > 0 && windowHeight <= 860;
  const headerHeight = compact ? 44 : 68;
  const padTop = compact ? 6 : 20;
  const padBottom = bottomInset + (compact ? 6 : 28);
  const heroGap = compact ? 8 : 14;
  const [belowHero, setBelowHero] = useState(0);
  const hasPhoto = Boolean(summary?.imageUri);
  const heroCap = paywallHeroHeight(false, hasPhoto);
  const budget = windowHeight - topInset - headerHeight - padTop - padBottom;
  const heroRoom = budget - belowHero - (hasPhoto ? heroGap : 0);
  const heroHeight = !hasPhoto || heroCap === 0
    ? 0
    : belowHero <= 0 || windowHeight <= 0
      ? heroCap
      : Math.max(72, Math.min(heroCap, heroRoom));
  const fits = !hasPhoto || (belowHero > 0 && heroRoom >= 72);
  const planIcon: Record<PaywallPlanId, keyof typeof Ionicons.glyphMap> = {
    season: "calendar-outline",
    monthly: "repeat",
    pack: "aperture-outline",
  };
  return (
    <View style={{ flex: 1, backgroundColor: "#1a1f16" }}>
      <LinearGradient colors={["#2B3420", "#1a1f16"]} style={{ flex: 1, paddingTop: topInset }}>
        <View style={{ paddingHorizontal: compact ? 16 : 20, height: headerHeight, flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
          <View style={{ flexDirection: "row", alignItems: "center", flexShrink: 1 }}>
            <Pressable testID="paywall-close" accessibilityLabel="Close" onPress={onClose} hitSlop={12} style={{ width: 44, height: 44, alignItems: "center", justifyContent: "center" }}>
              <Ionicons name="close" size={quietDismiss ? 20 : 28} color="#F5F5DC" />
            </Pressable>
            {dismissLabel ? (
              <Pressable
                testID="paywall-not-now"
                accessibilityRole="button"
                accessibilityLabel={dismissLabel}
                onPress={onClose}
                hitSlop={8}
                style={{ minHeight: 44, justifyContent: "center", paddingRight: 8, flexShrink: 1 }}
              >
                <Text numberOfLines={1} style={{ color: "#F5F5DC", fontSize: 16, fontWeight: "700" }}>{dismissLabel}</Text>
              </Pressable>
            ) : null}
          </View>
          <Pressable onPress={onRestore} disabled={restoring} style={{ minHeight: 44, justifyContent: "center", paddingHorizontal: 8 }}>
            {restoring ? <ActivityIndicator color="#D4AF37" /> : <Text style={{ color: "#D4AF37", fontWeight: "700" }}>Restore</Text>}
          </Pressable>
        </View>
        <ScrollView
          testID="paywall-scroll"
          scrollEnabled={!fits}
          contentContainerStyle={{ paddingHorizontal: compact ? 16 : 20, paddingTop: padTop, paddingBottom: padBottom, flexGrow: 1 }}
        >
          {summary?.imageUri ? (
            <View testID="paywall-hero" style={{ height: heroHeight, borderRadius: 16, overflow: "hidden", marginBottom: heroGap, backgroundColor: "#121410" }}>
              <Image
                source={{ uri: summary.imageUri }}
                blurRadius={16}
                style={{ position: "absolute", left: 0, top: 0, width: "100%", height: heroHeight }}
                resizeMode="cover"
              />
              <Image source={{ uri: summary.imageUri }} style={{ width: "100%", height: heroHeight }} resizeMode="contain" />
            </View>
          ) : badge ? (
            <Text style={{ color: "#F5F5DC", fontSize: 22, fontWeight: "800", marginBottom: 12 }}>{badge}</Text>
          ) : null}

          <View onLayout={(event) => {
            const next = Math.ceil(event.nativeEvent.layout.height);
            setBelowHero((current) => (current === next ? current : next));
          }}>
          <Text testID="paywall-headline" style={{ color: CREAM, fontSize: compact ? 22 : (firstResult ? 26 : 28), fontWeight: "800" }}>{headline}</Text>
          {timeline ? (
            <View style={{ marginTop: compact ? 8 : 16 }}>
              <ScanTimelineView steps={timeline.steps} compact={compact} />
            </View>
          ) : null}
          {showMomentLine ? (
            <Text style={{ color: "#D4AF37", marginTop: 8, marginBottom: 18, lineHeight: 20 }}>{MOMENT_VALUE_PROP}</Text>
          ) : showPlanNotes ? (
            <>
              <Text style={{ color: seasonAvailable ? "#D4AF37" : "#E5D4B8", marginTop: 8, lineHeight: 20 }}>
                {seasonAvailable
                  ? paywallPlanNote(Boolean(annualPass))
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
            <View
              testID="paywall-records"
              accessible
              accessibilityLabel={PRE_SHOT_RECORDS_ACCESSIBILITY}
              style={{ flexDirection: "row", alignItems: "center", marginTop: compact ? 8 : 0, marginBottom: compact ? 8 : 12 }}
            >
              <View style={{ width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: GOLD, alignItems: "center", justifyContent: "center" }}>
                <Ionicons name="clipboard-outline" size={12} color={GOLD} />
              </View>
              <Text style={{ color: CREAM, fontSize: compact ? 15 : 16, fontWeight: "800", marginLeft: 12, flex: 1 }}>{PRE_SHOT_RECORDS_LABEL}</Text>
            </View>
          ) : null}

          <AgeTargets />
          <View testID="paywall-review" style={{ flexDirection: "row", alignItems: "center", marginBottom: compact ? 6 : 14 }}>
            <Text style={{ color: "#D4AF37", fontSize: 14, marginRight: 6 }}>★★★★★</Text>
            <Text style={{ color: "#E5D4B8", fontSize: compact ? 13 : 14, lineHeight: compact ? 17 : 20, flex: 1 }}>
              {`"${STORE_REVIEW_QUOTE.split("!")[0]}!" — The Roachster`}
            </Text>
          </View>

          {loading ? <ActivityIndicator color="#D4AF37" /> : null}

          {plans.map((plan) => {
            const isSelected = selected === plan.id;
            return (
              <Pressable
                key={plan.id}
                onPress={() => onSelect(plan.id)}
                testID={`paywall-plan-${plan.id}`}
                style={{
                  borderRadius: 14,
                  paddingVertical: compact ? 8 : 16,
                  paddingHorizontal: compact ? 12 : 16,
                  marginBottom: compact ? 6 : 12,
                  backgroundColor: isSelected ? "#3D4A2F" : "#24301c",
                  borderWidth: 2,
                  borderColor: isSelected ? "#D4AF37" : "#3D4A2F",
                }}
              >
                <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start" }}>
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 8, flex: 1, paddingRight: 8 }}>
                    <Ionicons name={planIcon[plan.id]} size={18} color={GOLD} />
                    <Text style={{ color: CREAM, fontSize: compact ? 16 : 18, fontWeight: "800", flex: 1 }}>{plan.title}</Text>
                  </View>
                  <Text style={{ color: GOLD, fontSize: isSelected ? (compact ? 18 : 22) : 16, fontWeight: "800" }}>{plan.priceLabel || "Unavailable"}</Text>
                </View>
                <Text style={{ color: "#E5D4B8", marginTop: compact ? 2 : 6, fontSize: compact ? 13 : 15, lineHeight: compact ? 17 : 20 }}>
                  {plan.eachScan ? `${plan.detail} · ${plan.eachScan}` : plan.detail}
                </Text>
                {plan.trialLabel ? <Text style={{ color: "#bbf7d0", marginTop: 6 }}>{plan.trialLabel}</Text> : null}
              </Pressable>
            );
          })}

          {error ? <Text style={{ color: "#fecaca", textAlign: "center", marginVertical: 8 }}>{error}</Text> : null}

          <Pressable
            testID="paywall-buy"
            onPress={onBuy}
            disabled={purchasing || loading}
            style={{ backgroundColor: GOLD, borderRadius: 14, paddingVertical: compact ? 12 : 16, alignItems: "center", marginTop: compact ? 2 : 8 }}
          >
            {purchasing ? <ActivityIndicator color="#1a1f16" /> : (
              <Text style={{ color: "#1a1f16", fontWeight: "800", fontSize: compact ? 16 : 17 }}>
                {selectedPlan?.priceLabel ? `Continue with ${selectedPlan.title}` : "Plan unavailable"}
              </Text>
            )}
          </Pressable>

          {keepScanningLabel ? (
            <Pressable
              testID="paywall-keep-scanning"
              accessibilityRole="button"
              onPress={onKeepScanning}
              style={{ minHeight: compact ? 36 : 48, width: "100%", alignItems: "center", justifyContent: "center", marginTop: compact ? 2 : 4, paddingVertical: compact ? 4 : 12 }}
            >
              <Text style={{ color: "#E5D4B8", fontSize: compact ? 15 : 16, fontWeight: "400" }}>{keepScanningLabel}</Text>
            </Pressable>
          ) : null}

          {disclosure ? (
            <Text testID="paywall-disclosure" style={{ color: SECONDARY, fontSize: 12, lineHeight: 16, textAlign: "center", marginTop: compact ? 4 : 14 }}>
              {disclosure}
            </Text>
          ) : null}
          </View>
        </ScrollView>
      </LinearGradient>
    </View>
  );
}
