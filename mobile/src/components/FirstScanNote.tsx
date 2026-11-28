/**
 * Shown once, over the camera, until he dismisses it or takes a photo.
 * The shutter stays usable.
 */

import React from "react";
import { Pressable, Text, View } from "react-native";

export function FirstScanNote({ onDismiss }: { onDismiss: () => void }) {
  return (
    <View style={{ backgroundColor: "rgba(0,0,0,0.78)", borderRadius: 14, paddingHorizontal: 14, paddingVertical: 12, marginBottom: 12 }}>
      <Text style={{ color: "#F5F5DC", fontWeight: "800", fontSize: 16 }}>First scan</Text>
      <Text style={{ color: "#E5D4B8", marginTop: 6, fontSize: 15, lineHeight: 21 }}>
        One live buck, standing side-on, whole body in the box. A mount, a doe, or antlers alone will not get an age.
      </Text>
      <Pressable accessibilityRole="button" accessibilityLabel="Got it" onPress={onDismiss} style={{ marginTop: 8, minHeight: 44, justifyContent: "center", alignSelf: "flex-start" }}>
        <Text style={{ color: "#D4AF37", fontWeight: "800", fontSize: 16 }}>Got it</Text>
      </Pressable>
    </View>
  );
}
