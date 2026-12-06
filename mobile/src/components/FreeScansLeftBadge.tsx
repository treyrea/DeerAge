import React from "react";
import { Text, View } from "react-native";

export function FreeScansLeftBadge({ line }: { line: string }) {
  return (
    <View
      testID="free-scans-left"
      accessibilityLabel={line}
      style={{ alignSelf: "flex-start", marginTop: 12, backgroundColor: "#3D4A2F", borderRadius: 8, paddingHorizontal: 12, paddingVertical: 8 }}
    >
      <Text style={{ color: "#F5F5DC", fontSize: 16, fontWeight: "800" }}>{line}</Text>
    </View>
  );
}
