import React from "react";
import { Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";

export type CueChip = {
  cue: string;
  label: string;
  visible: boolean;
};

/** Four factual checks. A hidden cue stays hatched and is not a tally. */
export function CueSourceRow({ chips, ink, muted }: { chips: readonly CueChip[]; ink: string; muted: string }) {
  if (chips.length === 0) return null;
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 8 }}>
      {chips.map((chip) => (
        <View
          key={chip.cue}
          accessible
          accessibilityLabel={chip.visible ? chip.label : `${chip.label}. Not counted.`}
          style={{
            flexDirection: "row",
            alignItems: "center",
            gap: 6,
            minHeight: 36,
            paddingHorizontal: 8,
            borderRadius: 10,
            backgroundColor: chip.visible ? "rgba(196,161,90,0.16)" : "rgba(255,255,255,0.04)",
          }}
        >
          <Ionicons name={chip.visible ? "checkmark-circle" : "remove-circle-outline"} size={16} color={chip.visible ? "#C4A15A" : muted} />
          <Text style={{ color: chip.visible ? ink : muted, fontSize: 13, fontWeight: "700" }}>{chip.label}</Text>
        </View>
      ))}
    </View>
  );
}
