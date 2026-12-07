import React from "react";
import { Image, Pressable, Text, View } from "react-native";
import { CueSourceRow, type CueChip } from "./CueSourceRow";
import { ReadTrail, type TrailMark } from "./ReadTrail";

const INK = "#E6E0D4";
const MUTED = "#9C9486";
const GOLD = "#C4A15A";
const TAKE = "#7EBF93";
const WALK = "#E0A45A";

/** One buck. The age is the largest type. Adding a photo does not scan. */
export function BuckPageView({
  name,
  photo,
  ageLabel,
  callLabel,
  take,
  minimumLabel,
  lastSeen,
  trail,
  chips,
  onAddPhoto,
}: {
  name: string;
  photo: string;
  ageLabel: string;
  callLabel: string;
  take: boolean;
  minimumLabel: string;
  lastSeen: string;
  trail: readonly TrailMark[];
  chips: readonly CueChip[];
  onAddPhoto: () => void;
}) {
  return (
    <View style={{ flex: 1 }}>
      <View style={{ borderRadius: 16, overflow: "hidden", backgroundColor: "#1C1B17", height: 188 }}>
        {photo ? <Image source={{ uri: photo }} style={{ width: "100%", height: "100%" }} resizeMode="cover" accessibilityLabel={name} /> : null}
      </View>
      <Text style={{ color: INK, fontSize: ageLabel ? 56 : 34, fontWeight: "800", marginTop: 8, lineHeight: ageLabel ? 60 : 40 }} numberOfLines={1}>
        {ageLabel || "No read yet"}
      </Text>
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: 2 }}>
        <Text style={{ color: take ? TAKE : WALK, fontSize: 20, fontWeight: "800" }}>{callLabel}</Text>
        <Text style={{ color: MUTED, fontSize: 15, fontWeight: "700" }}>{minimumLabel}</Text>
      </View>
      <ReadTrail marks={trail} ink={INK} muted={MUTED} />
      <Text style={{ color: MUTED, fontSize: 15, fontWeight: "700", marginTop: 10 }}>{lastSeen}</Text>
      <CueSourceRow chips={chips} ink={INK} muted={MUTED} />
      <View style={{ flex: 1 }} />
      <Pressable
        testID="buck-add-photo"
        accessibilityRole="button"
        accessibilityLabel="Add a photo"
        onPress={onAddPhoto}
        style={{ minHeight: 56, borderRadius: 14, backgroundColor: GOLD, alignItems: "center", justifyContent: "center" }}
      >
        <Text style={{ color: "#1A1814", fontSize: 18, fontWeight: "800" }}>Add a photo</Text>
      </Pressable>
    </View>
  );
}
