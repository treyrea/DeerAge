import React from "react";
import { Pressable, Text, View } from "react-native";
import type { TimelineStep } from "../lib/first-result-paywall";
import type { FinaleModel } from "../lib/onboarding-funnel";
import { ScanTimelineView } from "./ScanTimeline";

/**
 * Last onboarding step. Compact sample on top, free-scan timeline under it.
 * One button. No plan cards and no purchase control.
 */
export function OnboardingFinaleView({
  topInset,
  bottomInset,
  model,
  steps,
  onPress,
}: {
  topInset: number;
  bottomInset: number;
  model: FinaleModel;
  steps: TimelineStep[];
  onPress: () => void;
}) {
  return (
    <View
      testID="onboarding-finale"
      style={{ flex: 1, backgroundColor: "#2B3420", paddingTop: topInset, paddingBottom: bottomInset }}
    >
      <View style={{ paddingHorizontal: 24, paddingTop: 10 }}>
        <Text style={{ color: "#D4AF37", fontWeight: "700" }}>{model.stepLabel}</Text>
        <Text style={{ color: "#F5F5DC", fontSize: 26, fontWeight: "800", marginTop: 4 }}>{model.title}</Text>
        <Text style={{ color: "#E5D4B8", fontSize: 15, lineHeight: 20, marginTop: 4 }}>{model.subtitle}</Text>
      </View>

      <View style={{ flex: 1, paddingHorizontal: 24, paddingTop: 12 }}>
        <View
          testID="onboarding-sample"
          style={{ backgroundColor: "#1a1f16", borderRadius: 16, paddingVertical: 12, paddingHorizontal: 14 }}
        >
          <Text style={{ color: "#D4AF37", fontSize: 11, fontWeight: "700" }}>{model.sample.kicker}</Text>
          <Text style={{ color: "#F5F5DC", fontSize: 22, fontWeight: "800", marginTop: 2 }}>{model.sample.age}</Text>
          <Text style={{ color: "#D4AF37", fontSize: 14, fontWeight: "700", marginTop: 2 }}>{model.sample.minimum}</Text>
          <Text style={{ color: "#E5D4B8", fontSize: 14, lineHeight: 18, marginTop: 6 }}>{model.sample.cues}</Text>
          <Text style={{ color: "#C9B48F", fontSize: 12, marginTop: 6 }}>{model.sample.footer}</Text>
        </View>

        {model.timeline ? (
          <View style={{ marginTop: 16 }}>
            <Text style={{ color: "#D4AF37", fontSize: 11, fontWeight: "700", marginBottom: 8 }}>{model.timelineLabel}</Text>
            <ScanTimelineView steps={steps} compact />
          </View>
        ) : null}
      </View>

      <View style={{ paddingHorizontal: 24, paddingBottom: 16 }}>
        <Pressable
          testID="onboarding-continue"
          accessibilityRole="button"
          accessibilityState={{ disabled: !model.buttonEnabled }}
          disabled={!model.buttonEnabled}
          onPress={onPress}
          style={{
            backgroundColor: model.buttonEnabled ? "#D4AF37" : "#8A7340",
            borderRadius: 14,
            paddingVertical: 16,
            alignItems: "center",
          }}
        >
          <Text style={{ color: "#1a1f16", fontWeight: "800", fontSize: 17 }}>{model.buttonLabel}</Text>
        </Pressable>
      </View>
    </View>
  );
}
