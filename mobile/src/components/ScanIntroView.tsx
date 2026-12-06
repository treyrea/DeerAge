import React from "react";
import { Pressable, Text, View } from "react-native";
import type { TimelineStep } from "../lib/first-result-paywall";
import { ScanTimelineView } from "./ScanTimeline";

/**
 * Last onboarding screen. No plan cards and no purchase button.
 * The price in the timeline, when present, is a store price string.
 */
export function ScanIntroView({
  topInset,
  bottomInset,
  steps,
  line,
  onStart,
}: {
  topInset: number;
  bottomInset: number;
  steps: TimelineStep[];
  line: string;
  onStart: () => void;
}) {
  return (
    <View testID="scan-intro" style={{ flex: 1, backgroundColor: "#2B3420", paddingTop: topInset, paddingBottom: bottomInset }}>
      <View style={{ flex: 1, paddingHorizontal: 24, justifyContent: "center" }}>
        <Text style={{ color: "#F5F5DC", fontSize: 28, fontWeight: "800" }}>Three free scans</Text>
        <View style={{ marginTop: 22 }}>
          <ScanTimelineView steps={steps} line={line} />
        </View>
      </View>
      <View style={{ paddingHorizontal: 24, paddingBottom: 24 }}>
        <Pressable
          testID="scan-intro-start"
          accessibilityRole="button"
          onPress={onStart}
          style={{ backgroundColor: "#D4AF37", borderRadius: 14, paddingVertical: 16, alignItems: "center" }}
        >
          <Text style={{ color: "#1a1f16", fontWeight: "800", fontSize: 17 }}>Start scanning</Text>
        </Pressable>
      </View>
    </View>
  );
}
