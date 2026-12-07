import React from "react";
import { Image, Text, View } from "react-native";
import { BLIND } from "../utils/blind-verdict";

export type ListedRead = {
  imageUri: string;
  ageLabel: string;
  callLabel: string;
  dateLabel?: string;
};

function callColor(call: string): string {
  if (call === "SHOOTER") return BLIND.take;
  if (call === "LET WALK") return BLIND.walk;
  return BLIND.ink;
}

/** Each photo with its own age. Nothing here is averaged or merged. */
export function OwnReadsList({ reads }: { reads: readonly ListedRead[] }) {
  return (
    <View style={{ gap: 10 }}>
      {reads.map((read) => {
        const age = /\byrs?\b/i.test(read.ageLabel) ? read.ageLabel : `${read.ageLabel} yrs`;
        return (
          <View key={`${read.imageUri}-${read.dateLabel ?? ""}`} style={{ flexDirection: "row", alignItems: "center", gap: 12, minHeight: 76 }}>
            <Image source={{ uri: read.imageUri }} style={{ width: 84, height: 64, borderRadius: 10, backgroundColor: "#1C1B17" }} resizeMode="contain" accessibilityLabel={read.dateLabel || "Photo"} />
            <View style={{ flex: 1 }}>
              {read.callLabel ? (
                <Text style={{ color: callColor(read.callLabel), fontSize: 18, fontWeight: "800" }} numberOfLines={1}>{read.callLabel}</Text>
              ) : null}
              <Text style={{ color: BLIND.ink, fontSize: 22, fontWeight: "800" }} numberOfLines={1}>{age}</Text>
              {read.dateLabel ? (
                <Text style={{ color: BLIND.muted, fontSize: 13, fontWeight: "700" }} numberOfLines={1}>{read.dateLabel}</Text>
              ) : null}
            </View>
          </View>
        );
      })}
    </View>
  );
}
