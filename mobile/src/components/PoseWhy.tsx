/**
 * The weak-pose reason, at the age itself.
 * One guide drawing, a short label, then a button for the better photo.
 */

import React from "react";
import { Pressable, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { DeerPose } from "./DeerPose";
import { BEST_POSE_LABEL, poseRead, retakeButtonLabel, type PoseMark } from "../lib/pose-why";

interface PoseWhyProps {
  viewAngle?: string | null;
  headPosition?: string | null;
  confidence?: number | null;
  ageLabel?: string | null;
  isRange?: boolean | null;
  /** The next scan will not spend a free analysis. */
  freeRetake?: boolean;
  onRetake?: () => void;
  /** Better than a full retake when one angle hid a cue. */
  onAddAngle?: () => void;
  ink?: string;
  muted?: string;
  accent?: string;
}

const ICON_W = 72;
const ICON_H = 56;

const ROW = {
  flexDirection: "row" as const,
  alignItems: "center" as const,
  minHeight: ICON_H,
  marginTop: 4,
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
  ageLabel,
  isRange,
  freeRetake = false,
  onRetake,
  onAddAngle,
  ink = "#F5F5DC",
  muted = "#8E877C",
  accent = "#E0A45A",
}: PoseWhyProps) {
  const read = poseRead({ viewAngle, headPosition, confidence, ageLabel, isRange });
  if (!read) return null;
  const buttonLabel = retakeButtonLabel(freeRetake);
  const note = read.confidence?.label;
  const marks = read.marks;
  const last = marks.length - 1;
  return (
    <View testID={read ? "age-low-confidence" : undefined} style={{ marginTop: 4 }}>
      {marks.length === 0 && note && read.confidence ? (
        <ReasonRow mark={read.confidence} ink={ink} accent={accent} />
      ) : null}
      {marks.map((mark, index) => (
        <ReasonRow
          key={mark.id}
          mark={mark}
          ink={ink}
          accent={accent}
          note={index === last ? note : undefined}
        />
      ))}
      <View accessible accessibilityRole="image" accessibilityLabel={BEST_POSE_LABEL} style={ROW}>
        <DeerPose hidden={[]} width={ICON_W} height={ICON_H} />
        <Text accessible={false} style={{ color: ink, fontSize: 17, fontWeight: "700", lineHeight: 22, marginLeft: 10, flex: 1 }}>
          {BEST_POSE_LABEL}
        </Text>
      </View>
      {onAddAngle ? (
        <Pressable
          testID="pose-add-angle"
          accessibilityRole="button"
          accessibilityLabel="Add another angle"
          onPress={onAddAngle}
          style={({ pressed }) => ({
            marginTop: 8,
            minHeight: 48,
            width: "100%",
            borderRadius: 14,
            backgroundColor: "#D4AF37",
            alignItems: "center",
            justifyContent: "center",
            opacity: pressed ? 0.72 : 1,
          })}
        >
          <Text style={{ color: "#1a1f16", fontWeight: "800", fontSize: 16 }}>Add another angle</Text>
        </Pressable>
      ) : null}
      <Pressable
        testID="pose-retake"
        accessibilityRole="button"
        accessibilityLabel={freeRetake ? "Retake free" : "Retake photo from a broadside angle"}
        onPress={onRetake}
        style={({ pressed }) => ({
          marginTop: 8,
          minHeight: 48,
          width: "100%",
          borderRadius: 14,
          paddingVertical: 10,
          paddingHorizontal: 16,
          backgroundColor: onAddAngle ? "#1C1B17" : "#D4AF37",
          borderWidth: onAddAngle ? 1.5 : 0,
          borderColor: "#3A3832",
          alignItems: "center",
          justifyContent: "center",
          position: "relative",
          opacity: pressed ? 0.72 : 1,
          transform: [{ scale: pressed ? 0.98 : 1 }],
        })}
      >
        <View
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          style={{ flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8 }}
        >
          <Ionicons name="camera" size={20} color={onAddAngle ? ink : "#1a1f16"} />
          <Text style={{ color: onAddAngle ? ink : "#1a1f16", fontWeight: "800", fontSize: 17 }}>
            {buttonLabel}
          </Text>
        </View>
        <View
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          style={{ position: "absolute", right: 16 }}
        >
          <Ionicons name="chevron-forward" size={20} color={onAddAngle ? ink : "#1a1f16"} />
        </View>
      </Pressable>
      {onAddAngle ? (
        <Text style={{ color: muted, fontSize: 13, fontWeight: "700", marginTop: 8 }}>Saves another look at this buck.</Text>
      ) : null}
    </View>
  );
}
