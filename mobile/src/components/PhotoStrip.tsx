import React from "react";
import { Image, Text, View } from "react-native";

export type StripPhoto = {
  uri: string;
  n: number;
  label?: string;
};

/** The photos in one read, numbered to match the cue chips. */
export function PhotoStrip({ photos, ink = "#E6E0D4" }: { photos: readonly StripPhoto[]; ink?: string }) {
  if (photos.length < 2) return null;
  return (
    <View style={{ flexDirection: "row", gap: 8, marginTop: 8 }}>
      {photos.map((photo) => (
        <View key={`${photo.n}-${photo.uri}`} style={{ width: 72 }}>
          <View style={{ borderRadius: 10, overflow: "hidden", backgroundColor: "#1C1B17" }}>
            <Image source={{ uri: photo.uri }} style={{ width: 72, height: 52 }} resizeMode="cover" />
            <View style={{ position: "absolute", left: 4, top: 4, width: 16, height: 16, borderRadius: 8, backgroundColor: "#C4A15A", alignItems: "center", justifyContent: "center" }}>
              <Text style={{ color: "#1A1814", fontSize: 10, fontWeight: "800" }}>{photo.n}</Text>
            </View>
          </View>
          {photo.label ? (
            <Text style={{ color: ink, fontSize: 11, fontWeight: "700", marginTop: 3, textAlign: "center" }} numberOfLines={1}>{photo.label}</Text>
          ) : null}
        </View>
      ))}
    </View>
  );
}
