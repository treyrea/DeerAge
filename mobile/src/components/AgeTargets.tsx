/**
 * Two paper targets. DeerAge's group is tight. The biologists' shots scatter.
 * Drawn with vectors so the rings stay sharp. The picture is not a button.
 */

import React, { useState } from "react";
import { Modal, Pressable, Text, View } from "react-native";
import Svg, { Circle, Rect } from "react-native-svg";
import { Ionicons } from "@expo/vector-icons";
import {
  AGE_TARGET_SHEET,
  DIFFERENT_PHOTOS_LABEL,
  TARGET_DEERAGE_CAPTION,
  TARGET_DEERAGE_TITLE,
  TARGET_LEGEND,
  TARGET_PROS_CAPTION,
  TARGET_PROS_TITLE,
} from "../lib/exact-age-compare";
import { CREAM, GOLD, SECONDARY } from "../theme/contrast";

const PAPER = "#F4EBD0";
const OUTER = "#1C1B17";
const CHARCOAL = "#2a2a24";
const RED = "#c43b2e";
const HOLE = "#111111";

/** Square paper. The round face sits inside it so corner holes stay on the sheet. */
export const TARGET_SIZE = 138;
const HALF = TARGET_SIZE / 2;
/** Outer circle. A bit inside the square so the paper corners remain. */
const RADIUS = HALF * 0.9;
const HOLE_RADIUS = RADIUS * 0.06;

/** r is a fraction of the target radius. Degrees run counterclockwise from 3 o'clock. */
export const DEERAGE_HOLES: { r: number; deg: number }[] = [
  { r: 0.06, deg: 60 },
  { r: 0.17, deg: 30 },
  { r: 0.20, deg: 62 },
  { r: 0.11, deg: 0 },
  { r: 0.24, deg: 45 },
  { r: 0.34, deg: 25 },
  { r: 0.50, deg: 52 },
  { r: 0.50, deg: 30 },
  { r: 0.84, deg: 45 },
  { r: 0.83, deg: 28 },
];

export const PROS_HOLES: { r: number; deg: number }[] = [
  { r: 0.15, deg: 200 },
  { r: 0.18, deg: 320 },
  { r: 0.12, deg: 95 },
  { r: 0.34, deg: 250 },
  { r: 0.86, deg: 150 },
  { r: 0.84, deg: 290 },
  { r: 0.88, deg: 15 },
  { r: 0.85, deg: 215 },
];

/** Fractions of the half-square. Positive y is up. Both sit outside the outer circle. */
export const PROS_CORNERS: { x: number; y: number }[] = [
  { x: -0.93, y: 0.92 },
  { x: 0.95, y: -0.93 },
];

export function polarHole(r: number, deg: number): { x: number; y: number } {
  const theta = (deg * Math.PI) / 180;
  return {
    x: HALF + r * RADIUS * Math.cos(theta),
    y: HALF - r * RADIUS * Math.sin(theta),
  };
}

export function cornerHole(x: number, y: number): { x: number; y: number } {
  return { x: HALF + x * HALF, y: HALF - y * HALF };
}

function TargetFace({ holes, corners = [] }: { holes: { r: number; deg: number }[]; corners?: { x: number; y: number }[] }) {
  const dots = [...holes.map((hole) => polarHole(hole.r, hole.deg)), ...corners.map((spot) => cornerHole(spot.x, spot.y))];
  return (
    <Svg width={TARGET_SIZE} height={TARGET_SIZE} viewBox={`0 0 ${TARGET_SIZE} ${TARGET_SIZE}`}>
      <Rect x={0} y={0} width={TARGET_SIZE} height={TARGET_SIZE} rx={4} fill={PAPER} />
      <Circle cx={HALF} cy={HALF} r={RADIUS * 0.72} fill={CHARCOAL} />
      <Circle cx={HALF} cy={HALF} r={RADIUS * 0.34} fill={RED} />
      <Circle cx={HALF} cy={HALF} r={RADIUS} fill="none" stroke={OUTER} strokeWidth={1.25} />
      {dots.map((dot, index) => (
        <Circle
          key={index}
          cx={dot.x}
          cy={dot.y}
          r={HOLE_RADIUS}
          fill={HOLE}
          stroke={PAPER}
          strokeWidth={1.1}
        />
      ))}
    </Svg>
  );
}

function CitationSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <Modal visible={open} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable
        testID="exact-age-sheet-backdrop"
        accessibilityLabel="Close citation"
        onPress={onClose}
        style={{ flex: 1, justifyContent: "flex-end", backgroundColor: "rgba(0,0,0,0.55)" }}
      >
        <Pressable
          testID="exact-age-sheet"
          onPress={(event) => event.stopPropagation()}
          style={{ backgroundColor: "#24301c", borderTopLeftRadius: 18, borderTopRightRadius: 18, paddingHorizontal: 20, paddingTop: 18, paddingBottom: 28 }}
        >
          <Text style={{ color: CREAM, fontSize: 17, fontWeight: "800" }}>{DIFFERENT_PHOTOS_LABEL}</Text>
          <Text style={{ color: SECONDARY, fontSize: 15, lineHeight: 22, marginTop: 10 }}>{AGE_TARGET_SHEET}</Text>
          <Pressable
            testID="exact-age-sheet-done"
            accessibilityRole="button"
            accessibilityLabel="Done"
            onPress={onClose}
            style={{ marginTop: 16, minHeight: 44, alignItems: "center", justifyContent: "center" }}
          >
            <Text style={{ color: GOLD, fontWeight: "700", fontSize: 16 }}>Done</Text>
          </Pressable>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

/** The comparison. Only the (i) opens the source. The targets themselves do not. */
export function AgeTargets() {
  const [open, setOpen] = useState(false);
  return (
    <View testID="age-targets" style={{ marginTop: 6, marginBottom: 6 }}>
      <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
        <View style={{ width: TARGET_SIZE, alignItems: "center" }}>
          <Text style={{ color: "#FFFFFF", fontSize: 13, fontWeight: "800", marginBottom: 4 }}>{TARGET_DEERAGE_TITLE}</Text>
          <TargetFace holes={DEERAGE_HOLES} />
          <Text style={{ color: CREAM, fontSize: 12, fontWeight: "700", marginTop: 4 }}>{TARGET_DEERAGE_CAPTION}</Text>
        </View>
        <View style={{ width: TARGET_SIZE, alignItems: "center" }}>
          <Text
            accessibilityRole="header"
            accessibilityLabel={TARGET_PROS_TITLE}
            numberOfLines={1}
            style={{ color: "#FFFFFF", fontSize: 13, fontWeight: "800", marginBottom: 4 }}
          >
            {TARGET_PROS_TITLE}
          </Text>
          <TargetFace holes={PROS_HOLES} corners={PROS_CORNERS} />
          <Text style={{ color: CREAM, fontSize: 12, fontWeight: "700", marginTop: 4 }}>{TARGET_PROS_CAPTION}</Text>
        </View>
      </View>
      <View style={{ flexDirection: "row", alignItems: "center", marginTop: 6 }}>
        <Text style={{ color: SECONDARY, fontSize: 11, lineHeight: 14, flex: 1 }}>{TARGET_LEGEND}</Text>
        <Pressable
          testID="exact-age-different-photos"
          accessibilityRole="button"
          accessibilityLabel={DIFFERENT_PHOTOS_LABEL}
          onPress={() => setOpen(true)}
          hitSlop={10}
          style={{ flexDirection: "row", alignItems: "center", minHeight: 28, marginLeft: 8 }}
        >
          <Ionicons name="information-circle-outline" size={14} color={GOLD} />
          <Text style={{ color: GOLD, fontSize: 11, fontWeight: "600", marginLeft: 3 }}>{DIFFERENT_PHOTOS_LABEL}</Text>
        </Pressable>
      </View>
      <CitationSheet open={open} onClose={() => setOpen(false)} />
    </View>
  );
}
