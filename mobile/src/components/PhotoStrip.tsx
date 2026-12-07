import React from "react";
import { Image, Pressable, Text, View } from "react-native";

/** A, B, C for the photos in one read. Cue dots stay 1–4. */
export function photoLetter(index: number): string {
  const letter = "ABCDEFGHIJKLMNOPQRSTUVWXYZ"[index];
  return letter ?? String(index + 1);
}

export type StripPhoto = {
  uri: string;
  letter: string;
  label?: string;
};

/** Thumbnails for one read. Letters match the chip badges. Tap one to make it the hero. */
export function PhotoStrip({
  photos,
  selected,
  onSelect,
  ink = "#E6E0D4",
}: {
  photos: readonly StripPhoto[];
  selected?: string;
  onSelect?: (letter: string) => void;
  ink?: string;
}) {
  if (photos.length < 2) return null;
  return (
    <View style={{ flexDirection: "row", gap: 8, marginTop: 8 }}>
      {photos.map((photo) => {
        const active = photo.letter === selected;
        const frame = (
          <View style={{ width: 72, borderRadius: 10, overflow: "hidden", backgroundColor: "#1C1B17", borderWidth: active ? 2 : 0, borderColor: "#C4A15A" }}>
            <Image source={{ uri: photo.uri }} style={{ width: "100%", height: 52 }} resizeMode="cover" />
            <View style={{ position: "absolute", left: 4, top: 4, width: 16, height: 16, borderRadius: 8, backgroundColor: "#C4A15A", alignItems: "center", justifyContent: "center" }}>
              <Text style={{ color: "#1A1814", fontSize: 10, fontWeight: "800" }}>{photo.letter}</Text>
            </View>
          </View>
        );
        return (
          <View key={`${photo.letter}-${photo.uri}`} style={{ width: 72 }}>
            {onSelect ? (
              <Pressable accessibilityRole="button" accessibilityLabel={`Photo ${photo.letter}`} accessibilityState={{ selected: active }} onPress={() => onSelect(photo.letter)}>
                {frame}
              </Pressable>
            ) : frame}
            {photo.label ? (
              <Text style={{ color: ink, fontSize: 11, fontWeight: "700", marginTop: 3, textAlign: "center" }} numberOfLines={1}>{photo.label}</Text>
            ) : null}
          </View>
        );
      })}
    </View>
  );
}
