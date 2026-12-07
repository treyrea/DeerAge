/**
 * Two columns for a one-year age range.
 * Collapsed until asked, so the verdict and the retake action stay on a 390x844 screen.
 * Apple HIG disclosure: a chevron shows that the row opens.
 * NN/g progressive disclosure: the comparison waits until he asks for it.
 */

import React, { useState } from "react";
import { Image, Pressable, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { PICTURE_WELL, guidePicture } from "../lib/offline-age-guide-art";
import { boundWord, rangeLeanBlock, type ReportedCue } from "../lib/range-lean-cues";

type RangeLeanCoachProps = {
  ageLabel?: string | null;
  isRange?: boolean | null;
  cues?: readonly ReportedCue[] | null;
  ink?: string;
  muted?: string;
  line?: string;
  check?: string;
  initiallyExpanded?: boolean;
};

export function RangeLeanCoach({
  ageLabel,
  isRange,
  cues,
  ink = "#F5F5DC",
  muted = "#E5D4B8",
  line = "rgba(245, 245, 220, 0.2)",
  check = "#D4AF37",
  initiallyExpanded = false,
}: RangeLeanCoachProps) {
  const block = rangeLeanBlock({ ageLabel, isRange, cues });
  const [open, setOpen] = useState(initiallyExpanded);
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
        <View testID="range-lean-columns" style={{ flexDirection: "row", gap: 10, paddingBottom: 8 }}>
          {block.columns.map((column) => (
            <View key={column.side} style={{ flex: 1 }}>
              <Text style={{ color: muted, fontSize: 13, fontWeight: "800", marginBottom: 6 }}>{column.title}</Text>
              {column.rows.map((row) => {
                const access = row.seen
                  ? `${row.text}. Leans ${boundWord(column.bound)}. Seen.`
                  : `${row.text}. Leans ${boundWord(column.bound)}.`;
                return (
                  <View
                    key={`${column.side}-${row.trait}`}
                    accessible
                    accessibilityLabel={access}
                    style={{ flexDirection: "row", alignItems: "center", marginBottom: 6, minHeight: 36 }}
                  >
                    <Image
                      source={guidePicture(row.trait, row.level)}
                      accessible={false}
                      resizeMode="contain"
                      style={{ width: 56, height: 40, borderRadius: 6, marginRight: 6, backgroundColor: PICTURE_WELL }}
                    />
                    <Text style={{ color: ink, fontSize: 13, fontWeight: "700", flex: 1 }} numberOfLines={2}>
                      {row.text}
                    </Text>
                    {row.seen ? (
                      <Ionicons name="checkmark" size={14} color={check} style={{ marginLeft: 2 }} accessible={false} />
                    ) : null}
                  </View>
                );
              })}
            </View>
          ))}
        </View>
      ) : null}
    </View>
  );
}
