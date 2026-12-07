/**
 * The offline guide's side-view buck, at one size.
 * A hidden part is hatched. There is no second drawing and no cross.
 */

import React from "react";
import { Image, View } from "react-native";
import Svg, { Line } from "react-native-svg";
import type { HiddenPart } from "../lib/pose-why";

const GUIDE_DEER = require("../../assets/offline-age-guide/neutral.webp");

/** Fractions of the guide picture. Measured from the orange regions on those same drawings. */
const REGION: Record<HiddenPart, { x: number; y: number; w: number; h: number }> = {
  neck: { x: 0.22, y: 0.30, w: 0.18, h: 0.26 },
  chest: { x: 0.30, y: 0.40, w: 0.22, h: 0.30 },
  side: { x: 0.42, y: 0.38, w: 0.28, h: 0.30 },
  rump: { x: 0.60, y: 0.32, w: 0.18, h: 0.30 },
  face: { x: 0.12, y: 0.08, w: 0.16, h: 0.22 },
};

interface DeerPoseProps {
  hidden: HiddenPart[];
  width: number;
  height: number;
}

function Hatch({
  box,
  width,
  height,
}: {
  box: { x: number; y: number; w: number; h: number };
  width: number;
  height: number;
}) {
  const left = box.x * width;
  const top = box.y * height;
  const w = box.w * width;
  const h = box.h * height;
  const lines = [];
  for (let i = -h; i < w + h; i += 4) {
    lines.push(
      <Line
        key={i}
        x1={i}
        y1={0}
        x2={i + h}
        y2={h}
        stroke="rgba(245,245,220,0.75)"
        strokeWidth={1.1}
      />,
    );
  }
  return (
    <View
      pointerEvents="none"
      style={{ position: "absolute", left, top, width: w, height: h, overflow: "hidden", borderRadius: 6 }}
    >
      <View style={{ position: "absolute", left: 0, top: 0, right: 0, bottom: 0, backgroundColor: "rgba(10,14,10,0.45)" }} />
      <Svg width={w} height={h}>
        {lines}
      </Svg>
    </View>
  );
}

/** Same frame for every pose. Hidden parts are a hatch on this one deer. */
export function DeerPose({ hidden, width, height }: DeerPoseProps) {
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{ width, height, borderRadius: 8, overflow: "hidden", backgroundColor: "#193723" }}
    >
      <Image source={GUIDE_DEER} style={{ width, height }} resizeMode="contain" />
      {hidden.map((part) => (
        <Hatch key={part} box={REGION[part]} width={width} height={height} />
      ))}
    </View>
  );
}
