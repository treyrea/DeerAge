import React from "react";
import { Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import type { TimelineIcon, TimelineStep } from "../lib/first-result-paywall";

const CREAM = "#F5F5DC";
const INK = "#E5D4B8";
const GOLD = "#D4AF37";
const TRACK = "#5A6447";

const ICON: Record<TimelineIcon, keyof typeof Ionicons.glyphMap> = {
  now: "ellipse",
  check: "checkmark",
  plan: "ellipse-outline",
  safe: "shield-outline",
};

function ScanStep({ step, last }: { step: TimelineStep; last: boolean }) {
  const done = step.icon === "check";
  const current = step.icon === "now";
  return (
    <View style={{ flexDirection: "row" }}>
      <View style={{ width: 28, alignItems: "center" }}>
        <View
          style={{
            width: 22,
            height: 22,
            borderRadius: 11,
            alignItems: "center",
            justifyContent: "center",
            backgroundColor: done || current ? GOLD : "transparent",
            borderWidth: 2,
            borderColor: GOLD,
          }}
        >
          <Ionicons name={ICON[step.icon]} size={done ? 14 : 10} color={done || current ? "#1a1f16" : GOLD} />
        </View>
        {last ? null : <View style={{ width: 2, flex: 1, backgroundColor: TRACK, minHeight: 22 }} />}
      </View>
      <View style={{ flex: 1, paddingLeft: 12, paddingBottom: last ? 0 : 18 }}>
        <Text style={{ color: current ? GOLD : CREAM, fontSize: 16, fontWeight: "800" }}>{step.label}</Text>
        <Text style={{ color: INK, fontSize: 15, lineHeight: 20, marginTop: 2 }}>{step.detail}</Text>
      </View>
    </View>
  );
}

export function ScanTimelineView({ steps }: { steps: TimelineStep[] }) {
  const label = steps.map((step) => `${step.label}. ${step.detail}`).join(" ");
  return (
    <View testID="paywall-timeline" accessibilityLabel={label} style={{ marginBottom: 18 }}>
      {steps.map((step, index) => (
        <ScanStep key={step.id} step={step} last={index === steps.length - 1} />
      ))}
    </View>
  );
}
