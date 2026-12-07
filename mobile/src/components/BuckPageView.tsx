import React from "react";
import { Image, Pressable, Text, View } from "react-native";
import type { BuckPhoto } from "../lib/hit-list";

const INK = "#E6E0D4";
const MUTED = "#9C9486";
const GOLD = "#C4A15A";

/** One buck. Each photo keeps the age from its own read. */
export function BuckPageView({
  name,
  photo,
  photos,
  unaged,
  onAddPhoto,
  onAgePhoto,
}: {
  name: string;
  photo: string;
  photos: readonly BuckPhoto[];
  unaged: number;
  onAddPhoto: () => void;
  onAgePhoto?: () => void;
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
      <View style={{ flexDirection: "row", gap: 8, marginTop: 8 }}>
        {photos.map((item) => {
          const newestAged = photos.find((photo) => photo.aged)?.id === item.id;
          return (
            <View key={item.id} style={{ width: 104, alignItems: "center" }}>
              <Image source={{ uri: item.uri }} style={{ width: 104, height: 68, borderRadius: 8, backgroundColor: "#1C1B17" }} resizeMode="contain" />
              <View style={{ height: 8, alignItems: "center", justifyContent: "center", marginTop: 4 }}>
                {item.aged ? <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: newestAged ? GOLD : MUTED }} /> : null}
              </View>
              <Text style={{ color: item.aged ? INK : MUTED, fontSize: 12, fontWeight: "800" }} numberOfLines={1}>{item.aged ? item.ageLabel : "Not aged"}</Text>
              <Text style={{ color: MUTED, fontSize: 11, fontWeight: "700" }} numberOfLines={1}>{item.dateLabel}</Text>
            </View>
          );
        })}
      </View>
      <View style={{ flex: 1 }} />
      {unaged > 0 && onAgePhoto ? (
        <Pressable
          testID="age-this-photo"
          accessibilityRole="button"
          accessibilityLabel="Age this photo"
          onPress={onAgePhoto}
          style={{ minHeight: 48, borderRadius: 14, borderWidth: 1.5, borderColor: "#3A3832", alignItems: "center", justifyContent: "center", marginBottom: 8 }}
        >
          <Text style={{ color: INK, fontSize: 16, fontWeight: "800" }}>Age this photo</Text>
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
