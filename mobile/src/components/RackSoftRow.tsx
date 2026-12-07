import React from "react";
import { Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { rackSoftRead } from "../lib/score-estimate";

/** Neutral reason when a rack photo is softer. An alarm only when the read is unusable. */
export function RackSoftRow({ read }: { read: ReturnType<typeof rackSoftRead> }) {
  if (!read) return null;
  const spoken = read.range ? `${read.label}. ${read.range}` : read.label;
  return (
    <View
      testID="rack-confidence"
      accessibilityLabel={spoken}
      style={{ flexDirection: "row", alignItems: "center", marginTop: 8, minHeight: 44 }}
    >
      <Ionicons name={read.alarm ? "warning-outline" : "scan-outline"} size={20} color={read.alarm ? "#E0A45A" : "#C9B48F"} />
      <Text style={{ color: "#F5F5DC", fontSize: 17, fontWeight: "700", marginLeft: 10 }}>{read.label}</Text>
      {read.range ? (
        <Text style={{ color: "#C9B48F", fontSize: 15, fontWeight: "700", marginLeft: 8 }}>{read.range}</Text>
      ) : null}
    </View>
  );
}
