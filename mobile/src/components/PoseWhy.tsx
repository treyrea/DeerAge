/**
 * The weak-pose reason, at the age itself.
 * A picture, a two-to-five word label, then a tappable broadside.
 */

import React from "react";
import { Pressable, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { DeerPose } from "./DeerPose";
import { poseRead, type PoseMark } from "../lib/pose-why";

interface PoseWhyProps {
  viewAngle?: string | null;
  headPosition?: string | null;
  confidence?: number | null;
  onRetake?: () => void;
  ink?: string;
  muted?: string;
  accent?: string;
}

const ROW = {
  flexDirection: "row" as const,
  alignItems: "center" as const,
  minHeight: 48,
  marginTop: 8,
};

function MarkRow({
  mark,
  ink,
  muted,
  accent,
  width,
  height,
}: {
  mark: PoseMark;
  ink: string;
  muted: string;
  accent: string;
  width: number;
  height: number;
}) {
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={mark.label} style={ROW}>
      {mark.glyph === "low-read" ? (
        <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ width, height, alignItems: "center", justifyContent: "center" }}>
          <Ionicons name="speedometer-outline" size={32} color={accent} />
        </View>
      ) : (
        <DeerPose glyph={mark.glyph} hidden={mark.hidden} ink={ink} muted={muted} accent={accent} width={width} height={height} />
      )}
      <Text
        accessible={false}
        style={{ color: ink, fontSize: 17, fontWeight: "700", lineHeight: 22, marginLeft: 10, flex: 1 }}
      >
        {mark.label}
      </Text>
    </View>
  );
}

export function PoseWhy({
  viewAngle,
  headPosition,
  confidence,
  onRetake,
  ink = "#F5F5DC",
  muted = "#8E877C",
  accent = "#E0A45A",
}: PoseWhyProps) {
  const read = poseRead({ viewAngle, headPosition, confidence });
  if (!read) return null;
  return (
    <View testID="age-low-confidence" style={{ marginTop: 4 }}>
      {read.marks.map((mark) => (
        <MarkRow key={mark.id} mark={mark} ink={ink} muted={muted} accent={accent} width={88} height={58} />
      ))}
      {read.confidence ? (
        <MarkRow mark={read.confidence} ink={ink} muted={muted} accent={accent} width={88} height={44} />
      ) : null}
      <Pressable
        testID="pose-retake"
        accessibilityRole="button"
        accessibilityLabel={read.retake.label}
        onPress={onRetake}
        disabled={!onRetake}
        style={ROW}
      >
        <DeerPose glyph="broadside" hidden={[]} ink={ink} muted={muted} accent={accent} width={64} height={42} />
        <Text accessible={false} style={{ color: accent, fontSize: 17, fontWeight: "700", lineHeight: 22, marginLeft: 10, flex: 1 }}>
          {read.retake.label}
        </Text>
      </Pressable>
    </View>
  );
}
