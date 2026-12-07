/**
 * Two columns for a one-year age range.
 * Open when the comparison fits above the action buttons.
 * Closed when a weak-pose block is already on screen, so the verdict and
 * Retake photo stay put. Apple HIG disclosure: the chevron shows it can open.
 * NN/g progressive disclosure: extra rows wait when the screen is already full.
 */

import React, { useState } from "react";
import { Image, Pressable, Text, View } from "react-native";
import Svg, { Line } from "react-native-svg";
import { Ionicons } from "@expo/vector-icons";
import { PICTURE_WELL, guidePicture, type IllustratedTraitId } from "../lib/offline-age-guide-art";
import { boundWord, rangeLeanBlock, type ReportedCue } from "../lib/range-lean-cues";

const GOLD = "#D4AF37";
const IMG_W = 560;
const IMG_H = 440;
const FRAME_H = 52;

/** The orange glow on each guide drawing, as a fraction of the 560×440 picture. */
const CROP: Record<"neck" | "chest" | "belly", { x: number; y: number; w: number; h: number }> = {
  neck: { x: 0.14, y: 0.14, w: 0.36, h: 0.44 },
  chest: { x: 0.24, y: 0.32, w: 0.40, h: 0.46 },
  belly: { x: 0.32, y: 0.40, w: 0.42, h: 0.46 },
};

type RangeLeanCoachProps = {
  ageLabel?: string | null;
  isRange?: boolean | null;
  cues?: readonly ReportedCue[] | null;
  /** Used only to hatch a part the photo cannot show, such as a neck with the head down. */
  viewAngle?: string | null;
  headPosition?: string | null;
  ink?: string;
  muted?: string;
  line?: string;
  /** Start closed. Used when weak-pose rows are already on the screen. */
  tight?: boolean;
};

function Hatch({ width }: { width: number }) {
  const lines = [];
  for (let i = -FRAME_H; i < width + FRAME_H; i += 6) {
    lines.push(
      <Line key={i} x1={i} y1={0} x2={i + FRAME_H} y2={FRAME_H} stroke="rgba(245,245,220,0.8)" strokeWidth={1.2} />,
    );
  }
  return (
    <View
      testID="range-lean-hidden"
      pointerEvents="none"
      style={{ position: "absolute", left: 0, top: 0, right: 0, bottom: 0, backgroundColor: "rgba(10,14,10,0.45)" }}
    >
      <Svg width={width} height={FRAME_H}>
        {lines}
      </Svg>
    </View>
  );
}

function CueArt({ trait, level, hidden }: { trait: IllustratedTraitId; level: 1 | 2 | 3 | 4 | 5; hidden?: boolean }) {
  const [width, setWidth] = useState(0);
  const box = trait === "neck" || trait === "chest" || trait === "belly" ? CROP[trait] : CROP.chest;
  const scale = width > 0 ? Math.max(width / (box.w * IMG_W), FRAME_H / (box.h * IMG_H)) : 0;
  const drawnW = IMG_W * scale;
  const drawnH = IMG_H * scale;
  return (
    <View
      onLayout={(event) => {
        const next = event.nativeEvent.layout.width;
        if (next > 0 && next !== width) setWidth(next);
      }}
      style={{ width: "100%", height: FRAME_H, borderRadius: 8, overflow: "hidden", backgroundColor: PICTURE_WELL }}
    >
      {scale > 0 ? (
        <Image
          source={guidePicture(trait, level)}
          accessible={false}
          resizeMode="stretch"
          style={{
            position: "absolute",
            width: drawnW,
            height: drawnH,
            left: (width - box.w * drawnW) / 2 - box.x * drawnW,
            top: (FRAME_H - box.h * drawnH) / 2 - box.y * drawnH,
          }}
        />
      ) : null}
      {hidden ? <Hatch width={width > 0 ? width : 120} /> : null}
    </View>
  );
}

export function RangeLeanCoach({
  ageLabel,
  isRange,
  cues,
  viewAngle,
  headPosition,
  ink = "#F5F5DC",
  muted = "#E5D4B8",
  line = "rgba(245, 245, 220, 0.2)",
  tight = false,
}: RangeLeanCoachProps) {
  const block = rangeLeanBlock({ ageLabel, isRange, cues, viewAngle, headPosition });
  const [open, setOpen] = useState(!tight);
  if (!block) return null;

  return (
    <View testID="range-lean-coach" style={{ marginTop: 8, borderTopWidth: 1, borderTopColor: line }}>
      <Pressable
        testID="range-lean-toggle"
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        accessibilityLabel="What tips it?"
        onPress={() => setOpen((value) => !value)}
        style={{ minHeight: 44, flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}
      >
        <Text style={{ color: ink, fontSize: 16, fontWeight: "700" }}>What tips it?</Text>
        <Ionicons name={open ? "chevron-up" : "chevron-down"} size={20} color={muted} />
        </Pressable>
      {open ? (
        <View>
          <Text testID="range-lean-summary" style={{ color: ink, fontSize: 16, fontWeight: "800", marginBottom: 8 }}>
            {block.summary}
          </Text>
          <View testID="range-lean-columns" style={{ flexDirection: "row", gap: 10 }}>
            {block.columns.map((column) => (
              <View key={column.side} style={{ flex: 1 }}>
                <Text style={{ color: muted, fontSize: 13, fontWeight: "800", marginBottom: 6 }}>{column.title}</Text>
                {column.rows.map((row) => {
                  const access = row.neutral
                    ? "No change."
                    : row.notVisible
                      ? `${row.text}. Not visible.`
                      : row.seen
                        ? `${row.text}. Leans ${boundWord(column.bound)}. Seen.`
                        : `${row.text}. Leans ${boundWord(column.bound)}.`;
                  return (
                    <View
                      key={`${column.side}-${row.slot}`}
                      accessible
                      accessibilityLabel={access}
                      style={{ marginBottom: 8, minHeight: FRAME_H + 36 }}
                    >
                      {row.neutral ? (
                        <View style={{ width: "100%", height: FRAME_H, borderRadius: 8, backgroundColor: "rgba(245,245,220,0.08)" }} />
                      ) : (
                        <View>
                          <CueArt trait={row.trait} level={row.level} hidden={row.notVisible} />
                          {row.seen ? (
                            <Ionicons
                              name="checkmark-circle"
                              size={22}
                              color={GOLD}
                              accessible={false}
                              style={{ position: "absolute", top: 4, right: 4 }}
                            />
                          ) : null}
                        </View>
                      )}
                      <Text style={{ color: row.neutral ? muted : ink, fontSize: 14, fontWeight: "700", marginTop: 4 }} numberOfLines={2}>
                        {row.text}
                      </Text>
                      {row.notVisible ? (
                        <Text style={{ color: muted, fontSize: 13, fontWeight: "800", marginTop: 2 }}>Not visible</Text>
                      ) : null}
                    </View>
                  );
                })}
              </View>
            ))}
          </View>
        </View>
      ) : null}
    </View>
  );
}
