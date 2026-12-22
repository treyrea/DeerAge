import React from "react";
import { Pressable, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { lowPackLine } from "../lib/pack-deal";
import { useRemoteConfig } from "../state/remoteConfig";

/** Presentational nudge. Does not cover the result or start a scan. */
export function LowPackNote({
  credits,
  onOpen,
  onDismiss,
}: {
  credits: number;
  onOpen: () => void;
  onDismiss: () => void;
}) {
  const annualPassOn = useRemoteConfig((s) => s.flags.annualPass) === true;
  return (
    <View
      testID="low-pack-prompt"
      style={{ marginTop: 12, backgroundColor: "#3D4A2F", borderRadius: 12, paddingHorizontal: 14, paddingVertical: 12 }}
    >
      <View style={{ flexDirection: "row", alignItems: "center" }}>
        <Ionicons name="layers-outline" size={22} color="#D4AF37" style={{ marginRight: 10 }} />
        <Text style={{ color: "#F5F5DC", fontSize: 16, fontWeight: "700", flex: 1 }}>{lowPackLine(credits, annualPassOn)}</Text>
      </View>
      <View style={{ flexDirection: "row", marginTop: 8 }}>
        <Pressable
          testID="low-pack-open"
          accessibilityRole="button"
          onPress={onOpen}
          style={{ minHeight: 44, justifyContent: "center", paddingRight: 18 }}
        >
          <Text style={{ color: "#D4AF37", fontSize: 16, fontWeight: "700" }}>See plans</Text>
        </Pressable>
        <Pressable
          testID="low-pack-dismiss"
          accessibilityRole="button"
          onPress={onDismiss}
          style={{ minHeight: 44, justifyContent: "center" }}
        >
          <Text style={{ color: "#E5D4B8", fontSize: 16 }}>Not now</Text>
        </Pressable>
      </View>
    </View>
  );
}
