import React, { useState } from "react";
import { KeyboardAvoidingView, Platform, Pressable, Text, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { useNavigation } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { softPulse } from "../lib/haptics";
import { useHitList } from "../state/hitListStore";

type NavigationProp = NativeStackNavigationProp<any>;

export function NameBuckScreen() {
  const navigation = useNavigation<NavigationProp>();
  const insets = useSafeAreaInsets();
  const createBuck = useHitList((s) => s.createBuck);
  const [name, setName] = useState("");

  const save = async () => {
    const id = await createBuck(name);
    if (!id) return;
    softPulse();
    navigation.replace("Buck", { buckId: id });
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: "#121410" }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <View style={{ flex: 1, paddingTop: insets.top, paddingBottom: insets.bottom + 12, paddingHorizontal: 16 }}>
        <View style={{ flexDirection: "row", alignItems: "center", minHeight: 44 }}>
          <Pressable accessibilityLabel="Back" onPress={() => navigation.goBack()} hitSlop={8} style={{ width: 44, height: 44, alignItems: "center", justifyContent: "center" }}>
            <Ionicons name="chevron-back" size={26} color="#E6E0D4" />
          </Pressable>
          <Text style={{ color: "#E6E0D4", fontSize: 20, fontWeight: "800", marginLeft: 4 }}>Name a buck</Text>
        </View>
        <TextInput
          value={name}
          onChangeText={setName}
          placeholder="Big 8 on the creek"
          placeholderTextColor="#6F6A60"
          autoFocus
          returnKeyType="done"
          onSubmitEditing={() => { void save(); }}
          accessibilityLabel="Buck name"
          style={{ marginTop: 24, minHeight: 56, borderRadius: 14, backgroundColor: "#1C1B17", color: "#E6E0D4", paddingHorizontal: 14, fontSize: 20 }}
        />
        <View style={{ flex: 1 }} />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Save buck"
          onPress={() => { void save(); }}
          style={{ minHeight: 56, borderRadius: 14, backgroundColor: name.trim() ? "#C4A15A" : "#3A3832", alignItems: "center", justifyContent: "center" }}
        >
          <Text style={{ color: name.trim() ? "#1A1814" : "#9C9486", fontSize: 18, fontWeight: "800" }}>Save buck</Text>
        </Pressable>
      </View>
    </KeyboardAvoidingView>
  );
}
