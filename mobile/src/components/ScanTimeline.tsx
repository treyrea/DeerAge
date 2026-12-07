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
  lock: "lock-closed",
  safe: "shield-outline",
};

function ScanStep({ step, last, compact }: { step: TimelineStep; last: boolean; compact: boolean }) {
  const done = step.icon === "check";
  const current = step.current === true || step.icon === "now";
  const small = step.small === true;
  const dot = small ? 16 : 22;
  return (
    <View style={{ flexDirection: "row" }}>
      <View style={{ width: 28, alignItems: "center" }}>
        <View
          style={{
            width: dot,
            height: dot,
            borderRadius: dot / 2,
            alignItems: "center",
            justifyContent: "center",
            backgroundColor: small ? "transparent" : (done || current ? GOLD : "transparent"),
            borderWidth: small ? 1 : 2,
            borderColor: small ? TRACK : GOLD,
          }}
        >
          <Ionicons name={ICON[step.icon]} size={small ? 9 : (done ? 14 : 10)} color={small ? INK : (done || current ? "#1a1f16" : GOLD)} />
        </View>
        {last ? null : <View style={{ width: 2, flex: 1, backgroundColor: TRACK, minHeight: small ? 4 : (compact ? 8 : 22) }} />}
      </View>
      <View style={{ flex: 1, paddingLeft: 12, paddingBottom: last ? 0 : (small ? 4 : compact ? 10 : 18) }}>
        <Text style={{ color: small ? INK : (current ? GOLD : CREAM), fontSize: small ? 13 : (compact ? 15 : 16), fontWeight: small ? "600" : "800" }}>{step.label}</Text>
        {step.detail ? (
          <Text style={{ color: INK, fontSize: compact ? 14 : 15, lineHeight: compact ? 18 : 20, marginTop: 2 }}>{step.detail}</Text>
        ) : null}
      </View>
    </View>
  );
}

export function ScanTimelineView({ steps, compact = false }: { steps: TimelineStep[]; compact?: boolean }) {
  const label = steps.map((step) => `${step.label}. ${step.detail}`).join(" ");
  return (
    <View testID="paywall-timeline" accessibilityLabel={label} style={{ marginBottom: compact ? 0 : 18 }}>
      {steps.map((step, index) => (
        <ScanStep key={step.id} step={step} last={index === steps.length - 1} compact={compact} />
      ))}
    </View>
  );
}
