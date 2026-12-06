import React from "react";
import { Text, View } from "react-native";
import type { TimelineStep } from "../lib/first-result-paywall";

const INK = "#E5D4B8";
const GOLD = "#D4AF37";
const DONE = "#8B7355";
const TRACK = "#5A6447";

function dotColor(state: TimelineStep["state"]): string {
  if (state === "plan") return GOLD;
  if (state === "done") return DONE;
  return "transparent";
}

export function ScanTimelineView({ steps, line }: { steps: TimelineStep[]; line: string }) {
  return (
    <View testID="paywall-timeline" accessibilityLabel={line} style={{ marginBottom: 18 }}>
      <View style={{ flexDirection: "row", alignItems: "flex-start" }}>
        {steps.map((step, index) => (
          <View key={step.id} style={{ flex: 1, alignItems: "center" }}>
            <View style={{ flexDirection: "row", alignItems: "center", width: "100%", height: 14 }}>
              <View style={{ flex: 1, height: 2, backgroundColor: index === 0 ? "transparent" : TRACK }} />
              <View
                style={{
                  width: 12,
                  height: 12,
                  borderRadius: 6,
                  backgroundColor: dotColor(step.state),
                  borderWidth: 2,
                  borderColor: step.state === "done" ? DONE : GOLD,
                }}
              />
              <View style={{ flex: 1, height: 2, backgroundColor: index === steps.length - 1 ? "transparent" : TRACK }} />
            </View>
            <Text style={{ color: INK, fontSize: 11, lineHeight: 14, textAlign: "center", marginTop: 6 }}>{step.label}</Text>
          </View>
        ))}
      </View>
      <Text style={{ color: INK, fontSize: 15, lineHeight: 21, marginTop: 12 }}>{line}</Text>
    </View>
  );
}
