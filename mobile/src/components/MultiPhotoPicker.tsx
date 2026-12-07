import React from "react";
import { Image, Pressable, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { READ_PHOTO_CAP } from "../../../shared/multi-photo";

const INK = "#E6E0D4";
const MUTED = "#9C9486";
const GOLD = "#C4A15A";

export function MultiPhotoPicker({
  photos,
  onAdd,
  onRemove,
  onRead,
  busy = false,
}: {
  photos: readonly string[];
  onAdd: () => void;
  onRemove: (index: number) => void;
  onRead: () => void;
  busy?: boolean;
}) {
  const slots = Array.from({ length: READ_PHOTO_CAP }, (_, index) => photos[index] ?? "");
  const ready = photos.length > 0 && !busy;
  return (
    <View style={{ flex: 1 }}>
      <View style={{ flexDirection: "row", gap: 8 }}>
        {slots.map((uri, index) => (
          <View key={index} style={{ flex: 1 }}>
            {uri ? (
              <View style={{ borderRadius: 14, overflow: "hidden", backgroundColor: "#1C1B17", height: 168 }}>
                <Image source={{ uri }} style={{ width: "100%", height: "100%" }} resizeMode="cover" accessible accessibilityLabel={`Photo ${index + 1}`} />
                <Pressable
                  accessibilityLabel={`Remove photo ${index + 1}`}
                  onPress={() => onRemove(index)}
                  hitSlop={6}
                  style={{ position: "absolute", top: 6, right: 6, width: 28, height: 28, borderRadius: 14, backgroundColor: "rgba(18,20,16,0.8)", alignItems: "center", justifyContent: "center" }}
                >
                  <Ionicons name="close" size={16} color={INK} />
                </Pressable>
              </View>
            ) : (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Add photo"
                onPress={onAdd}
                disabled={busy}
                style={{ height: 168, borderRadius: 14, borderWidth: 1.5, borderColor: "#3A3832", alignItems: "center", justifyContent: "center", backgroundColor: "#1C1B17" }}
              >
                <Ionicons name="image-outline" size={28} color={GOLD} />
                <Text style={{ color: INK, fontWeight: "700", marginTop: 8 }}>Add photo</Text>
              </Pressable>
            )}
          </View>
        ))}
      </View>
      <Text style={{ color: MUTED, textAlign: "center", marginTop: 16, fontSize: 15, fontWeight: "700" }}>Each photo is its own read.</Text>
      <View style={{ flex: 1 }} />
      <Pressable
        testID="multi-read"
        accessibilityRole="button"
        accessibilityLabel="Read this buck"
        disabled={!ready}
        onPress={onRead}
        style={{ minHeight: 56, borderRadius: 14, backgroundColor: ready ? GOLD : "#3A3832", alignItems: "center", justifyContent: "center" }}
      >
        <Text style={{ color: ready ? "#1A1814" : MUTED, fontSize: 18, fontWeight: "800" }}>{busy ? "Reading" : photos.length > 1 ? "Read each photo" : "Read this photo"}</Text>
      </Pressable>
    </View>
  );
}
