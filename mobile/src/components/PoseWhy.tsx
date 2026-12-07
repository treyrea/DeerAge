/**
 * The weak-pose reason, at the age itself.
 * One guide drawing, a short label, then a button for the better photo.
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

const ICON_W = 104;
const ICON_H = 82;

const ROW = {
  flexDirection: "row" as const,
  alignItems: "center" as const,
  minHeight: ICON_H,
  marginTop: 8,
};

function ReasonRow({
  mark,
  ink,
  accent,
  note,
}: {
  mark: PoseMark;
  ink: string;
  accent: string;
  note?: string;
}) {
  const spoken = note ? `${mark.label}. ${note}` : mark.label;
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={spoken} style={ROW}>
      {mark.glyph === "low-read" ? (
        <View
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          style={{ width: ICON_W, height: ICON_H, alignItems: "center", justifyContent: "center" }}
        >
          <Ionicons name="speedometer-outline" size={32} color={accent} />
        </View>
      ) : (
        <DeerPose hidden={mark.hidden} width={ICON_W} height={ICON_H} />
      )}
      <View style={{ flex: 1, marginLeft: 10 }}>
        <Text accessible={false} style={{ color: ink, fontSize: 17, fontWeight: "700", lineHeight: 22 }}>
          {mark.label}
        </Text>
        {note ? (
          <Text accessible={false} style={{ color: accent, fontSize: 17, fontWeight: "700", lineHeight: 22, marginTop: 2 }}>
            {note}
          </Text>
        ) : null}
      </View>
    </View>
  );
}

export function PoseWhy({
  viewAngle,
  headPosition,
  confidence,
  onRetake,
  ink = "#F5F5DC",
  accent = "#E0A45A",
}: PoseWhyProps) {
  const read = poseRead({ viewAngle, headPosition, confidence });
  if (!read) return null;
  const note = read.confidence?.label;
  const last = read.marks.length - 1;
  return (
    <View testID="age-low-confidence" style={{ marginTop: 4 }}>
      {read.marks.length === 0 && note ? (
        <ReasonRow mark={read.confidence!} ink={ink} accent={accent} />
      ) : null}
      {read.marks.map((mark, index) => (
        <ReasonRow
          key={mark.id}
          mark={mark}
          ink={ink}
          accent={accent}
          note={index === last ? note : undefined}
        />
      ))}
      <Pressable
        testID="pose-retake"
        accessibilityRole="button"
        accessibilityLabel={read.retake.label}
        onPress={onRetake}
        disabled={!onRetake}
        style={{
          marginTop: 12,
          minHeight: 52,
          borderRadius: 16,
          borderWidth: 1.5,
          borderColor: accent,
          backgroundColor: "rgba(224,164,90,0.16)",
          flexDirection: "row",
          alignItems: "center",
          paddingHorizontal: 10,
          paddingVertical: 8,
        }}
      >
        <DeerPose hidden={[]} width={ICON_W} height={ICON_H} />
        <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          <Ionicons name="camera" size={22} color={accent} style={{ marginLeft: 10 }} />
        </View>
        <Text accessible={false} style={{ color: accent, fontSize: 17, fontWeight: "700", lineHeight: 22, marginLeft: 8, flex: 1 }}>
          {read.retake.label}
        </Text>
      </Pressable>
    </View>
  );
}
