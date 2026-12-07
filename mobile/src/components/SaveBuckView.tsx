import React, { useState } from "react";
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
 * Tap a buck to save now. New buck opens the name, then Save.
 * Neither spends a scan.
 */
export function SaveBuckView({
  photo,
  ageLabel,
  call,
  bucks,
  onPick,
  onCreate,
  note,
}: {
  photo: string;
  ageLabel: string;
  call: string;
  bucks: readonly SaveChoice[];
  onPick: (id: string) => void;
  onCreate: (name: string) => void;
  note?: string;
}) {
  const [naming, setNaming] = useState(false);
  const [name, setName] = useState("");
  return (
    <View style={{ flex: 1 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
        {photo ? <Image source={{ uri: photo }} style={{ width: 84, height: 72, borderRadius: 12 }} resizeMode="cover" /> : null}
        <View style={{ flex: 1 }}>
          <Text style={{ color: call === "SHOOTER" ? "#7EBF93" : "#E0A45A", fontSize: 28, fontWeight: "800" }}>{call}</Text>
          <Text style={{ color: INK, fontSize: 28, fontWeight: "800" }} numberOfLines={1}>{ageLabel}</Text>
          {note ? <Text style={{ color: MUTED, fontSize: 13, fontWeight: "700", marginTop: 2 }}>{note}</Text> : null}
        </View>
      </View>
      <View style={{ marginTop: 16, gap: 8 }}>
        {bucks.map((buck) => (
          <Pressable
            key={buck.id}
            accessibilityRole="button"
            accessibilityLabel={`Save to ${buck.name}`}
            onPress={() => onPick(buck.id)}
            style={{ minHeight: 56, borderRadius: 12, backgroundColor: "#1C1B17", paddingHorizontal: 14, flexDirection: "row", alignItems: "center", gap: 10 }}
          >
            {buck.photo ? <Image source={{ uri: buck.photo }} style={{ width: 36, height: 36, borderRadius: 8 }} /> : null}
            <Text style={{ color: INK, fontSize: 17, fontWeight: "700", flex: 1 }} numberOfLines={1}>{buck.name}</Text>
          </Pressable>
        ))}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="New buck"
          onPress={() => setNaming(true)}
          style={{ minHeight: 56, borderRadius: 12, backgroundColor: "#1C1B17", paddingHorizontal: 14, justifyContent: "center" }}
        >
          <Text style={{ color: GOLD, fontSize: 17, fontWeight: "800" }}>+ New buck</Text>
        </Pressable>
      </View>
      {naming ? (
        <View style={{ marginTop: 16 }}>
          <TextInput
            value={name}
            onChangeText={setName}
            placeholder="Name"
            placeholderTextColor="#6F6A60"
            autoFocus
            returnKeyType="done"
            onSubmitEditing={() => { if (name.trim()) onCreate(name); }}
            accessibilityLabel="Buck name"
            style={{ minHeight: 52, borderRadius: 12, backgroundColor: "#1C1B17", color: INK, paddingHorizontal: 14, fontSize: 17 }}
          />
          <Pressable
            testID="save-new-buck"
            accessibilityRole="button"
            accessibilityLabel="Save buck"
            onPress={() => { if (name.trim()) onCreate(name); }}
            style={{ marginTop: 10, minHeight: 52, borderRadius: 14, backgroundColor: name.trim() ? GOLD : "#3A3832", alignItems: "center", justifyContent: "center" }}
          >
            <Text style={{ color: name.trim() ? "#1A1814" : MUTED, fontSize: 17, fontWeight: "800" }}>Save buck</Text>
          </Pressable>
        </View>
      ) : null}
    </View>
  );
}
