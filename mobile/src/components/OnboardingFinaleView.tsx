import React from "react";
import { Image, Pressable, Text, View } from "react-native";
import type { TimelineStep } from "../lib/first-result-paywall";
import type { FinaleModel } from "../lib/onboarding-funnel";
import { ScanTimelineView } from "./ScanTimeline";

const SAMPLE_BUCK = require("../../assets/sample-buck.jpg") as number;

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
      </View>

      <View style={{ flex: 1, paddingHorizontal: 24, paddingTop: 12 }}>
        <View testID="onboarding-sample" style={{ borderRadius: 16, overflow: "hidden", backgroundColor: "#121410" }}>
          <Image source={SAMPLE_BUCK} style={{ width: "100%", height: 200 }} resizeMode="cover" />
          <View style={{ position: "absolute", left: 12, bottom: 12, backgroundColor: "rgba(18, 20, 16, 0.78)", borderRadius: 12, paddingHorizontal: 12, paddingVertical: 8 }}>
            <Text style={{ color: "#D4AF37", fontSize: 11, fontWeight: "700" }}>{model.sample.kicker}</Text>
            <Text style={{ color: "#F5F5DC", fontSize: 22, fontWeight: "800" }}>{model.sample.age}</Text>
          </View>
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
