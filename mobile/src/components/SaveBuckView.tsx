import React from "react";
import { Image, Pressable, Text, TextInput, View } from "react-native";

const INK = "#E6E0D4";
const MUTED = "#9C9486";
const GOLD = "#C4A15A";

export type SaveChoice = {
  id: string;
  name: string;
  photo: string;
};

/**
 * One decision: put this read on a buck.
 * Tap a name, or type a new one and save. Neither spends a scan.
 */
export function SaveBuckView({
  photo,
  ageLabel,
  bucks,
  name,
  onChangeName,
  onPick,
  onSave,
}: {
  photo: string;
  ageLabel: string;
  bucks: readonly SaveChoice[];
  name: string;
  onChangeName: (value: string) => void;
  onPick: (id: string) => void;
  onSave: () => void;
}) {
  return (
    <View style={{ flex: 1 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
        {photo ? <Image source={{ uri: photo }} style={{ width: 84, height: 72, borderRadius: 12 }} resizeMode="cover" /> : null}
        <Text style={{ color: INK, fontSize: 40, fontWeight: "800", flex: 1 }} numberOfLines={1}>{ageLabel}</Text>
      </View>
      <View style={{ marginTop: 16, gap: 8 }}>
        {bucks.map((buck) => (
          <Pressable
            key={buck.id}
            accessibilityRole="button"
            accessibilityLabel={`Save to ${buck.name}`}
            onPress={() => onPick(buck.id)}
            style={{ minHeight: 52, borderRadius: 12, backgroundColor: "#1C1B17", paddingHorizontal: 14, flexDirection: "row", alignItems: "center", gap: 10 }}
          >
            {buck.photo ? <Image source={{ uri: buck.photo }} style={{ width: 36, height: 36, borderRadius: 8 }} /> : null}
            <Text style={{ color: INK, fontSize: 17, fontWeight: "700", flex: 1 }} numberOfLines={1}>{buck.name}</Text>
          </Pressable>
        ))}
      </View>
      <TextInput
        value={name}
        onChangeText={onChangeName}
        placeholder="Big 8 on the creek"
        placeholderTextColor="#6F6A60"
        returnKeyType="done"
        onSubmitEditing={onSave}
        accessibilityLabel="Buck name"
        style={{ marginTop: 16, minHeight: 52, borderRadius: 12, backgroundColor: "#1C1B17", color: INK, paddingHorizontal: 14, fontSize: 17 }}
      />
      <View style={{ flex: 1 }} />
      <Pressable
        testID="save-new-buck"
        accessibilityRole="button"
        accessibilityLabel="Save to a buck"
        onPress={onSave}
        style={{ minHeight: 56, borderRadius: 14, backgroundColor: name.trim() ? GOLD : "#3A3832", alignItems: "center", justifyContent: "center" }}
      >
        <Text style={{ color: name.trim() ? "#1A1814" : MUTED, fontSize: 18, fontWeight: "800" }}>Save to a buck</Text>
      </Pressable>
    </View>
  );
}
