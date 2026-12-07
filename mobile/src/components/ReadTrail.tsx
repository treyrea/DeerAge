import React from "react";
import { Text, View } from "react-native";

export type TrailMark = {
  id: string;
  label: string;
  current: boolean;
};

/** How the age tightened across reads. Dots, not a table. */
export function ReadTrail({ marks, ink, muted }: { marks: readonly TrailMark[]; ink: string; muted: string }) {
  if (marks.length < 2) return null;
  return (
    <View accessibilityLabel="How the read firmed up" style={{ marginTop: 12 }}>
      <View style={{ height: 2, backgroundColor: "rgba(230,224,212,0.2)", position: "absolute", left: 16, right: 16, top: 8 }} />
      <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
        {marks.map((mark) => (
          <View key={mark.id} style={{ alignItems: "center", flex: 1 }}>
            <View
              style={{
                width: mark.current ? 18 : 10,
                height: mark.current ? 18 : 10,
                borderRadius: 9,
                backgroundColor: mark.current ? "#C4A15A" : muted,
                marginTop: mark.current ? 0 : 4,
              }}
            />
            <Text style={{ color: mark.current ? ink : muted, fontSize: mark.current ? 15 : 12, fontWeight: "800", marginTop: 6 }} numberOfLines={1}>
              {mark.label}
            </Text>
          </View>
        ))}
      </View>
    </View>
  );
}
