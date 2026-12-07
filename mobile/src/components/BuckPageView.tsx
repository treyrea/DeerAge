import React from "react";
import { Image, Pressable, Text, View } from "react-native";
import { VerdictMark } from "./VerdictMark";
import type { BuckPhoto } from "../lib/hit-list";
import { BLIND } from "../utils/blind-verdict";

const INK = "#E6E0D4";
const MUTED = "#9C9486";
const GOLD = "#C4A15A";

function callColor(call: string): string {
  if (call === "SHOOTER") return BLIND.take;
  if (call === "LET WALK") return BLIND.walk;
  return BLIND.ink;
}

/** One buck. The call is the big word. A photo without a read stays out of the age. */
export function BuckPageView({
  name,
  photo,
  ageLabel,
  callLabel,
  photos,
  unaged,
  onAddPhoto,
  onAgeTogether,
}: {
  name: string;
  photo: string;
  ageLabel: string;
  callLabel: string;
  photos: readonly BuckPhoto[];
  unaged: number;
  onAddPhoto: () => void;
  onAgeTogether?: () => void;
}) {
  return (
    <View style={{ flex: 1 }}>
      <View style={{ height: 220, borderRadius: 16, overflow: "hidden", backgroundColor: "#1C1B17" }}>
        {photo ? (
          <>
            <Image source={{ uri: photo }} blurRadius={18} style={{ position: "absolute", left: 0, top: 0, width: "100%", height: 220 }} resizeMode="cover" />
            <Image source={{ uri: photo }} style={{ width: "100%", height: 220 }} resizeMode="contain" accessibilityLabel={name} />
          </>
        ) : null}
      </View>
      <VerdictMark call={callLabel === "No read yet" ? "" : callLabel} age={ageLabel} callColor={callColor(callLabel)} />
      <View style={{ flexDirection: "row", gap: 8, marginTop: 8 }}>
        {photos.map((item) => {
          const newestAged = photos.find((photo) => photo.aged)?.id === item.id;
          return (
            <View key={item.id} style={{ width: 84, alignItems: "center" }}>
              {item.aged ? (
                <>
                  <View style={{ width: newestAged ? 16 : 12, height: newestAged ? 16 : 12, borderRadius: 8, backgroundColor: newestAged ? GOLD : INK, marginTop: newestAged ? 0 : 2 }} />
                  <Text style={{ color: newestAged ? INK : MUTED, fontSize: 12, fontWeight: "800", marginTop: 3 }} numberOfLines={1}>{item.ageLabel}</Text>
                  <Text style={{ color: MUTED, fontSize: 11, fontWeight: "700" }} numberOfLines={1}>{item.dateLabel}</Text>
                </>
              ) : (
                <View style={{ height: 46 }} />
              )}
              <Image source={{ uri: item.uri }} style={{ width: 84, height: 56, borderRadius: 8, backgroundColor: "#1C1B17", marginTop: 4 }} resizeMode="contain" />
              {item.aged ? null : (
                <>
                  <Text style={{ color: INK, fontSize: 11, fontWeight: "700", marginTop: 3 }} numberOfLines={1}>{item.dateLabel}</Text>
                  <Text style={{ color: MUTED, fontSize: 10, fontWeight: "700" }}>Not aged</Text>
                </>
              )}
            </View>
          );
        })}
      </View>
      {unaged > 0 ? (
        <Text style={{ color: MUTED, fontSize: 13, fontWeight: "700", marginTop: 8 }}>A new photo stays out of the age.</Text>
      ) : null}
      <View style={{ flex: 1 }} />
      {unaged > 0 && onAgeTogether ? (
        <Pressable
          testID="age-these-together"
          accessibilityRole="button"
          accessibilityLabel="Age these together"
          onPress={onAgeTogether}
          style={{ minHeight: 48, borderRadius: 14, borderWidth: 1.5, borderColor: "#3A3832", alignItems: "center", justifyContent: "center", marginBottom: 8 }}
        >
          <Text style={{ color: INK, fontSize: 16, fontWeight: "800" }}>Age these together</Text>
        </Pressable>
      ) : null}
      <Pressable
        testID="buck-add-photo"
        accessibilityRole="button"
        accessibilityLabel="Add a photo"
        onPress={onAddPhoto}
        style={{ minHeight: 52, borderRadius: 14, backgroundColor: GOLD, alignItems: "center", justifyContent: "center" }}
      >
        <Text style={{ color: "#1A1814", fontSize: 18, fontWeight: "800" }}>Add a photo</Text>
      </Pressable>
    </View>
  );
}
